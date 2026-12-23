/**
 * Unit tests for the pure retrieval helpers (no server needed).
 *   cd guest-ai && npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cosine, mmrSelect, confidenceLevel } from "../lib.js";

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

test("confidence level maps match score to high/medium/low", () => {
  assert.equal(confidenceLevel(85), "high");
  assert.equal(confidenceLevel(70), "high");
  assert.equal(confidenceLevel(69), "medium");
  assert.equal(confidenceLevel(55), "medium");
  assert.equal(confidenceLevel(40), "low");
});