/* ============================================================================
   Marginal — free-lane helper service ("the brain" for the no-login lane)
   ----------------------------------------------------------------------------
   What it does, in plain terms:
     1. Takes a file you upload (PDF / txt / csv / md)
     2. Pulls the text out and splits it into small passages (per page)
     3. Turns each passage into a vector with Gemini's embedding model
     4. When you ask a question, it finds the closest passages and asks
        Gemini to answer USING ONLY those passages — with page citations
     5. If nothing is relevant enough, it refuses instead of guessing

   Everything lives in memory for the session only. Nothing is written to disk
   or a database, which matches the "gone when you close the tab" design.

   It reuses the SAME Gemini key your main app uses. Copy your ai-service/.env
   into this folder (or just set OPENAI_API_KEY below).
   ============================================================================ */

import express from "express";
import cors from "cors";
import multer from "multer";
import mammoth from "mammoth";
import OpenAI from "openai";
import dotenv from "dotenv";
import { createRequire } from "module";
import { randomUUID } from "crypto";
import { cosine, mmrSelect, confidenceLevel, tokenize, bm25Scores, rrfFuse, chunkText } from "./lib.js";

dotenv.config();
// pdf-parse's package entry runs test code on import; load its lib file directly.
const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse/lib/pdf-parse.js");

// ---- configuration (reuses your ai-service/.env names, with safe defaults) ----
// Hosts like Render/Railway inject PORT; fall back to GUEST_PORT then 8787 locally.
const PORT = process.env.PORT || process.env.GUEST_PORT || 8787;
const API_KEY = process.env.OPENAI_API_KEY || "";
const BASE_URL = process.env.OPENAI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai/";
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || "gemini-embedding-001";
const EMBEDDING_DIM = Number(process.env.EMBEDDING_DIM || 1536);
const LLM_MODEL = process.env.LLM_MODEL || "gemini-3.1-flash-lite";
const TOP_K = Number(process.env.TOP_K || 5);
const THRESHOLD = Number(process.env.SIMILARITY_THRESHOLD || 0.35);
const MMR_LAMBDA = Number(process.env.MMR_LAMBDA || 0.7); // relevance vs diversity (1 = pure top-k)
const MULTI_QUERY = process.env.MULTI_QUERY !== "0"; // rewrite the query a few ways and fuse (set 0 to disable)
const VERIFY = process.env.VERIFY !== "0"; // fact-check each answer against its sources (set 0 to disable)
const CHUNK_WORDS = Number(process.env.CHUNK_TOKENS || 600);
const OVERLAP_WORDS = Number(process.env.CHUNK_OVERLAP || 80);
// MOCK=1 runs without calling Gemini (used for local testing only).
const MOCK = process.env.MOCK === "1" || API_KEY.toLowerCase() === "mock";
const RATE_MAX = Number(process.env.RATE_MAX || 40);          // requests per window, per IP
const RATE_WINDOW_MS = Number(process.env.RATE_WINDOW_MS || 60000);

const client = MOCK ? null : new OpenAI({ apiKey: API_KEY, baseURL: BASE_URL });

// ---- in-memory session store (nothing persisted) ----
const sessions = new Map(); // sessionId -> { filename, chunks:[{text,page,embedding}], created }
const TTL_MS = 2 * 60 * 60 * 1000; // forget a session after 2h of inactivity
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) if (now - s.created > TTL_MS) sessions.delete(id);
}, 10 * 60 * 1000).unref();

// ---------------------------- text extraction ----------------------------
async function extractPages(buf, name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) {
    const pages = [];
    await pdfParse(buf, {
      // called once per page; we collect each page's text separately
      pagerender: async (pageData) => {
        const tc = await pageData.getTextContent({ normalizeWhitespace: true });
        let lastY = null, text = "";
        for (const item of tc.items) {
          const y = item.transform[5];
          if (lastY !== null && Math.abs(y - lastY) > 5) text += "\n";
          text += item.str + " ";
          lastY = y;
        }
        pages.push(text.trim());
        return text;
      },
    });
    return pages.length ? pages : [""];
  }
  if (lower.endsWith(".docx")) {
    // Word files have no fixed pages; treat the whole document as one "page".
    const { value } = await mammoth.extractRawText({ buffer: buf });
    return [value || ""];
  }
  // txt / csv / md / anything else readable: treat as a single "page"
  return [buf.toString("utf8")];
}

// -------------------------------- chunking --------------------------------
function chunkPage(text, page) {
  // structure-aware: one chunk per paragraph (see lib.chunkText)
  return chunkText(text, { chunkWords: CHUNK_WORDS, overlapWords: OVERLAP_WORDS }).map((t) => ({ text: t, page }));
}

// ------------------------------- embeddings -------------------------------
function fakeVec(t) {
  // deterministic pseudo-embedding for MOCK mode only
  const v = new Array(EMBEDDING_DIM).fill(0);
  for (let i = 0; i < t.length; i++) v[i % EMBEDDING_DIM] += (t.charCodeAt(i) % 17) - 8;
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
async function embed(texts) {
  if (MOCK) return texts.map(fakeVec);
  const out = [];
  for (let i = 0; i < texts.length; i += 50) {
    const batch = texts.slice(i, i + 50);
    const r = await client.embeddings.create({ model: EMBEDDING_MODEL, input: batch, dimensions: EMBEDDING_DIM });
    for (const d of r.data) out.push(d.embedding);
  }
  return out;
}
// ------------------------------- generation -------------------------------
// Supported answer languages. "auto" mirrors the question's own language, so a
// Spanish question gets a Spanish answer. Dense retrieval is already
// cross-lingual (Gemini embeddings), so only generation needs steering.
const LANGS = {
  auto: "the same language as the question",
  en: "English",
  // Indian languages
  hi: "Hindi", bn: "Bengali", ta: "Tamil", te: "Telugu", mr: "Marathi",
  gu: "Gujarati", kn: "Kannada", ml: "Malayalam", pa: "Punjabi", ur: "Urdu", or: "Odia",
  // Other world languages
  es: "Spanish", fr: "French", de: "German", pt: "Portuguese",
  ar: "Arabic", zh: "Chinese", ja: "Japanese", ru: "Russian",
};
function langInstruction(lang) {
  if (!lang || lang === "auto" || !LANGS[lang]) return "Reply in the same language as the question.";
  return `Reply in ${LANGS[lang]}, even if the document or question is in another language.`;
}
// Language-independent refusal sentinel — so detection works in any language.
const NO_ANSWER = "NO_ANSWER";
const isRefusal = (text) => /^\s*NO_ANSWER\b/i.test(text || "");

async function generate(question, passages, history = [], lang = "auto") {
  if (MOCK) return `Based on the document: ${passages[0].text.slice(0, 120)}… [1] (mock answer — your real key will give a proper response).`;
  const context = passages.map((p, i) => `[${i + 1}] (${p.filename || "document"}, page ${p.page})\n${p.text}`).join("\n\n");
  const system =
    `You answer questions strictly from the passages provided from the user's document. ` +
    `Use only what the passages say; never add outside facts. Cite sources inline like [1], [2]. ` +
    `Earlier turns are given for context so "it"/"that" resolve, but every fact must still come from the passages. ` +
    `${langInstruction(lang)} ` +
    `If the passages do not contain the answer, reply with exactly ${NO_ANSWER} and nothing else.`;
  const priorMsgs = history.slice(-6).map((h) => ({ role: h.role === "assistant" ? "assistant" : "user", content: String(h.text || "") }));
  const user = `Passages:\n${context}\n\nQuestion: ${question}`;
  const r = await client.chat.completions.create({
    model: LLM_MODEL,
    messages: [{ role: "system", content: system }, ...priorMsgs, { role: "user", content: user }],
    temperature: 0.2,
  });
  return (r.choices[0].message.content || "").trim();
}

// ----------------------------- query rewriting ----------------------------
// Rephrase the question a couple of ways so retrieval still finds the answer
// when the document uses different wording. Returns [original, ...rewrites].
async function expandQuery(question) {
  if (MOCK || !MULTI_QUERY) return [question];
  try {
    const r = await client.chat.completions.create({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: "Rewrite the user's question in 2 alternative ways that might match different wording in a document (synonyms, rephrasings). Reply with ONLY the 2 rewrites, one per line, no numbering." },
        { role: "user", content: question },
      ],
      temperature: 0.5,
    });
    const alts = (r.choices[0].message.content || "")
      .split("\n")
      .map((l) => l.replace(/^[\s\-\d.)*]+/, "").trim())
      .filter((l) => l.length > 3)
      .slice(0, 2);
    return [question, ...alts];
  } catch (e) {
    console.error("expand error:", e.message);
    return [question];
  }
}

// ----------------------------- suggestions --------------------------------
// After a document is indexed, propose a few specific questions a reader could
// ask it — so people see what's possible instead of a blank box.
const SUGGEST_FALLBACK = [
  "What is this document about?",
  "What are the key points?",
  "Are there any important dates or deadlines?",
];
const BRIEF_FALLBACK = {
  docType: "Document",
  keyPoints: [
    "Read locally in memory — nothing is stored after your session.",
    "Ask anything and every answer cites the page it came from.",
  ],
  actions: [],
  risks: [],
};
const ANALYZE_FALLBACK = {
  summary: "A document you can chat with — ask it anything and every answer cites the page it came from.",
  questions: SUGGEST_FALLBACK,
  brief: BRIEF_FALLBACK,
};

// A no-LLM brief built from the document's own opening sentences — used in MOCK.
function heuristicBrief(chunks, filename) {
  const points = chunks.slice(0, 5)
    .map((c) => (c.text.split(/(?<=[.!?])\s+/)[0] || "").trim())
    .filter((s) => s.length > 14 && tokenize(s).length >= 4)
    .slice(0, 4);
  return { docType: "Document", keyPoints: points.length ? points : BRIEF_FALLBACK.keyPoints, actions: [], risks: [] };
}

const cleanList = (v, n) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter((x) => x.length > 2).slice(0, n) : []);

// One call that returns a summary, suggested questions, and a structured brief
// (document type, key points, obligations/deadlines, risks) — the "AI analyst".
async function analyzeDoc(chunks, filename) {
  if (MOCK || chunks.length === 0) {
    return { ...ANALYZE_FALLBACK, brief: heuristicBrief(chunks, filename) };
  }
  try {
    const sample = chunks.slice(0, 6).map((c) => c.text).join("\n\n").slice(0, 6000);
    const r = await client.chat.completions.create({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: 'You are a document analyst. Analyse the excerpt and reply with ONLY a JSON object (no markdown, no code fence): {"summary": a 2-3 sentence plain-language summary, "docType": a short label for the kind of document (e.g. "Residential lease", "Service agreement", "Employee handbook", "Research paper", "Report"), "keyPoints": array of 3-5 short factual bullets (the most important facts, figures or terms), "actions": array of 0-4 short bullets for obligations, deadlines or things the reader must do (empty if none), "risks": array of 0-4 short bullets flagging unusual terms, penalties, fees or things to watch (empty if none), "questions": array of exactly 4 short specific questions under 12 words each ending with "?"}. Write every field in the same language as the document.' },
        { role: "user", content: `Document: ${filename}\n\nExcerpt:\n${sample}` },
      ],
      temperature: 0.4,
    });
    const raw = (r.choices[0].message.content || "").trim();
    const parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    const summary = typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim() : ANALYZE_FALLBACK.summary;
    const questions = cleanList(parsed.questions, 4);
    const brief = {
      docType: typeof parsed.docType === "string" && parsed.docType.trim() ? parsed.docType.trim().slice(0, 40) : "Document",
      keyPoints: cleanList(parsed.keyPoints, 5),
      actions: cleanList(parsed.actions, 4),
      risks: cleanList(parsed.risks, 4),
    };
    if (!brief.keyPoints.length) brief.keyPoints = heuristicBrief(chunks, filename).keyPoints;
    return { summary, questions: questions.length ? questions : SUGGEST_FALLBACK, brief };
  } catch (e) {
    console.error("analyze error:", e.message);
    return { ...ANALYZE_FALLBACK, brief: heuristicBrief(chunks, filename) };
  }
}

// ------------------------------ verification ------------------------------
// After an answer is written, fact-check it against the retrieved passages:
// break it into claims and judge whether each is grounded. This is the
// "answers you can trust" layer — span-level faithfulness checking.

// Split an answer into checkable claims (sentences), stripping citation marks.
function splitClaims(answer) {
  return (answer || "")
    .replace(/\[\d+(?:\s*,\s*\d+)*\]/g, "")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => tokenize(s).length >= 4);
}

// Fast, no-LLM grounding check by word overlap — used in MOCK / as a fallback.
function heuristicVerify(claims, passages) {
  const passTokens = passages.map((p) => new Set(tokenize(p.text)));
  return claims.map((c) => {
    const ct = [...new Set(tokenize(c))].filter((t) => t.length > 2);
    if (ct.length === 0) return { text: c, verdict: "partial", source: null };
    let best = 0, bestIdx = -1;
    passages.forEach((_, i) => {
      let hit = 0;
      for (const t of ct) if (passTokens[i].has(t)) hit++;
      const ratio = hit / ct.length;
      if (ratio > best) { best = ratio; bestIdx = i; }
    });
    const verdict = best >= 0.6 ? "supported" : best >= 0.3 ? "partial" : "unsupported";
    return { text: c, verdict, source: best >= 0.3 && bestIdx >= 0 ? bestIdx + 1 : null };
  });
}

function scoreVerification(claims) {
  if (claims.length === 0) return { score: 100, level: "high", supported: 0, flagged: 0, total: 0, claims: [] };
  const weight = claims.reduce((a, c) => a + (c.verdict === "supported" ? 1 : c.verdict === "partial" ? 0.5 : 0), 0);
  const score = Math.round((100 * weight) / claims.length);
  const level = score >= 85 ? "high" : score >= 60 ? "medium" : "low";
  const supported = claims.filter((c) => c.verdict === "supported").length;
  const flagged = claims.filter((c) => c.verdict === "unsupported").length;
  return { score, level, supported, flagged, total: claims.length, claims };
}

async function verifyAnswer(answer, passages) {
  const claims = splitClaims(answer);
  if (claims.length === 0) return scoreVerification([]);
  if (MOCK || !VERIFY || !client) return scoreVerification(heuristicVerify(claims, passages));
  try {
    const context = passages.map((p, i) => `[${i + 1}] ${p.text}`).join("\n\n");
    const r = await client.chat.completions.create({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: 'You are a strict fact-checker. Given SOURCES and a numbered list of CLAIMS, judge whether the sources support each claim. Reply with ONLY a JSON object (no markdown): {"claims":[{"verdict":"supported|partial|unsupported","source":<source number or null>}, ...]} with one entry per claim in order. "supported" = clearly stated in a source; "partial" = loosely implied; "unsupported" = not in the sources.' },
        { role: "user", content: `SOURCES:\n${context}\n\nCLAIMS:\n${claims.map((c, i) => `${i + 1}. ${c}`).join("\n")}` },
      ],
      temperature: 0,
    });
    const raw = (r.choices[0].message.content || "").trim();
    const parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    const verdicts = Array.isArray(parsed.claims) ? parsed.claims : [];
    const ok = new Set(["supported", "partial", "unsupported"]);
    const merged = claims.map((c, i) => {
      const v = verdicts[i] || {};
      const verdict = ok.has(v.verdict) ? v.verdict : "partial";
      const source = Number.isInteger(v.source) && v.source >= 1 && v.source <= passages.length ? v.source : null;
      return { text: c, verdict, source };
    });
    return scoreVerification(merged);
  } catch (e) {
    console.error("verify error:", e.message);
    return scoreVerification(heuristicVerify(claims, passages));
  }
}

// --------------------------------- server ---------------------------------
const app = express();
app.set("trust proxy", 1); // read the real client IP behind Render/other proxies
app.use(cors());
app.use(express.json({ limit: "2mb" }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// --- simple in-memory rate limit per IP (protects your Gemini quota) ---
const rlHits = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [ip, h] of rlHits) if (now - h.start > RATE_WINDOW_MS) rlHits.delete(ip);
}, RATE_WINDOW_MS).unref();
function rateLimit(req, res, next) {
  const ip = req.ip || "unknown";
  const now = Date.now();
  let h = rlHits.get(ip);
  if (!h || now - h.start > RATE_WINDOW_MS) { h = { count: 0, start: now }; rlHits.set(ip, h); }
  h.count++;
  if (h.count > RATE_MAX) {
    const retry = Math.max(1, Math.ceil((h.start + RATE_WINDOW_MS - now) / 1000));
    res.set("Retry-After", String(retry));
    return res.status(429).json({ error: `You're going a bit fast. Please wait ${retry}s and try again.` });
  }
  next();
}

app.get("/health", (_req, res) => res.json({ status: "ok", mock: MOCK, model: LLM_MODEL }));

app.post("/guest/upload", rateLimit, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file uploaded." });
    const name = req.file.originalname;
    const pages = await extractPages(req.file.buffer, name);
    const chunks = [];
    pages.forEach((text, i) => chunkPage(text, i + 1).forEach((c) => chunks.push(c)));
    if (chunks.length === 0) return res.status(422).json({ error: "Couldn't read any text from that file. If it's a scanned PDF, it has no selectable text." });

    const vectors = await embed(chunks.map((c) => c.text));
    chunks.forEach((c, i) => (c.embedding = vectors[i]));

    const sessionId = randomUUID();
    sessions.set(sessionId, { filename: name, chunks, created: Date.now() });
    const { summary, questions, brief } = await analyzeDoc(chunks, name);
    res.json({ sessionId, filename: name, pages: pages.length, chunks: chunks.length, suggestions: questions, summary, brief });
  } catch (e) {
    console.error("upload error:", e.message);
    res.status(500).json({ error: "Couldn't process that file: " + e.message });
  }
});

// Pick the sentence in a passage that best overlaps the question's words, so
// the UI can highlight the exact line an answer rests on.
function bestSentence(text, queryTokens) {
  // Skip bare numbers / headers like "7." so we never highlight a fragment.
  const sentences = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => tokenize(s).length >= 3);
  const qset = new Set(queryTokens);
  let best = "", bestScore = 0; // require at least one real word overlap
  for (const s of sentences) {
    let score = 0;
    for (const t of tokenize(s)) if (qset.has(t)) score++;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return best; // "" when nothing overlapped → the UI shows a plain snippet
}

// Reusable hybrid retrieval over a passage pool for a single query — shared by
// the one-shot /ask path and the agentic /deepdive path.
async function retrieve(pool, queryText) {
  if (pool.length === 0) return { top: [], topVec: 0 };
  const docsTokens = pool.map((c) => tokenize(c.text));
  const queries = await expandQuery(queryText);
  const qVecs = await embed(queries);
  const vecLists = qVecs.map((qv) => {
    const scored = pool.map((c, i) => ({ i, s: cosine(qv, c.embedding) }));
    return { ranked: [...scored].sort((a, b) => b.s - a.s).map((x) => x.i), scores: scored.map((x) => x.s) };
  });
  const bestVec = pool.map((_, i) => Math.max(...vecLists.map((v) => v.scores[i])));
  const bm = bm25Scores(queries.join(" "), docsTokens);
  const bmRank = pool.map((_, i) => i).sort((a, b) => bm[b] - bm[a]);
  const rrf = rrfFuse([...vecLists.map((v) => v.ranked), bmRank]);
  const fused = pool
    .map((c, i) => ({ ...c, score: bestVec[i], rrf: rrf.get(i) || 0 }))
    .sort((a, b) => b.rrf - a.rrf)
    .slice(0, Math.max(TOP_K * 4, 20));
  const top = mmrSelect(fused, TOP_K, MMR_LAMBDA);
  return { top, topVec: Math.max(...bestVec, 0) };
}

// ------------------------------ agentic deep dive -------------------------
// Plan a messy question into focused sub-questions, research each, then
// synthesise a structured, cited report. This is agentic RAG: plan → act → write.

function heuristicPlan(question) {
  const parts = question
    .split(/\s+and\s+|\s*;\s*|\s+vs\.?\s+|\s+versus\s+/i)
    .map((s) => s.trim().replace(/\?+$/, ""))
    .filter((s) => tokenize(s).length >= 2);
  if (parts.length >= 2) return parts.slice(0, 4).map((p) => (/^(what|who|when|how|why|where|is|are|can|does|do)/i.test(p) ? p : `What does the document say about ${p}`) + "?");
  return [question.trim().replace(/\?+$/, "") + "?", "What conditions, limits or exceptions apply?", "What are the key figures, dates or amounts?"];
}

async function planResearch(question) {
  if (MOCK || !client) return heuristicPlan(question);
  try {
    const r = await client.chat.completions.create({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: 'Break the user\'s question into 2-4 focused sub-questions that together fully answer it, each answerable from a document. Write the sub-questions in the same language as the user\'s question. Reply with ONLY JSON: {"subquestions":["...","..."]}.' },
        { role: "user", content: question },
      ],
      temperature: 0.3,
    });
    const raw = (r.choices[0].message.content || "").trim();
    const parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    const subs = cleanList(parsed.subquestions, 4);
    return subs.length >= 1 ? subs : heuristicPlan(question);
  } catch (e) {
    console.error("plan error:", e.message);
    return heuristicPlan(question);
  }
}

function mockSynthesize(question, steps, sources) {
  const out = ["Here's a structured answer, researched one sub-question at a time:", ""];
  for (const st of steps) {
    out.push(`**${st.subquestion}**`);
    if (st.sourceRefs.length) {
      const s = sources[st.sourceRefs[0] - 1];
      const sent = (bestSentence(s.text, tokenize(st.subquestion)) || s.text.slice(0, 160)).trim();
      out.push(`${sent} [${st.sourceRefs[0]}]`);
    } else {
      out.push("The document doesn't appear to address this.");
    }
    out.push("");
  }
  out.push("_(Mock synthesis — with your real key this becomes a polished analyst report.)_");
  return out.join("\n");
}

async function synthesizeReport(question, steps, sources, lang = "auto") {
  if (MOCK || !client || sources.length === 0) return mockSynthesize(question, steps, sources);
  try {
    const context = sources.map((c, i) => `[${i + 1}] (${c.filename}) ${c.text}`).join("\n\n");
    const planText = steps.map((st, i) => `${i + 1}. ${st.subquestion}`).join("\n");
    const r = await client.chat.completions.create({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: "You are a research analyst. Using ONLY the SOURCES, write a clear, well-structured answer to the QUESTION, organised around the SUB-QUESTIONS with a short bold label for each. Cite sources inline as [n]. If the sources don't cover something, say so plainly. Never invent facts. " + langInstruction(lang) },
        { role: "user", content: `QUESTION:\n${question}\n\nSUB-QUESTIONS:\n${planText}\n\nSOURCES:\n${context}` },
      ],
      temperature: 0.3,
    });
    return (r.choices[0].message.content || "").trim() || mockSynthesize(question, steps, sources);
  } catch (e) {
    console.error("synth error:", e.message);
    return mockSynthesize(question, steps, sources);
  }
}

app.post("/guest/deepdive", rateLimit, async (req, res) => {
  try {
    let { sessionId, sessionIds, question, lang } = req.body || {};
    if (!Array.isArray(sessionIds)) sessionIds = sessionId ? [sessionId] : [];
    const active = sessionIds.map((id) => sessions.get(id)).filter(Boolean);
    if (active.length === 0) return res.status(404).json({ error: "This session expired. Please upload the document again." });
    if (!question || !question.trim()) return res.status(400).json({ error: "Empty question." });

    const now = Date.now();
    const pool = [];
    for (const s of active) { s.created = now; for (const c of s.chunks) pool.push({ text: c.text, page: c.page, embedding: c.embedding, filename: s.filename }); }

    // 1) Plan the research
    const subquestions = await planResearch(question);

    // 2) Research each sub-question; merge passages into one global source list
    const globalSources = [];
    const indexOfPassage = new Map();
    const steps = [];
    for (const sq of subquestions) {
      const { top } = await retrieve(pool, sq);
      const refs = [];
      for (const c of top) {
        const key = c.text.slice(0, 120);
        let idx = indexOfPassage.get(key);
        if (idx === undefined) { globalSources.push(c); idx = globalSources.length; indexOfPassage.set(key, idx); }
        if (!refs.includes(idx)) refs.push(idx);
      }
      steps.push({ subquestion: sq, sourceRefs: refs.slice(0, 4) });
    }

    const qTokens = tokenize(question);
    const sources = globalSources.map((c, i) => {
      const sentence = bestSentence(c.text, qTokens);
      let snippet, highlight;
      if (sentence) {
        const idx = c.text.indexOf(sentence);
        const start = Math.max(0, idx - 40);
        snippet = (start > 0 ? "…" : "") + c.text.slice(start, Math.min(c.text.length, idx + sentence.length + 60)).trim();
        highlight = sentence.slice(0, 220);
      } else {
        snippet = c.text.slice(0, 160).trim();
        highlight = "";
      }
      return { index: i + 1, filename: c.filename, page: c.page, score: Math.round((c.score || 0) * 100), snippet, highlight };
    });

    // 3) Synthesise the cited report, then verify it
    const answer = await synthesizeReport(question, steps, globalSources, lang);
    const verification = await verifyAnswer(answer, globalSources);
    const topScore = sources.length ? Math.max(...sources.map((s) => s.score)) : 0;
    const confidence = { level: confidenceLevel(topScore), score: topScore };
    const plan = steps.map((st) => ({ subquestion: st.subquestion, sourceCount: st.sourceRefs.length }));

    res.json({ mode: "deepdive", plan, answer, sources, verification, confidence });
  } catch (e) {
    console.error("deepdive error:", e.message);
    res.status(500).json({ error: "Deep dive failed: " + e.message });
  }
});

// ------------------------------ compare documents ------------------------
// Research the same question against each document separately, then lay the
// answers out side by side with a short summary of the key differences.

function mockComparison(question, docNames, sources, perDoc) {
  const columns = perDoc.map((pd) => ({
    bullets: pd.refs.slice(0, 3).map((idx) => {
      const s = sources[idx - 1];
      const text = s ? (bestSentence(s.text, tokenize(question)) || s.text.slice(0, 140)).trim() : "";
      return { text, source: idx };
    }),
  }));
  return { columns, differences: "(Mock) With your real key this summarises the key differences between the documents." };
}

async function synthesizeComparison(question, docNames, sources, perDoc) {
  if (MOCK || !client || sources.length === 0) return mockComparison(question, docNames, sources, perDoc);
  try {
    const context = sources.map((c, i) => `[${i + 1}] (${c.filename}) ${c.text}`).join("\n\n");
    const docList = docNames.map((n, i) => `Document ${i + 1}: ${n}`).join("\n");
    const r = await client.chat.completions.create({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: 'Compare the documents on the QUESTION using ONLY the SOURCES. For each document, in order, give 2-4 short bullet points of what IT says about the question, each citing its source number. Then give one sentence on the key differences. Reply with ONLY JSON: {"columns":[{"bullets":[{"text":"...","source":<n>}]}], "differences":"..."} with exactly one column per document, in order. ' + langInstruction("auto") },
        { role: "user", content: `QUESTION:\n${question}\n\nDOCUMENTS:\n${docList}\n\nSOURCES:\n${context}` },
      ],
      temperature: 0.3,
    });
    const raw = (r.choices[0].message.content || "").trim();
    const parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    const columns = docNames.map((_, i) => {
      const col = Array.isArray(parsed.columns) ? parsed.columns[i] : null;
      const bullets = col && Array.isArray(col.bullets)
        ? col.bullets.map((b) => ({ text: String(b.text || "").trim(), source: Number.isInteger(b.source) && b.source >= 1 && b.source <= sources.length ? b.source : null })).filter((b) => b.text)
        : [];
      return { bullets };
    });
    return { columns, differences: String(parsed.differences || "").trim() };
  } catch (e) {
    console.error("compare synth error:", e.message);
    return mockComparison(question, docNames, sources, perDoc);
  }
}

app.post("/guest/compare", rateLimit, async (req, res) => {
  try {
    let { sessionIds, question } = req.body || {};
    if (!Array.isArray(sessionIds)) sessionIds = [];
    const active = sessionIds.map((id) => sessions.get(id)).filter(Boolean);
    if (active.length < 2) return res.status(400).json({ error: "Add at least two documents to compare." });
    question = (question && question.trim()) || "Compare these documents — key terms and notable differences.";

    const now = Date.now();
    const globalSources = [];
    const indexOfPassage = new Map();
    const perDoc = [];
    for (const s of active) {
      s.created = now;
      const pool = s.chunks.map((c) => ({ text: c.text, page: c.page, embedding: c.embedding, filename: s.filename }));
      const { top } = await retrieve(pool, question);
      const refs = [];
      for (const c of top) {
        const key = s.filename + "::" + c.text.slice(0, 120);
        let idx = indexOfPassage.get(key);
        if (idx === undefined) { globalSources.push(c); idx = globalSources.length; indexOfPassage.set(key, idx); }
        if (!refs.includes(idx)) refs.push(idx);
      }
      perDoc.push({ docName: s.filename, refs });
    }

    const qTokens = tokenize(question);
    const sources = globalSources.map((c, i) => {
      const sentence = bestSentence(c.text, qTokens);
      let snippet, highlight;
      if (sentence) {
        const idx = c.text.indexOf(sentence);
        const start = Math.max(0, idx - 40);
        snippet = (start > 0 ? "…" : "") + c.text.slice(start, Math.min(c.text.length, idx + sentence.length + 60)).trim();
        highlight = sentence.slice(0, 220);
      } else {
        snippet = c.text.slice(0, 160).trim();
        highlight = "";
      }
      return { index: i + 1, filename: c.filename, page: c.page, score: Math.round((c.score || 0) * 100), snippet, highlight };
    });

    const comp = await synthesizeComparison(question, active.map((s) => s.filename), globalSources, perDoc);
    res.json({ mode: "compare", question, docs: active.map((s) => s.filename), columns: comp.columns, differences: comp.differences, sources });
  } catch (e) {
    console.error("compare error:", e.message);
    res.status(500).json({ error: "Compare failed: " + e.message });
  }
});

app.post("/guest/ask", rateLimit, async (req, res) => {
  try {
    let { sessionId, sessionIds, question, history, lang } = req.body || {};
    // Accept one id (sessionId) or many (sessionIds) — we search across all of them.
    if (!Array.isArray(sessionIds)) sessionIds = sessionId ? [sessionId] : [];
    if (!Array.isArray(history)) history = [];
    const active = sessionIds.map((id) => sessions.get(id)).filter(Boolean);
    if (active.length === 0) return res.status(404).json({ error: "This session expired. Please upload the document again." });
    if (!question || !question.trim()) return res.status(400).json({ error: "Empty question." });

    // Pool passages from every chosen document, tagging each with its filename.
    const now = Date.now();
    const pool = [];
    for (const s of active) {
      s.created = now; // touch so it doesn't expire mid-chat
      for (const c of s.chunks) pool.push({ text: c.text, page: c.page, embedding: c.embedding, filename: s.filename });
    }

    // For follow-ups ("tell me more about that"), fold in the previous question.
    const lastUser = [...history].reverse().find((h) => h.role === "user" && h.text);
    const baseQuery = lastUser ? `${lastUser.text} ${question}` : question;

    // Multi-query: rephrase the question a few ways and retrieve for each, so
    // the answer is found even when the document uses different wording.
    const queries = await expandQuery(baseQuery);
    const qVecs = await embed(queries);

    const docsTokens = pool.map((c) => tokenize(c.text));
    // One dense ranking per query variation.
    const vecLists = qVecs.map((qv) => {
      const scored = pool.map((c, i) => ({ i, s: cosine(qv, c.embedding) }));
      return { ranked: [...scored].sort((a, b) => b.s - a.s).map((x) => x.i), scores: scored.map((x) => x.s) };
    });
    const bestVec = pool.map((_, i) => Math.max(...vecLists.map((v) => v.scores[i])));
    const topVec = Math.max(...bestVec);
    if (topVec < THRESHOLD) {
      return res.json({ refused: true, reason: `No passage cleared the ${Math.round(THRESHOLD * 100)}% relevance floor, so the model was never asked.` });
    }

    // Hybrid: a BM25 keyword ranking over all query variations...
    const bm = bm25Scores(queries.join(" "), docsTokens);
    const bmRank = pool.map((_, i) => i).sort((a, b) => bm[b] - bm[a]);
    // ...fused with every dense ranking via Reciprocal Rank Fusion.
    const rrf = rrfFuse([...vecLists.map((v) => v.ranked), bmRank]);
    const fused = pool
      .map((c, i) => ({ ...c, score: bestVec[i], rrf: rrf.get(i) || 0 }))
      .sort((a, b) => b.rrf - a.rrf)
      .slice(0, Math.max(TOP_K * 4, 20));

    // MMR for diversity among the fused candidates.
    const top = mmrSelect(fused, TOP_K, MMR_LAMBDA);

    const answer = await generate(question, top, history, lang);
    if (isRefusal(answer)) {
      return res.json({ refused: true, reason: "The model couldn't find this in the retrieved passages." });
    }

    const qTokens = tokenize(baseQuery);
    const sources = top.map((c, i) => {
      const sentence = bestSentence(c.text, qTokens);
      let snippet, highlight;
      if (sentence) {
        const idx = c.text.indexOf(sentence);
        const start = Math.max(0, idx - 40);
        snippet = (start > 0 ? "…" : "") + c.text.slice(start, Math.min(c.text.length, idx + sentence.length + 60)).trim();
        highlight = sentence.slice(0, 220); // the exact line behind the answer
      } else {
        snippet = c.text.slice(0, 160).trim();
        highlight = "";
      }
      return { index: i + 1, filename: c.filename, page: c.page, score: Math.round(c.score * 100), snippet, highlight };
    });
    const topScore = Math.max(...sources.map((s) => s.score));
    const confidence = { level: confidenceLevel(topScore), score: topScore };

    // Trust layer: fact-check the answer, claim by claim, against its sources.
    const verification = await verifyAnswer(answer, top);

    // Real telemetry from the retrieval pipeline — surfaced to the UI so the
    // hybrid search is visible, not just claimed.
    const trace = {
      passages: pool.length,                     // chunks searched across all docs
      queries: queries.length,                   // query variations (multi-query)
      vectorTop: Math.round(topVec * 100),       // best dense (semantic) match
      keywordHits: bm.filter((x) => x > 0).length, // passages BM25 matched on words
      fusedCandidates: fused.length,             // candidates after RRF fusion
      selected: top.length,                      // passages kept after MMR
      threshold: Math.round(THRESHOLD * 100),    // refusal floor
    };
    res.json({ answer, sources, confidence, trace, verification });
  } catch (e) {
    console.error("ask error:", e.message);
    res.status(500).json({ error: "Couldn't answer that: " + e.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n  Marginal guest-ai running on http://localhost:${PORT}`);
  console.log(`  Mode: ${MOCK ? "MOCK (no Gemini calls)" : "LIVE via " + BASE_URL}`);
  if (!MOCK && !API_KEY) console.log("  ⚠  No OPENAI_API_KEY set — add it to guest-ai/.env\n");
  else console.log("");
});