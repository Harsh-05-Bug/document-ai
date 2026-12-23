/**
 * Pure retrieval helpers — no side effects, easy to unit-test.
 */

export function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

/**
 * Maximal Marginal Relevance.
 *
 * Instead of taking the k passages most similar to the query (which are often
 * near-duplicates of each other), MMR builds the set one at a time, each step
 * picking the passage that maximises:
 *
 *     lambda * relevance(passage, query)
 *   - (1 - lambda) * max similarity(passage, already-picked)
 *
 * so every new passage is relevant to the question but adds something the
 * chosen ones don't already cover. lambda=1 is pure relevance (plain top-k);
 * lower lambda favours diversity.
 *
 * Each candidate must have { score: querySimilarity, embedding: number[] }.
 */
/**
 * Structure-aware chunking: keep each paragraph (section/clause) as its own
 * focused chunk so retrieval can land on exactly the relevant part. A very long
 * paragraph is split into overlapping word windows as a fallback.
 */
export function chunkText(text, { chunkWords = 300, overlapWords = 50 } = {}) {
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
  const chunks = [];
  for (const p of paras) {
    const words = p.split(/\s+/);
    if (words.length <= chunkWords) { chunks.push(p); continue; }
    const step = Math.max(1, chunkWords - overlapWords);
    for (let i = 0; i < words.length; i += step) {
      chunks.push(words.slice(i, i + chunkWords).join(" "));
      if (i + chunkWords >= words.length) break;
    }
  }
  if (chunks.length === 0 && text.trim()) chunks.push(text.trim());
  return chunks;
}

/** Split text into lowercase alphanumeric tokens. */
export function tokenize(s) {
  return (s.toLowerCase().match(/[a-z0-9]+/g) || []);
}

/**
 * BM25 sparse (keyword) relevance of a query against each document.
 * Catches exact terms — names, numbers, codes — that dense vectors miss.
 * `docsTokens` is an array of token arrays; returns a score per document.
 */
export function bm25Scores(query, docsTokens, { k1 = 1.5, b = 0.75 } = {}) {
  const N = docsTokens.length || 1;
  const lens = docsTokens.map((t) => t.length);
  const avg = lens.reduce((a, c) => a + c, 0) / N;
  const df = new Map();
  for (const toks of docsTokens) for (const t of new Set(toks)) df.set(t, (df.get(t) || 0) + 1);
  const qterms = [...new Set(tokenize(query))];
  const idf = new Map();
  for (const t of qterms) {
    const n = df.get(t) || 0;
    idf.set(t, Math.log(1 + (N - n + 0.5) / (n + 0.5)));
  }
  return docsTokens.map((toks, i) => {
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    let s = 0;
    for (const t of qterms) {
      const f = tf.get(t) || 0;
      if (!f) continue;
      const num = f * (k1 + 1);
      const den = f + k1 * (1 - b + b * (lens[i] / (avg || 1)));
      s += (idf.get(t) || 0) * (num / den);
    }
    return s;
  });
}

/**
 * Reciprocal Rank Fusion — the standard way to merge rankings from different
 * retrievers (here: dense vectors and BM25). Each list is item ids in best-
 * first order; an item near the top of several lists scores highest.
 * Returns a Map of id -> fused score.
 */
export function rrfFuse(lists, k = 60) {
  const score = new Map();
  for (const list of lists) {
    list.forEach((id, rank) => score.set(id, (score.get(id) || 0) + 1 / (k + rank + 1)));
  }
  return score;
}

/**
 * Map the best source's match score (0–100) to an answer confidence level.
 * Honest signal: it reflects how strongly the document actually covered the
 * question, not how sure the model "feels".
 */
export function confidenceLevel(scorePercent) {
  if (scorePercent >= 70) return "high";
  if (scorePercent >= 55) return "medium";
  return "low";
}

export function mmrSelect(candidates, k, lambda = 0.7) {
  const selected = [];
  const pool = candidates.slice();
  while (selected.length < k && pool.length) {
    let bestIdx = 0, bestVal = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const relevance = pool[i].score;
      let maxSim = 0;
      for (const s of selected) maxSim = Math.max(maxSim, cosine(pool[i].embedding, s.embedding));
      const val = lambda * relevance - (1 - lambda) * maxSim;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    }
    selected.push(pool[bestIdx]);
    pool.splice(bestIdx, 1);
  }
  return selected;
}