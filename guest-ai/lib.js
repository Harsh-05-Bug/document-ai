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