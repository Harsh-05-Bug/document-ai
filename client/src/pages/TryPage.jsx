import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { setGuestHandoff } from "./guestHandoff.js";
import { renderMarkdown } from "./markdown.jsx";
import { useTheme, ThemeIcon } from "./theme.jsx";
import { SAMPLES } from "./samples.js";
import { useUiLang, makeT, UI_LANGS } from "./i18n.js";
import "./try.css";

// Map our language codes to BCP-47 tags for speech (voice input + read-aloud).
const LANG_BCP = {
  en: "en-US", hi: "hi-IN", bn: "bn-IN", ta: "ta-IN", te: "te-IN", mr: "mr-IN",
  gu: "gu-IN", kn: "kn-IN", ml: "ml-IN", pa: "pa-IN", ur: "ur-PK", or: "or-IN",
  es: "es-ES", fr: "fr-FR", de: "de-DE", pt: "pt-PT", ar: "ar-SA", zh: "zh-CN",
  ja: "ja-JP", ru: "ru-RU",
};
const getSpeechRecognition = () =>
  (typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;
const hasTTS = () => typeof window !== "undefined" && "speechSynthesis" in window;

// Strip markdown and citation markers so read-aloud sounds natural.
function plainForSpeech(text) {
  return (text || "")
    .replace(/\[\d+(?:\s*,\s*\d+)*\]/g, "")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Render a source snippet, marking the exact sentence the answer rests on.
function renderSnippet(s) {
  const text = s.snippet || "";
  const hl = s.highlight;
  const i = hl ? text.indexOf(hl) : -1;
  if (i < 0) return <>“{text}…”</>;
  return <>“{text.slice(0, i)}<mark className="mg-mk">{hl}</mark>{text.slice(i + hl.length)}…”</>;
}

// Shared source list (used by answers, deep dives and comparisons).
function SourceList({ m, t }) {
  if (!m.sources || !m.sources.length) return null;
  const label = m.sources.length === 1 ? (t ? t("oneSource") : "1 source") : m.sources.length + " " + (t ? t("sources") : "sources");
  return (
    <div className="mg-ansrc">
      <div className="mg-lbl">{label}</div>
      {m.sources.map((s) => (
        <div className="mg-src" key={s.index} id={"cite-" + m.id + "-" + s.index}>
          <span className="mg-ix">{s.index}</span>
          <span>
            <span className="mg-fn">{s.filename}</span>
            <span className="mg-pg">page {s.page} · <b>{s.score}% match</b></span>
            <span className="mg-snip">{renderSnippet(s)}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// The AI analyst's instant brief for an uploaded document: type, TL;DR, key
// points, obligations/deadlines, and risks — generated the moment it's ready.
function BriefPanel({ doc }) {
  const b = doc.brief;
  if (!b && !doc.summary) return null;
  const section = (cls, label, icon, items) =>
    items && items.length ? (
      <div className={"mg-brief-sec " + cls}>
        <div className="mg-brief-lbl">{icon}{label}</div>
        <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
      </div>
    ) : null;
  return (
    <div className="mg-brief">
      <div className="mg-brief-head">
        <span className="mg-brief-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 3h8l4 4v14a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M14 3v4h4" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg></span>
        <div className="mg-brief-id">
          <div className="mg-brief-name">{doc.short}</div>
          {b && b.docType ? <div className="mg-brief-type">{b.docType}</div> : null}
        </div>
        <span className="mg-brief-tag"><svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" fill="currentColor" /></svg>AI brief</span>
      </div>
      {doc.summary ? <p className="mg-brief-sum">{doc.summary}</p> : null}
      {section("mg-brief-key", "Key points", <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>, b && b.keyPoints)}
      {section("mg-brief-act", "Obligations & dates", <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>, b && b.actions)}
      {section("mg-brief-risk", "Watch-outs", <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M12 4l9 16H3l9-16z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M12 10v4M12 17h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>, b && b.risks)}
    </div>
  );
}

// The trust layer: shows how much of an answer is grounded in the sources,
// with a per-claim breakdown. This is the product's "answers you can trust" core.
function VerifyPanel({ v }) {
  if (!v || !v.total) return null;
  const label =
    v.level === "high" ? "Verified against your sources"
    : v.level === "medium" ? "Mostly grounded — a couple of soft spots"
    : "Low grounding — double-check this";
  const vIcon = (verdict) => {
    if (verdict === "supported") return <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
    if (verdict === "partial") return <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" /><path d="M12 3a9 9 0 010 18z" fill="currentColor" /></svg>;
    return <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /></svg>;
  };
  const vWord = (verdict) => (verdict === "supported" ? "Supported" : verdict === "partial" ? "Partly supported" : "Not found in sources");
  return (
    <details className={"mg-verify mg-verify-" + v.level}>
      <summary>
        <span className="mg-vtop">
          <span className="mg-vbadge">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {label}
          </span>
          <span className="mg-vscore">{v.score}%</span>
        </span>
        <span className="mg-vbar"><span style={{ width: Math.max(4, v.score) + "%" }} /></span>
        <span className="mg-vsub">{v.supported} of {v.total} statements backed by your sources{v.flagged ? ` · ${v.flagged} flagged` : ""} · tap to inspect each</span>
      </summary>
      <div className="mg-vclaims">
        {v.claims.map((c, i) => (
          <div className={"mg-vclaim mg-vc-" + c.verdict} key={i}>
            <span className="mg-vicon" title={vWord(c.verdict)}>{vIcon(c.verdict)}</span>
            <span className="mg-vtext">{c.text}{c.source ? <span className="mg-vchip">source {c.source}</span> : null}</span>
          </div>
        ))}
      </div>
    </details>
  );
}

function SampleIcon({ name }) {
  if (name === "cloud") return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M7 18a4 4 0 010-8 5 5 0 019.6-1.3A3.5 3.5 0 0117.5 18H7z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>);
  if (name === "briefcase") return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="3" y="7" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="2" /><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2" stroke="currentColor" strokeWidth="2" /></svg>);
  return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M3 11l9-7 9 7" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M5 10v9a1 1 0 001 1h12a1 1 0 001-1v-9" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>);
}

/**
 * Free lane — the no-login "try it" experience, wired to the guest-ai helper.
 *
 * It uploads your file to the small helper service, which reads it, indexes it
 * and answers questions from it with page citations. Nothing is stored — close
 * the tab and the helper forgets it.
 *
 * The helper runs locally (start it with:  cd guest-ai  &&  npm start ).
 * If you run it on a different port, change API below.
 */
// Local dev defaults to the helper on :8787. In production set
// VITE_GUEST_API_URL (e.g. https://your-guest-ai.onrender.com) in the client env.
const API = (import.meta.env && import.meta.env.VITE_GUEST_API_URL) || "http://localhost:8787";

const TRACE = ["Reading your question", "Searching your document", "Writing an answer from the passages found"];
const DEEP_TRACE = ["Planning the research", "Breaking it into sub-questions", "Researching each angle", "Synthesizing a cited report", "Verifying every claim"];
const COMPARE_TRACE = ["Reading each document", "Researching the question in both", "Laying out the differences"];
const LANGS = [
  { code: "auto", label: "Auto-detect" },
  { code: "en", label: "English" },
  // Indian languages
  { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "bn", label: "বাংলা (Bengali)" },
  { code: "ta", label: "தமிழ் (Tamil)" },
  { code: "te", label: "తెలుగు (Telugu)" },
  { code: "mr", label: "मराठी (Marathi)" },
  { code: "gu", label: "ગુજરાતી (Gujarati)" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { code: "ml", label: "മലയാളം (Malayalam)" },
  { code: "pa", label: "ਪੰਜਾਬੀ (Punjabi)" },
  { code: "ur", label: "اردو (Urdu)" },
  { code: "or", label: "ଓଡ଼ିଆ (Odia)" },
  // Other world languages
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "pt", label: "Português" },
  { code: "ar", label: "العربية" },
  { code: "zh", label: "中文" },
  { code: "ja", label: "日本語" },
  { code: "ru", label: "Русский" },
];
const CHIPS = ["Summarize this document", "What are the key points?", "What dates or amounts are mentioned?"];
const FOLLOWUPS = ["Summarize the key points", "Any important dates or amounts?", "Explain that more simply"];

function shorten(name) {
  if (name.length <= 24) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > -1 ? name.slice(dot) : "";
  return name.slice(0, 20) + "…" + ext;
}

export default function TryPage() {
  const [dark, setDark] = useTheme();
  const [uiLang, setUiLang] = useUiLang();         // interface language
  const t = makeT(uiLang);
  const [deep, setDeep] = useState(false);        // agentic "Deep dive" research mode
  const [lang, setLang] = useState("auto");       // answer language
  const [listening, setListening] = useState(false); // voice input active
  const [speakingId, setSpeakingId] = useState(null); // message being read aloud
  const [feedback, setFeedback] = useState({});       // messageId -> "up" | "down"
  const [docsOpen, setDocsOpen] = useState(true);      // documents panel (collapsible on mobile)
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);
  const didCollapse = useRef(false);
  const [docs, setDocs] = useState([]);           // {id,name,short,status,stage,sessionId,pages,file}
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [uploadError, setUploadError] = useState("");

  const idRef = useRef(1);
  const answered = useRef(0);
  const upsellShown = useRef(false);
  const scrollRef = useRef(null);
  const fileRef = useRef(null);
  const nid = () => "m" + idRef.current++;
  const readyDocs = docs.filter((d) => d.status === "ready");
  const sessionIds = readyDocs.map((d) => d.sessionId).filter(Boolean);
  const hasReadyDoc = readyDocs.length > 0;
  const lastMsgId = messages.length ? messages[messages.length - 1].id : null;
  // AI-suggested questions, merged across all ready documents (deduped).
  const suggestedChips = (() => {
    const all = [];
    for (const d of readyDocs) for (const s of d.suggestions || []) if (!all.includes(s)) all.push(s);
    return all.slice(0, 4);
  })();

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // Desktop: the chat column scrolls internally. Mobile: the page scrolls.
    if (el.scrollHeight > el.clientHeight + 4) {
      el.scrollTop = el.scrollHeight;
    } else {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    }
  }, [messages]);

  // ------------------------------- upload -------------------------------
  async function uploadFile(file) {
    const lower = file.name.toLowerCase();
    if (!/\.(pdf|docx|txt|csv|md)$/.test(lower)) {
      setUploadError("That file type isn't supported here. Use a PDF, Word (.docx), TXT, CSV or MD file.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError("That file is a bit large for the free lane (max 15 MB). Try a smaller one.");
      return;
    }
    setUploadError("");

    const id = nid();
    // keep the real File so "Save it" can push it into the new account later
    setDocs((d) => [{ id, name: file.name, short: shorten(file.name), status: "processing", stage: "Uploading…", file }, ...d]);

    const stages = ["Extracting text…", "Splitting into passages…", "Creating embeddings…"];
    let si = 0;
    const iv = setInterval(() => {
      if (si < stages.length) { const s = stages[si]; si++; setDocs((d) => d.map((x) => (x.id === id ? { ...x, stage: s } : x))); }
    }, 750);

    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch(API + "/guest/upload", { method: "POST", body: fd });
      const data = await r.json();
      clearInterval(iv);
      if (r.status === 429) {
        setUploadError(data.error || "You're going a bit fast. Please wait a moment.");
        setDocs((d) => d.filter((x) => x.id !== id));
        return;
      }
      if (!r.ok) throw new Error(data.error || "Upload failed");
      setDocs((d) => d.map((x) => (x.id === id ? { ...x, status: "ready", stage: `Ready · ${data.pages} page${data.pages === 1 ? "" : "s"}`, sessionId: data.sessionId, pages: data.pages, suggestions: data.suggestions || [], summary: data.summary || "", brief: data.brief || null } : x)));
    } catch (e) {
      clearInterval(iv);
      const down = /failed to fetch|networkerror|load failed/i.test(e.message);
      setDocs((d) => d.map((x) => (x.id === id ? { ...x, status: "error", stage: down ? "Helper not running" : "Couldn't read this file" } : x)));
    }
  }

  function onFile(e) {
    const f = e.target.files && e.target.files[0];
    if (f) uploadFile(f);
    e.target.value = "";
  }

  // One-click demo: turn a built-in sample into a File and run the normal pipeline.
  function loadSample(sample) {
    if (docs.some((d) => d.name === sample.filename)) return;
    const file = new File([sample.text], sample.filename, { type: "text/plain" });
    uploadFile(file);
  }

  // Download the whole Q&A (with sources) as a Markdown file — nothing is
  // stored server-side, so this is how a visitor keeps their research.
  function exportChat() {
    const docNames = readyDocs.map((d) => d.name).join(", ");
    const out = ["# Marginal — document chat", "", `_Exported ${new Date().toLocaleString()}_`];
    if (docNames) out.push(`_Documents: ${docNames}_`);
    out.push("");
    for (const m of messages) {
      if (m.role === "user") out.push(`## Q: ${m.text}`, "");
      else if (m.role === "bot" && m.phase === "answer") {
        out.push(m.answer, "");
        if (m.sources && m.sources.length) {
          out.push("**Sources**");
          for (const s of m.sources) out.push(`- [${s.index}] ${s.filename}, page ${s.page} — ${s.score}% match`);
          out.push("");
        }
      } else if (m.role === "bot" && m.phase === "refusal") {
        out.push("_No answer — nothing in the document matched._", "");
      }
    }
    const blob = new Blob([out.join("\n")], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "marginal-chat.md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  function onDrop(e) {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) uploadFile(f);
  }

  // -------------------------------- ask --------------------------------
  async function ask(raw) {
    const q = (raw || "").trim();
    if (!q || busy) return;

    if (sessionIds.length === 0) {
      setMessages((m) => [...m, { id: nid(), role: "user", text: q }, { id: nid(), role: "bot", phase: "nodoc" }]);
      return;
    }

    // recent turns, so follow-ups like "tell me more about that" keep context
    const history = messages
      .filter((m) => m.role === "user" || (m.role === "bot" && m.phase === "answer"))
      .map((m) => (m.role === "user" ? { role: "user", text: m.text } : { role: "assistant", text: m.answer }))
      .slice(-6);

    const isDeep = deep;
    setBusy(true);
    const botId = nid();
    const trace = isDeep ? DEEP_TRACE : TRACE;
    setMessages((m) => [...m, { id: nid(), role: "user", text: q }, { id: botId, role: "bot", phase: "thinking", deep: isDeep, traceStep: 0 }]);

    let step = 0;
    const iv = setInterval(() => {
      step = Math.min(step + 1, trace.length - 1);
      setMessages((m) => m.map((x) => (x.id === botId ? { ...x, traceStep: step } : x)));
    }, isDeep ? 900 : 650);

    try {
      const r = await fetch(API + (isDeep ? "/guest/deepdive" : "/guest/ask"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isDeep ? { sessionIds, question: q, lang } : { sessionIds, question: q, history, lang }),
      });
      const data = await r.json();
      clearInterval(iv);
      if (!r.ok) throw new Error(data.error || "Request failed");

      if (data.refused) {
        setMessages((m) => m.map((x) => (x.id === botId ? { ...x, phase: "refusal", reason: data.reason } : x)));
      } else {
        const full = data.answer || "";
        const words = full.split(/(\s+)/); // keep the whitespace tokens
        setMessages((m) => m.map((x) => (x.id === botId ? { ...x, phase: isDeep ? "deepdive" : "answer", answer: full, plan: data.plan || null, sources: data.sources || [], confidence: data.confidence || null, trace: data.trace || null, verification: data.verification || null, revealed: 0, streaming: true } : x)));
        // reveal the answer word by word for a live, "typing" feel
        let i = 0;
        const rv = setInterval(() => {
          i += 2; // words and spaces alternate, so advance two tokens per tick
          if (i >= words.length) {
            clearInterval(rv);
            setMessages((m) => m.map((x) => (x.id === botId ? { ...x, revealed: words.length, streaming: false } : x)));
          } else {
            setMessages((m) => m.map((x) => (x.id === botId ? { ...x, revealed: i } : x)));
          }
        }, 30);
      }
      answered.current++;
      if (answered.current >= 2 && !upsellShown.current) {
        upsellShown.current = true;
        setMessages((m) => [...m, { id: nid(), role: "upsell" }]);
      }
    } catch (e) {
      clearInterval(iv);
      const down = /failed to fetch|networkerror|load failed/i.test(e.message);
      setMessages((m) => m.map((x) => (x.id === botId ? { ...x, phase: "error", down, error: e.message } : x)));
    } finally {
      setBusy(false);
    }
  }

  function send() {
    const v = input;
    setInput("");
    ask(v);
  }

  // On a phone, collapse the documents panel once the first doc is ready so the
  // chat takes the screen (one-time; the user can reopen it any time).
  useEffect(() => {
    if (!didCollapse.current && readyDocs.length >= 1 && typeof window !== "undefined" && window.innerWidth <= 820) {
      setDocsOpen(false);
      didCollapse.current = true;
    }
  }, [readyDocs.length]);

  // ⌘K / Ctrl+K jumps to the question box from anywhere.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        if (inputRef.current) inputRef.current.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Ask a random suggested question — a fun way to start.
  function surpriseMe() {
    const pool = suggestedChips.length ? suggestedChips : CHIPS;
    if (!pool.length || busy) return;
    ask(pool[Math.floor(Math.random() * pool.length)]);
  }

  // Side-by-side comparison across the loaded documents.
  async function compareDocs() {
    if (busy || sessionIds.length < 2) return;
    const q = input.trim();
    setBusy(true);
    setInput("");
    const botId = nid();
    setMessages((m) => [...m, { id: nid(), role: "user", text: q || "Compare my documents" }, { id: botId, role: "bot", phase: "thinking", comparing: true, traceStep: 0 }]);

    let step = 0;
    const iv = setInterval(() => {
      step = Math.min(step + 1, COMPARE_TRACE.length - 1);
      setMessages((m) => m.map((x) => (x.id === botId ? { ...x, traceStep: step } : x)));
    }, 800);

    try {
      const r = await fetch(API + "/guest/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionIds, question: q || undefined }),
      });
      const data = await r.json();
      clearInterval(iv);
      if (!r.ok) throw new Error(data.error || "Compare failed");
      setMessages((m) => m.map((x) => (x.id === botId ? { ...x, phase: "compare", question: data.question, docs: data.docs || [], columns: data.columns || [], differences: data.differences || "", sources: data.sources || [] } : x)));
    } catch (e) {
      clearInterval(iv);
      const down = /failed to fetch|networkerror|load failed/i.test(e.message);
      setMessages((m) => m.map((x) => (x.id === botId ? { ...x, phase: "error", down, error: e.message } : x)));
    } finally {
      setBusy(false);
    }
  }

  function copyAnswer(id, text) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
    }).catch(() => {});
  }

  // Clear the conversation but keep the uploaded document(s) ready to ask again.
  function newChat() {
    setMessages([]);
    answered.current = 0;
    upsellShown.current = false;
    setCopiedId(null);
  }

  // Remove a document from the list. If it was the active one, fall back to
  // another ready document, or clear the selection.
  function removeDoc(e, id) {
    e.stopPropagation();
    setDocs((d) => d.filter((x) => x.id !== id));
  }

  // Called when the guest clicks a "Save it" / "Create an account" link.
  // Stashes the active document's file so the register page can save it.
  function stashForSave() {
    const files = readyDocs.map((d) => d.file).filter(Boolean);
    setGuestHandoff(files.length ? { files } : null);
  }

  // Voice input: dictate a question with the browser's speech recognition.
  function toggleMic() {
    const SR = getSpeechRecognition();
    if (!SR) return;
    if (listening) { try { recognitionRef.current && recognitionRef.current.stop(); } catch (e) { /* ignore */ } return; }
    const rec = new SR();
    rec.lang = LANG_BCP[lang] || LANG_BCP[uiLang] || "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      const txt = Array.from(e.results).map((r) => r[0].transcript).join("");
      setInput(txt);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    try { rec.start(); } catch (e) { setListening(false); }
  }

  // Read an answer aloud, in the answer's language where we know it.
  function speakAnswer(m) {
    if (!hasTTS()) return;
    const synth = window.speechSynthesis;
    if (speakingId === m.id) { synth.cancel(); setSpeakingId(null); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(plainForSpeech(m.answer));
    if (lang !== "auto" && LANG_BCP[lang]) u.lang = LANG_BCP[lang];
    u.onend = () => setSpeakingId(null);
    u.onerror = () => setSpeakingId(null);
    setSpeakingId(m.id);
    synth.speak(u);
  }

  // Clicking a [n] chip in an answer scrolls to that source card and flashes it.
  function scrollToSource(messageId, n) {
    const el = document.getElementById("cite-" + messageId + "-" + n);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("mg-src-flash");
    void el.offsetWidth; // restart the animation if it's already running
    el.classList.add("mg-src-flash");
    window.setTimeout(() => el.classList.remove("mg-src-flash"), 1500);
  }

  return (
    <div className={"mg-try" + (dark ? " mg-dark" : "")}>
      <div className="mg-sessionbar">
        <span className="mg-flash" />
        {t("sessionBar")}
        <Link to="/register" onClick={stashForSave}>{t("createAccount")}</Link>
      </div>

      <div className="mg-applayout">
        {/* documents */}
        <aside className={"mg-docside" + (docsOpen ? "" : " collapsed")}>
          <div className="mg-sidehead">
            <button className="mg-docs-toggle" onClick={() => setDocsOpen((v) => !v)} aria-expanded={docsOpen} aria-label={t("yourDocuments")}>
              <h3>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M4 7a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
                {t("yourDocuments")}{readyDocs.length > 0 ? ` (${readyDocs.length})` : ""}
              </h3>
              <svg className="mg-docs-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <div className="mg-sidehead-ctrl">
              <label className="mg-uilang" title={t("interface")}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" /><path d="M3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18" stroke="currentColor" strokeWidth="2" /></svg>
                <select value={uiLang} onChange={(e) => setUiLang(e.target.value)} aria-label={t("interface")}>
                  {UI_LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                </select>
              </label>
              <button className="mg-themebtn" onClick={() => setDark((d) => !d)} aria-label="Toggle dark mode" title="Toggle dark mode">
                <ThemeIcon dark={dark} />
              </button>
            </div>
          </div>

          <div className="mg-docside-body">
          <div
            className={"mg-drop" + (drag ? " mg-drag" : "")}
            role="button" tabIndex={0}
            onClick={() => fileRef.current && fileRef.current.click()}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileRef.current && fileRef.current.click(); } }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
          >
            <div className="mg-ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 16V4M12 4L7 9M12 4l5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /><path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg></div>
            <b>{t("dropTitle")}</b>
            <small>{t("dropBody")}</small>
          </div>
          <input ref={fileRef} type="file" style={{ display: "none" }} accept=".pdf,.docx,.txt,.csv,.md" onChange={onFile} />
          {uploadError && <div className="mg-uperr">{uploadError}</div>}

          {docs.length === 0 && (
            <div className="mg-sidesamples">
              <div className="mg-samples-lbl">{t("orTryExample")}</div>
              {SAMPLES.map((s) => (
                <button key={s.id} className="mg-sidesample" onClick={() => loadSample(s)}>
                  <span className="mg-sampleic"><SampleIcon name={s.icon} /></span>
                  {s.label}
                </button>
              ))}
            </div>
          )}

          <div className="mg-doclist">
            {docs.map((d) => (
              <div
                key={d.id}
                className={"mg-doc" + (d.status === "ready" ? " mg-ready" : "") + (d.status === "error" ? " mg-error" : "")}
              >
                <span className="mg-fi" aria-hidden="true">
                  <svg width="34" height="40" viewBox="0 0 34 40" fill="none"><rect x="1" y="1" width="32" height="38" rx="4" fill="var(--surface)" stroke="var(--line)" strokeWidth="2" /><rect x="7" y="9" width="20" height="3" rx="1.5" fill="var(--yellow)" /><rect x="7" y="16" width="20" height="2.5" rx="1.25" fill="var(--line)" /><rect x="7" y="22" width="14" height="2.5" rx="1.25" fill="var(--line)" /></svg>
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="mg-fn">{d.short}</div>
                  <div className="mg-st"><span className="mg-dp" /> {d.stage}</div>
                </div>
                <button className="mg-docx" onClick={(e) => removeDoc(e, d.id)} aria-label="Remove document" title="Remove">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                </button>
              </div>
            ))}
          </div>

          <div className="mg-tip">{t("sidebarHint")}</div>
          </div>
        </aside>

        {/* chat */}
        <section className="mg-chat">
          {messages.length > 0 && (
            <div className="mg-chathead">
              <span className="mg-chdoc">{readyDocs.length === 0 ? "Chat" : readyDocs.length === 1 ? shorten(readyDocs[0].name) : readyDocs.length + " documents"}</span>
              <div className="mg-chactions">
                {messages.some((m) => m.role === "bot" && m.phase === "answer") && (
                  <button className="mg-newchat" onClick={exportChat} title="Download this chat as Markdown">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 4v10M8 10l4 4 4-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /><path d="M5 19h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                    {t("export")}
                  </button>
                )}
                <button className="mg-newchat" onClick={newChat}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                  {t("newChat")}
                </button>
              </div>
            </div>
          )}
          <div className="mg-scroll" ref={scrollRef}>
            <div className="mg-chatwrap">
              {messages.length === 0 && (
                <div className="mg-empty">
                  <div className="mg-orb"><svg width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M8 10h8M8 14h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M21 12a8 8 0 01-8 8H5l-1.5 1.5A1 1 0 012 20.8V12a8 8 0 018-8h3a8 8 0 018 8z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg></div>
                  {hasReadyDoc ? (
                    <>
                      <h2>{readyDocs.length === 1 ? t("askAnything") : `Ask across your ${readyDocs.length} documents`}</h2>
                      {readyDocs.some((d) => d.summary || d.brief) && (
                        <div className="mg-briefs">
                          {readyDocs.filter((d) => d.summary || d.brief).map((d) => (
                            <BriefPanel key={d.id} doc={d} />
                          ))}
                        </div>
                      )}
                      <p>{suggestedChips.length ? "Here are some things you could ask:" : <>I&apos;ll answer only from {readyDocs.length === 1 ? "this document" : "these documents"} and show you the page behind every claim.</>}</p>
                      <div className="mg-chips">
                        {(suggestedChips.length ? suggestedChips : CHIPS).map((q) => (<button key={q} className="mg-chip" onClick={() => ask(q)}>{q}</button>))}
                        <button className="mg-chip mg-chip-surprise" onClick={surpriseMe} title="Ask a random question">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="2" /><circle cx="9" cy="9" r="1.3" fill="currentColor" /><circle cx="15" cy="15" r="1.3" fill="currentColor" /><circle cx="15" cy="9" r="1.3" fill="currentColor" /><circle cx="9" cy="15" r="1.3" fill="currentColor" /></svg>
                          Surprise me
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <h2>{t("addDocTitle")}</h2>
                      <p>{t("addDocBody")}</p>
                      <div className="mg-samples">
                        <div className="mg-samples-lbl">{t("noFileExample")}</div>
                        <div className="mg-samplerow">
                          {SAMPLES.map((s) => (
                            <button key={s.id} className="mg-samplebtn" onClick={() => loadSample(s)}>
                              <span className="mg-sampleic"><SampleIcon name={s.icon} /></span>
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {messages.map((m) => {
                if (m.role === "user") {
                  return (
                    <div key={m.id} className="mg-msg mg-user">
                      <div className="mg-av">You</div>
                      <div className="mg-content">{m.text}</div>
                    </div>
                  );
                }
                if (m.role === "upsell") {
                  return (
                    <div key={m.id} className="mg-upsell">
                      <div className="mg-utext"><b>Want to keep this document?</b><span>Create a free account and this document is saved into your first workspace, ready whenever you come back.</span></div>
                      <Link className="mg-btn mg-btn-grape" to="/register" onClick={stashForSave}>Save it</Link>
                    </div>
                  );
                }
                return (
                  <div key={m.id} className="mg-msg mg-bot">
                    <div className="mg-av">M</div>
                    <div className="mg-content">
                      {m.phase === "thinking" && (
                        <div className="mg-trace">
                          {(m.comparing ? COMPARE_TRACE : m.deep ? DEEP_TRACE : TRACE).map((label, i) => (
                            <div key={i} className={"mg-s" + (i < m.traceStep ? " mg-done" : i === m.traceStep ? " mg-active" : "")}>
                              <span className="mg-ri">
                                {i < m.traceStep
                                  ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="var(--aqua)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                  : i === m.traceStep ? <span className="mg-spin" /> : null}
                              </span>
                              {i <= m.traceStep ? label : ""}
                            </div>
                          ))}
                        </div>
                      )}

                      {(m.phase === "answer" || m.phase === "deepdive") && (
                        <>
                          {m.phase === "deepdive" && (
                            <div className="mg-deep">
                              <div className="mg-deep-head">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M8 11h6M11 8v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                                Deep dive · researched {m.plan ? m.plan.length : 0} {m.plan && m.plan.length === 1 ? "angle" : "angles"}
                              </div>
                              {m.plan && (
                                <ol className="mg-deep-plan">
                                  {m.plan.map((p, i) => (
                                    <li key={i}>
                                      <span className="mg-deep-q">{p.subquestion}</span>
                                      <span className="mg-deep-n">{p.sourceCount} {p.sourceCount === 1 ? "source" : "sources"}</span>
                                    </li>
                                  ))}
                                </ol>
                              )}
                            </div>
                          )}
                          <div className="mg-ans">
                            {m.streaming
                              ? <>{m.answer.split(/(\s+)/).slice(0, m.revealed).join("")}<span className="mg-caret" /></>
                              : renderMarkdown(m.answer, { onCite: (n) => scrollToSource(m.id, n) })}
                          </div>
                          {!m.streaming && m.verification && <VerifyPanel v={m.verification} />}
                          {!m.streaming && m.confidence && (
                            <div className={"mg-conf mg-conf-" + m.confidence.level}>
                              <span className="mg-cdot" />
                              {m.confidence.level === "high" ? t("confHigh") : m.confidence.level === "medium" ? t("confMed") : t("confLow")}
                              <span className="mg-cscore">{m.confidence.score}% match</span>
                            </div>
                          )}
                          {!m.streaming && m.trace && (
                            <details className="mg-tracebox">
                              <summary>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                                {t("howFound")}
                              </summary>
                              <div className="mg-tracegrid">
                                <div><b>{m.trace.passages}</b><span>passages searched</span></div>
                                <div><b>{m.trace.queries}</b><span>query {m.trace.queries === 1 ? "variation" : "variations"}</span></div>
                                <div><b>{m.trace.vectorTop}%</b><span>top semantic match</span></div>
                                <div><b>{m.trace.keywordHits}</b><span>keyword matches</span></div>
                                <div><b>{m.trace.fusedCandidates}</b><span>fused candidates</span></div>
                                <div><b>{m.trace.selected}</b><span>passages used</span></div>
                              </div>
                              <div className="mg-traceflow">Semantic vectors + BM25 keywords → Reciprocal Rank Fusion → MMR diversity → answered only above the {m.trace.threshold}% relevance floor.</div>
                            </details>
                          )}
                          {!m.streaming && (
                            <div className="mg-actions">
                              <button className="mg-actbtn" onClick={() => copyAnswer(m.id, m.answer)}>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="2" /><path d="M5 15V5a2 2 0 012-2h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                                {copiedId === m.id ? t("copied") : t("copy")}
                              </button>
                              {hasTTS() && (
                                <button className={"mg-actbtn" + (speakingId === m.id ? " mg-act-on" : "")} onClick={() => speakAnswer(m)} title="Read aloud">
                                  {speakingId === m.id
                                    ? <><svg width="13" height="13" viewBox="0 0 24 24" fill="none"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" /></svg>Stop</>
                                    : <><svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M4 9v6h4l5 4V5L8 9H4z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M16 8.5a4 4 0 010 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>Listen</>}
                                </button>
                              )}
                              <div className="mg-fb">
                                <button className={"mg-fbbtn" + (feedback[m.id] === "up" ? " mg-fb-up" : "")} onClick={() => setFeedback((f) => ({ ...f, [m.id]: "up" }))} title="Helpful" aria-label="Helpful">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M7 22V11l5-9a3 3 0 013 3v4h4.5a2 2 0 011.95 2.46l-1.6 7A2 2 0 0117.9 22H7z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M7 11H4a1 1 0 00-1 1v9a1 1 0 001 1h3" stroke="currentColor" strokeWidth="1.8" /></svg>
                                </button>
                                <button className={"mg-fbbtn" + (feedback[m.id] === "down" ? " mg-fb-down" : "")} onClick={() => setFeedback((f) => ({ ...f, [m.id]: "down" }))} title="Not helpful" aria-label="Not helpful">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M17 2v11l-5 9a3 3 0 01-3-3v-4H4.5a2 2 0 01-1.95-2.46l1.6-7A2 2 0 016.1 2H17z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M17 13h3a1 1 0 001-1V3a1 1 0 00-1-1h-3" stroke="currentColor" strokeWidth="1.8" /></svg>
                                </button>
                                {feedback[m.id] && <span className="mg-fbthanks">Thanks!</span>}
                              </div>
                            </div>
                          )}
                          {!m.streaming && m.sources.length > 0 && (
                            <div className="mg-ansrc">
                              <div className="mg-lbl">{m.sources.length === 1 ? t("oneSource") : m.sources.length + " " + t("sources")}</div>
                              {m.sources.map((s) => (
                                <div className="mg-src" key={s.index} id={"cite-" + m.id + "-" + s.index}>
                                  <span className="mg-ix">{s.index}</span>
                                  <span>
                                    <span className="mg-fn">{s.filename}</span>
                                    <span className="mg-pg">page {s.page} · <b>{s.score}% match</b></span>
                                    <span className="mg-snip">{renderSnippet(s)}</span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                          {m.id === lastMsgId && !m.streaming && !busy && (
                            <div className="mg-followups">
                              {FOLLOWUPS.map((q) => (
                                <button key={q} className="mg-chip" onClick={() => ask(q)}>{q}</button>
                              ))}
                            </div>
                          )}
                        </>
                      )}

                      {m.phase === "compare" && (
                        <>
                          <div className="mg-cmp">
                            <div className="mg-cmp-head">
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="7" height="16" rx="1.5" stroke="currentColor" strokeWidth="2" /><rect x="14" y="4" width="7" height="16" rx="1.5" stroke="currentColor" strokeWidth="2" /></svg>
                              Comparison · {m.docs.length} documents
                            </div>
                            {m.differences && <div className="mg-cmp-diff"><b>Key differences</b> {m.differences}</div>}
                            <div className="mg-cmp-cols" style={{ gridTemplateColumns: `repeat(${Math.max(1, m.docs.length)}, minmax(0, 1fr))` }}>
                              {m.docs.map((dn, ci) => (
                                <div className="mg-cmp-col" key={ci}>
                                  <div className="mg-cmp-dn"><span className="mg-cmp-badge">{ci + 1}</span>{shorten(dn)}</div>
                                  <ul>
                                    {(m.columns[ci] && m.columns[ci].bullets.length)
                                      ? m.columns[ci].bullets.map((b, bi) => (
                                          <li key={bi}>{b.text} {b.source ? <button type="button" className="mg-cite" onClick={() => scrollToSource(m.id, b.source)} title={"Jump to source " + b.source}>{b.source}</button> : null}</li>
                                        ))
                                      : <li className="mg-cmp-empty">No relevant content found here.</li>}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </div>
                          <SourceList m={m} t={t} />
                        </>
                      )}

                      {m.phase === "refusal" && (
                        <div className="mg-refusal">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 8v5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><circle cx="12" cy="16.5" r="1.3" fill="currentColor" /><path d="M12 3l9 16H3L12 3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
                          <div>I couldn&apos;t find anything about that in this document, so I&apos;m not going to guess.<div className="mg-floor">{m.reason}</div></div>
                        </div>
                      )}

                      {m.phase === "nodoc" && (
                        <div className="mg-berror">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 8v5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><circle cx="12" cy="16.5" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" /></svg>
                          <div>Add a document first — drop a file into the panel on the left, then ask away.</div>
                        </div>
                      )}

                      {m.phase === "error" && (
                        <div className="mg-berror">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 8v5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><circle cx="12" cy="16.5" r="1.3" fill="currentColor" /><path d="M12 3l9 16H3L12 3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
                          <div>{m.down ? <>Can&apos;t reach the helper service. Start it in a terminal: <code>cd guest-ai</code> then <code>npm start</code>, and try again.</> : m.error}</div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mg-composer">
            <div className="mg-modebar">
              <button className={"mg-deeptoggle" + (deep ? " on" : "")} onClick={() => setDeep((v) => !v)} title="Agentic research: plans sub-questions, researches each, then writes one cited report">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M8 11h6M11 8v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                {t("deepDive")}
                <span className="mg-deeptoggle-dot" />
              </button>
              <label className="mg-langpick" title="Answer in this language — ask in any language, about a document in any language">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" /><path d="M3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18" stroke="currentColor" strokeWidth="2" /></svg>
                <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Answer language">
                  {LANGS.map((l) => <option key={l.code} value={l.code}>{l.code === "auto" ? l.label : l.label}</option>)}
                </select>
              </label>
              {readyDocs.length >= 2 && (
                <button className="mg-cmpbtn" onClick={compareDocs} disabled={busy} title="Compare your documents side by side (type a focus first, or leave blank)">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="7" height="16" rx="1.5" stroke="currentColor" strokeWidth="2" /><rect x="14" y="4" width="7" height="16" rx="1.5" stroke="currentColor" strokeWidth="2" /></svg>
                  {t("compare")}
                </button>
              )}
              <span className="mg-modehint">{deep ? t("deepHintOn") : t("deepHintOff")}</span>
            </div>
            <div className="mg-inner">
              <textarea
                ref={inputRef}
                rows={1}
                placeholder={!hasReadyDoc ? t("askPlaceholderNoDoc") : deep ? t("askPlaceholderDeep") : t("askPlaceholder")}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              />
              {getSpeechRecognition() && (
                <button className={"mg-mic" + (listening ? " on" : "")} aria-label="Voice input" title="Speak your question" onClick={toggleMic}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="2" /><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                </button>
              )}
              <button className="mg-send" aria-label="Send" disabled={busy || !input.trim()} onClick={send}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </div>
            <div className="mg-foot">{t("foot")}</div>
            <div className="mg-sig">
              <span className="mg-sig-spark" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.2 5.8L20 10l-5.8 2.2L12 18l-2.2-5.8L4 10l5.8-2.2L12 2z" fill="currentColor" /></svg>
              </span>
              Crafted by <strong>Harsh</strong>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}