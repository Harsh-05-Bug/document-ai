/**
 * Unit tests for the pure retrieval helpers (no server needed).
 *   cd guest-ai && npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cosine, mmrSelect, confidenceLevel, tokenize, bm25Scores, rrfFuse, chunkText } from "../lib.js";

test("chunkText keeps paragraphs as separate focused chunks", () => {
  const text = "First clause about the security deposit.\n\nSecond clause about pets and consent.\n\nThird clause about repairs.";
  const chunks = chunkText(text, { chunkWords: 300 });
  assert.equal(chunks.length, 3);
  assert.ok(chunks[0].toLowerCase().includes("deposit"));
  assert.ok(chunks[1].toLowerCase().includes("pets"));
});

test("cosine: identical vectors ≈ 1, orthogonal ≈ 0", () => {
  assert.ok(Math.abs(cosine([1, 0, 0], [1, 0, 0]) - 1) < 1e-9);
  assert.ok(Math.abs(cosine([1, 0, 0], [0, 1, 0]) - 0) < 1e-9);
});

test("MMR prefers a diverse passage over a near-duplicate", () => {
  const A = { id: "A", score: 0.90, embedding: [1, 0, 0] };
  const B = { id: "B", score: 0.88, embedding: [1, 0, 0] }; // near-duplicate of A
  const C = { id: "C", score: 0.80, embedding: [0, 1, 0] }; // diverse, slightly less relevant
  const picked = mmrSelect([A, B, C], 2, 0.7).map((x) => x.id);
  assert.deepEqual(picked, ["A", "C"]); // picks the diverse C, not the redundant B
});

test("MMR with lambda=1 is plain top-k by relevance", () => {
  const A = { id: "A", score: 0.90, embedding: [1, 0, 0] };
  const B = { id: "B", score: 0.88, embedding: [1, 0, 0] };
  const C = { id: "C", score: 0.80, embedding: [0, 1, 0] };
  const picked = mmrSelect([A, B, C], 2, 1).map((x) => x.id);
  assert.deepEqual(picked, ["A", "B"]); // the two highest scores, diversity ignored
});

test("MMR returns everything when k exceeds the candidate count", () => {
  const items = [{ score: 0.5, embedding: [1, 0] }, { score: 0.4, embedding: [0, 1] }];
  assert.equal(mmrSelect(items, 5, 0.7).length, 2);
});

test("BM25 scores the document with the query terms highest", () => {
  const docs = [
    tokenize("the security deposit is 2400 dollars due on signing"),
    tokenize("quiet hours are between ten pm and seven am"),
    tokenize("pets require written consent from the landlord"),
  ];
  const scores = bm25Scores("security deposit amount", docs);
  assert.equal(scores.indexOf(Math.max(...scores)), 0); // the deposit doc wins
});

test("RRF rewards items ranked high across both lists", () => {
  const fused = rrfFuse([[2, 0, 1], [0, 2, 1]]); // item 1 is last in both
  assert.ok(fused.get(0) > fused.get(1));
  assert.ok(fused.get(2) > fused.get(1));
});

test("confidence level maps match score to high/medium/low", () => {
  assert.equal(confidenceLevel(85), "high");
  assert.equal(confidenceLevel(70), "high");
  assert.equal(confidenceLevel(69), "medium");
  assert.equal(confidenceLevel(55), "medium");
  assert.equal(confidenceLevel(40), "low");
});