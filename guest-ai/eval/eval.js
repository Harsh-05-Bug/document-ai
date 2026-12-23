/**
 * Evaluation harness for the free-lane retrieval/answer pipeline.
 *
 * Uploads a labeled document to a running helper, asks each question, and
 * reports three metrics:
 *   - Retrieval hit-rate: did the expected passage get retrieved? (search quality)
 *   - Answer match-rate:  did the answer contain the expected fact? (end-to-end)
 *   - Average confidence: the mean source-match confidence.
 *
 * Run it with the helper running and your real key for meaningful numbers:
 *   cd guest-ai && npm start            # terminal 1 (LIVE mode)
 *   cd guest-ai && npm run eval         # terminal 2
 *
 * Point at a deployed helper with GUEST_API=https://... npm run eval
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API = process.env.GUEST_API || "http://localhost:8787";
const here = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(here, "dataset.json"), "utf8"));

async function upload(name, text) {
  const fd = new FormData();
  fd.append("file", new Blob([text], { type: "text/plain" }), name);
  const r = await fetch(API + "/guest/upload", { method: "POST", body: fd });
  if (!r.ok) throw new Error("upload failed: HTTP " + r.status);
  return r.json();
}
async function ask(sessionId, question) {
  const r = await fetch(API + "/guest/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionIds: [sessionId], question }),
  });
  return r.json();
}

(async () => {
  let health;
  try { health = await (await fetch(API + "/health")).json(); }
  catch { console.error(`\n  Cannot reach the helper at ${API}.\n  Start it first:  cd guest-ai && npm start\n`); process.exit(1); }
  console.log(`\nMarginal retrieval eval  ·  helper: ${API}  ·  mode: ${health.mock ? "MOCK (numbers not meaningful — run with your key)" : "LIVE"}\n`);

  const up = await upload(data.document.name, data.document.text);
  const rows = [];
  let hits = 0, answered = 0, confSum = 0;
  for (const q of data.questions) {
    const res = await ask(up.sessionId, q.question);
    const srcText = (res.sources || []).map((s) => (s.snippet || "").toLowerCase()).join(" ");
    const retrievalHit = srcText.includes(q.expectKeyword.toLowerCase());
    const answerMatch = !res.refused && (res.answer || "").toLowerCase().includes(q.expectAnswer.toLowerCase());
    const conf = res.confidence ? res.confidence.score : 0;
    if (retrievalHit) hits++;
    if (answerMatch) answered++;
    confSum += conf;
    rows.push({ q: q.question, retrievalHit, answerMatch, conf });
  }

  const n = data.questions.length;
  console.log("Question".padEnd(46) + "Retrieved  Answered  Conf");
  console.log("-".repeat(72));
  for (const r of rows) {
    console.log(
      r.q.slice(0, 44).padEnd(46) +
      (r.retrievalHit ? "   ✓   " : "   ✗   ").padEnd(11) +
      (r.answerMatch ? " ✓  " : " ✗  ").padEnd(10) +
      String(r.conf).padStart(3) + "%"
    );
  }
  console.log("-".repeat(72));
  console.log(`Retrieval hit-rate : ${hits}/${n}  (${Math.round((100 * hits) / n)}%)`);
  console.log(`Answer match-rate  : ${answered}/${n}  (${Math.round((100 * answered) / n)}%)`);
  console.log(`Avg confidence     : ${Math.round(confSum / n)}%\n`);
})();