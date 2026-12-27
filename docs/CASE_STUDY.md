# document-ai — Case Study

> A permission-aware, multilingual, **agentic** RAG platform that lets anyone
> chat with their documents and get answers they can actually trust — every
> claim cited to a page, fact-checked against its sources, and refused when the
> document doesn't say.

**Live demo:** _(add your Vercel link here once deployed)_ · **Code:** https://github.com/Harsh-05-Bug/document-ai

---

## The problem

"Chat with your PDF" is everywhere, and most of it has the same two flaws that
make it unusable for anything serious:

1. **It makes things up.** Large language models hallucinate. If a lease doesn't
   mention a pet deposit, a naive bot will still invent a plausible answer — and
   you have no way to know.
2. **It leaks.** In any multi-user system, the hard part isn't retrieval, it's
   making sure a document you aren't allowed to read never influences an answer.

document-ai is built around those two problems: **trust** and **access control**.

---

## What it does

- **Two ways in.** A no-login **free lane** where anyone can drop in a document
  and chat with it on the spot (held in memory, nothing stored), and a full
  **signed-in app** with accounts, workspaces, roles and saved documents.
- **Grounded answers with real citations.** Every answer is built only from
  retrieved passages and cites the file and page behind each claim, with the
  exact supporting sentence highlighted.
- **Verified answers.** After writing an answer, a second pass breaks it into
  individual claims and judges each one against the sources — supported,
  partially supported, or unsupported — and shows a grounding score.
- **An AI analyst brief.** The moment a document is uploaded, it's summarised
  into document type, key points, obligations & deadlines, and risks/watch-outs.
- **Agentic Deep Dive.** For a big, multi-part question, an agent plans it into
  sub-questions, researches each separately, then synthesises one structured,
  cited report.
- **Multilingual.** Ask in any language, about a document in any language, and
  pick the answer language — 20 in the picker (11 Indian), cross-lingual
  retrieval out of the box.

---

## The hard problems (and how they're solved)

**Retrieval-time access control.** Permissions are enforced *inside* the vector
search — allowed document IDs are applied in the SQL `WHERE` clause of the
similarity query — so a restricted document is never ranked, never enters the
prompt, and can't surface through the model's wording. This is covered by an
automated permissions test suite rather than a claim.

**Hybrid retrieval, not just embeddings.** Each question (and AI-generated
rewrites of it) is scored two ways — dense vector similarity for meaning and
BM25 for exact terms like names and numbers — then merged with Reciprocal Rank
Fusion and de-duplicated for diversity with Maximal Marginal Relevance. A
measurable **refusal floor** means that below a similarity threshold the model
is never called at all.

**Faithfulness verification.** Answer-level "confidence" isn't enough, so the
system decomposes each answer into atomic claims and verifies them against the
retrieved context — the 2026 research direction on RAG faithfulness, applied as
a visible trust layer.

**Agentic orchestration.** Deep Dive is a real plan → act → write loop: an LLM
planner, a reusable retrieval core run once per sub-question, and a synthesis
step that cites a merged, de-duplicated source set — then the report is verified
like any other answer.

**Measured, not vibes.** An evaluation harness scores retrieval hit-rate, answer
match-rate and average confidence on a labelled question set, and the free lane
ships with 20 automated tests run in CI.

---

## Architecture

A monorepo of four services around one database:

| Service | Stack | Responsibility |
|---|---|---|
| `client` | React 18 + Vite 5 | UI, landing page, free lane |
| `server` | Node + Express | auth, workspaces, permissions, analytics |
| `ai-service` | Python + FastAPI | extraction, chunking, embeddings, retrieval, RAG |
| `guest-ai` | Node + Express | the free lane's in-memory RAG helper |
| Database | Postgres 17 + pgvector | relational data and embeddings together |

The LLM layer is provider-agnostic (Google Gemini via its OpenAI-compatible
endpoint; switching is a config change). Deploy targets: Vercel (client), Render
(services), Neon (Postgres), Supabase (storage). System and pipeline diagrams
are in the README.

---

## Results

- **20 automated tests** (API + unit) passing in CI; a permissions suite proves
  the access boundary.
- Retrieval moved from a naive single-vector baseline to **hybrid search + RRF +
  MMR + query rewriting**, the kind of pipeline production RAG uses.
- End-to-end **verified** answers: citations, page highlights, a grounding
  score, and a language-independent refusal signal.

---

## Résumé bullets

Pick the 2–3 that fit the role:

- Built a permission-aware RAG platform where access control is enforced inside
  the pgvector similarity query, so restricted documents never enter the prompt —
  verified by an automated permissions test suite.
- Engineered a production-grade retrieval pipeline — hybrid dense + BM25 search,
  Reciprocal Rank Fusion, MMR diversity, and multi-query rewriting — with a
  measurable refusal floor and an evaluation harness tracking retrieval hit-rate
  and answer accuracy.
- Shipped a claim-level answer-verification layer that decomposes each answer and
  grades it against its sources, surfacing a grounding score and flagging
  unsupported statements (RAG faithfulness).
- Added an agentic "Deep Dive" mode (plan → research per sub-question →
  synthesise a cited report) and multilingual support across 20 languages with
  cross-lingual retrieval.
- Delivered across a 4-service monorepo (React/Vite, Node/Express, Python/FastAPI,
  Postgres + pgvector) with 20 automated tests and CI.

---

## 60-second demo script

Use this when you screen-share or record a Loom:

1. **(0:00) The hook.** "Most 'chat with your PDF' tools hallucinate and can't
   be trusted. I built one that proves every answer." Open the live link.
2. **(0:10) Instant value.** Click a sample document. Point at the **AI brief**
   that appears — "it read the lease and pulled out the key terms, obligations
   and risks before I asked anything."
3. **(0:25) Trust.** Ask "How much is the deposit and who pays for repairs?"
   When the answer comes back, click a **citation chip** (it jumps to the source)
   and open the **verification panel** — "it checked its own answer, claim by
   claim, against the document."
4. **(0:40) Agentic.** Turn on **Deep Dive**, ask a messy multi-part question,
   and show the **research plan** it generated. "It planned sub-questions,
   researched each, and wrote one cited report."
5. **(0:50) Reach.** Switch the language picker to **हिन्दी** and ask again —
   "same grounded answer, in the user's language."
6. **(0:58) Close.** "It's fully tested, the access control is enforced inside
   the vector search, and it's deployed and live."