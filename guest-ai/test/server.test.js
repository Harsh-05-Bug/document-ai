/**
 * API tests for the free-lane helper. Dependency-free: uses Node's built-in
 * test runner (`node --test`), spawning the real server in MOCK mode so no
 * Gemini key or network is needed.
 *
 *   cd guest-ai && npm test
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const serverPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "server.js");

/** Start a server instance (always MOCK) with extra env, wait until healthy. */
function start(env, port) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [serverPath], {
      env: { ...process.env, MOCK: "1", PORT: String(port), ...env },
      stdio: "ignore",
    });
    proc.on("error", reject);
    const base = `http://localhost:${port}`;
    const t0 = Date.now();
    (async function waitHealthy() {
      try {
        const r = await fetch(base + "/health");
        if (r.ok) return resolve({ proc, base });
      } catch { /* not up yet */ }
      if (Date.now() - t0 > 8000) return reject(new Error("server did not start"));
      setTimeout(waitHealthy, 150);
    })();
  });
}

async function uploadText(base, name, text) {
  const fd = new FormData();
  fd.append("file", new Blob([text], { type: "text/plain" }), name);
  const r = await fetch(base + "/guest/upload", { method: "POST", body: fd });
  return { status: r.status, body: await r.json() };
}
async function ask(base, payload) {
  const r = await fetch(base + "/guest/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { status: r.status, body: await r.json() };
}
async function deepdive(base, payload) {
  const r = await fetch(base + "/guest/deepdive", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { status: r.status, body: await r.json() };
}

let A;
before(async () => { A = await start({ SIMILARITY_THRESHOLD: "-1", RATE_MAX: "1000" }, 8801); });
after(() => { A && A.proc.kill(); });

test("health reports mock mode", async () => {
  const b = await (await fetch(A.base + "/health")).json();
  assert.equal(b.status, "ok");
  assert.equal(b.mock, true);
});

test("upload extracts and chunks a text file", async () => {
  const { status, body } = await uploadText(A.base, "notes.txt", "Hello world. ".repeat(80));
  assert.equal(status, 200);
  assert.ok(body.sessionId, "returns a sessionId");
  assert.ok(body.chunks >= 1, "produces at least one chunk");
});

test("upload returns a summary and suggested questions", async () => {
  const { body } = await uploadText(A.base, "s.txt", "The lease term is 12 months. Rent is 2400 per month.");
  assert.ok(Array.isArray(body.suggestions) && body.suggestions.length >= 1, "returns suggestions");
  assert.ok(typeof body.summary === "string" && body.summary.length > 0, "returns a summary");
  // the AI analyst brief
  assert.ok(body.brief, "returns an analyst brief");
  assert.ok(typeof body.brief.docType === "string", "brief has a document type");
  assert.ok(Array.isArray(body.brief.keyPoints) && body.brief.keyPoints.length >= 1, "brief has key points");
  assert.ok(Array.isArray(body.brief.actions) && Array.isArray(body.brief.risks), "brief has actions and risks arrays");
});

test("ask returns an answer that cites the source file", async () => {
  const up = await uploadText(A.base, "deposit.txt", "The security deposit is 2400 dollars, due on signing.");
  const { status, body } = await ask(A.base, { sessionIds: [up.body.sessionId], question: "how much deposit?" });
  assert.equal(status, 200);
  assert.ok(body.answer, "has an answer");
  assert.ok(Array.isArray(body.sources) && body.sources.length >= 1, "has sources");
  assert.equal(body.sources[0].filename, "deposit.txt");
  assert.ok(body.sources[0].page >= 1, "source has a page number");
  assert.ok(body.confidence && ["high", "medium", "low"].includes(body.confidence.level), "has a confidence level");
  // real retrieval telemetry is returned for the UI trace
  assert.ok(body.trace, "has a retrieval trace");
  assert.ok(body.trace.passages >= 1, "trace reports passages searched");
  assert.ok(body.trace.selected >= 1 && body.trace.selected <= body.trace.passages, "trace reports passages used");
  assert.equal(typeof body.trace.threshold, "number", "trace reports the relevance floor");
  // the trust layer fact-checks the answer against its sources
  assert.ok(body.verification, "has a verification result");
  assert.ok(body.verification.total >= 1, "verification breaks the answer into claims");
  assert.ok(Array.isArray(body.verification.claims), "verification lists per-claim verdicts");
  assert.ok(body.verification.score >= 0 && body.verification.score <= 100, "verification score is a percentage");
  assert.ok(["high", "medium", "low"].includes(body.verification.level), "verification has a level");
});

test("deep dive plans sub-questions and returns a cited, verified report", async () => {
  const up = await uploadText(A.base, "lease.txt",
    "The security deposit is 2400 dollars, returned within 21 days. " +
    "The tenant may not sublet without written consent. " +
    "Breaking the lease early costs two months rent.");
  const { status, body } = await deepdive(A.base, { sessionIds: [up.body.sessionId], question: "what are the deposit rules and what happens if I leave early?" });
  assert.equal(status, 200);
  assert.equal(body.mode, "deepdive");
  assert.ok(Array.isArray(body.plan) && body.plan.length >= 1, "returns a research plan");
  assert.ok(typeof body.plan[0].subquestion === "string", "each plan step has a sub-question");
  assert.ok(body.answer && body.answer.length > 0, "returns a synthesised report");
  assert.ok(Array.isArray(body.sources) && body.sources.length >= 1, "report cites sources");
  assert.ok(body.verification && typeof body.verification.score === "number", "report is verified");
});

test("compare returns a column per document with sources", async () => {
  const a = await uploadText(A.base, "planA.txt", "Plan A costs 19 dollars per month. Refunds within 30 days.");
  const b = await uploadText(A.base, "planB.txt", "Plan B costs 49 dollars per month. No refunds after purchase.");
  const r = await fetch(A.base + "/guest/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionIds: [a.body.sessionId, b.body.sessionId], question: "price and refunds" }),
  });
  const body = await r.json();
  assert.equal(r.status, 200);
  assert.equal(body.mode, "compare");
  assert.equal(body.docs.length, 2, "two documents compared");
  assert.equal(body.columns.length, 2, "one column per document");
  assert.ok(Array.isArray(body.sources) && body.sources.length >= 1, "comparison cites sources");
});

test("compare needs at least two documents", async () => {
  const a = await uploadText(A.base, "solo.txt", "Only one document here.");
  const r = await fetch(A.base + "/guest/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionIds: [a.body.sessionId] }),
  });
  assert.equal(r.status, 400, "rejects a single document");
});

test("ask accepts a language preference", async () => {
  const up = await uploadText(A.base, "multi.txt", "The warranty period is 24 months from purchase.");
  const { status, body } = await ask(A.base, { sessionIds: [up.body.sessionId], question: "how long is the warranty?", lang: "es" });
  assert.equal(status, 200, "a language preference is accepted");
  assert.ok(body.answer, "still returns an answer");
});

test("ask across multiple documents cites both files", async () => {
  const a = await uploadText(A.base, "one.txt", "Alpha is the first topic discussed here in detail.");
  const b = await uploadText(A.base, "two.txt", "Beta is the second topic discussed here in detail.");
  const { body } = await ask(A.base, { sessionIds: [a.body.sessionId, b.body.sessionId], question: "alpha and beta" });
  const files = new Set((body.sources || []).map((s) => s.filename));
  assert.ok(files.has("one.txt") && files.has("two.txt"), "sources come from both documents");
});

test("ask accepts conversation history for follow-ups", async () => {
  const up = await uploadText(A.base, "h.txt", "The project deadline is 5 January. The budget is 500 dollars.");
  const { status, body } = await ask(A.base, {
    sessionIds: [up.body.sessionId],
    question: "tell me more about that",
    history: [
      { role: "user", text: "when is the deadline?" },
      { role: "assistant", text: "The deadline is 5 January." },
    ],
  });
  assert.equal(status, 200);
  assert.ok(body.answer, "still answers a context-dependent follow-up");
});

test("ask with no valid session returns 404", async () => {
  const { status } = await ask(A.base, { sessionIds: ["does-not-exist"], question: "hi" });
  assert.equal(status, 404);
});

test("ask with an empty question is rejected", async () => {
  const up = await uploadText(A.base, "x.txt", "some content here");
  const { status } = await ask(A.base, { sessionIds: [up.body.sessionId], question: "   " });
  assert.equal(status, 400);
});

test("rate limit returns 429 once the cap is passed", async () => {
  const B = await start({ RATE_MAX: "2", SIMILARITY_THRESHOLD: "-1" }, 8802);
  try {
    const codes = [];
    for (let i = 0; i < 4; i++) {
      const r = await ask(B.base, { sessionIds: ["x"], question: "hi" });
      codes.push(r.status);
    }
    assert.ok(codes.includes(429), `expected a 429 in ${codes.join(",")}`);
  } finally { B.proc.kill(); }
});

test("refuses when nothing clears the relevance floor", async () => {
  const C = await start({ SIMILARITY_THRESHOLD: "2" }, 8803); // impossible floor
  try {
    const up = await uploadText(C.base, "x.txt", "some unrelated content");
    const { body } = await ask(C.base, { sessionIds: [up.body.sessionId], question: "anything at all" });
    assert.equal(body.refused, true);
  } finally { C.proc.kill(); }
});