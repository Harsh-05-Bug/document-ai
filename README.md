# document-ai

A permission-aware document knowledge base for any group — a class, a team,
a few friends. Upload PDFs, Word files and spreadsheets; they're split into
passages, embedded, and stored in Postgres with pgvector. Ask a question and
get an answer drawn only from documents **you are allowed to read**, with the
file and page cited for every claim.

**Live demo:** [document-ai-red.vercel.app](https://document-ai-red.vercel.app)
— sign up, create a workspace, upload something and ask about it. Or skip the
sign-up entirely: the **free lane** lets anyone drop in a document and chat with
it on the spot, session-only.

![An answer with cited sources, page numbers and similarity scores](docs/screenshot.png)

The interesting problem isn't retrieval — it's making sure retrieval can't
leak. Access control is enforced inside the vector search itself, so a
document you can't read is never ranked, never enters the prompt, and can't
surface through the model's wording. That rule is covered by an automated
test suite rather than a claim.

---

## Highlights

- **Try it with no sign-up.** A free lane lets anyone drop in one document and
  chat with it immediately — read in memory, nothing stored. Creating an account
  carries that document into a saved workspace.
- **Workspace isolation, verified by tests.** Every document, folder and
  conversation belongs to exactly one workspace. Owning one grants nothing
  in another, and the boundary is applied inside the similarity search rather
  than filtered afterwards.
- **Grounded answers with structural citations.** Sources come from the
  chunks actually retrieved, not parsed from model output, so a citation
  can't point at something the model never saw.
- **Streamed responses.** Answers appear word by word over SSE, with sources
  attached at the end once the full answer is known.
- **Follow-up questions that work.** "Tell me more about this" is rewritten
  into a standalone question before searching, so conversations flow
  naturally without weakening the permission boundary.
- **Invite links with roles.** Share a link; people join as admin, member or
  viewer. Links expire and can be revoked.
- **Measurable refusal.** Below a similarity floor the LLM is never called;
  the app says so, and the dashboard counts how often it happens.
- **Provider-agnostic LLM layer.** Runs on Google Gemini through its
  OpenAI-compatible endpoint; switching providers is a configuration change,
  not a code change.

---

## Architecture

```mermaid
flowchart TD
    U([Visitor]) --> C

    subgraph C["Browser — React + Vite"]
        LAND[Landing page]
        TRY[Free lane chat]
        APPUI[Signed-in app]
    end

    TRY -->|"upload + ask"| G
    APPUI -->|"REST + SSE"| S

    subgraph Free["No-login free lane"]
        G["guest-ai · Node + Express<br/>in-memory · nothing stored"]
    end

    subgraph Core["Signed-in backend"]
        S["server · Node + Express<br/>auth · workspaces · permissions"]
        A["ai-service · Python + FastAPI<br/>extract · embed · retrieve · RAG"]
        DB[("Postgres 17 + pgvector")]
        S --> A
        S --> DB
        A --> DB
    end

    G -.->|embeddings + generation| LLM["Google Gemini<br/>OpenAI-compatible API"]
    A -.->|embeddings + generation| LLM

    classDef store fill:#efe9ff,stroke:#6A2BF5,color:#1B1033;
    class DB,LLM store;
```

Both lanes share the same retrieval pipeline — the signed-in backend adds
workspace permissions enforced *inside* the vector search:

```mermaid
flowchart LR
    Q[Question] --> RW[Query rewrite<br/>multi-query]
    RW --> H{Hybrid search}
    H --> V[Dense vectors]
    H --> B[BM25 keywords]
    V --> F[RRF fusion]
    B --> F
    F --> M[MMR diversity]
    M --> GA[Grounded answer<br/>+ page citations]
    GA --> VF[Verify each claim<br/>against sources]
    VF --> O[Answer + trust score]
    M -. below relevance floor .-> R[Refuse — LLM never called]
```

| Service | Stack | Responsibility |
|---|---|---|
| `client/` | React + Vite | UI, incl. the landing page and the free no-login lane |
| `guest-ai/` | Node + Express | the free lane's helper: reads one uploaded file in memory, embeds and answers it with citations; no database, nothing persisted |
| `server/` | Node + Express | auth, workspaces, documents, permissions, analytics — the only service the signed-in browser talks to |
| `ai-service/` | Python + FastAPI | extraction, chunking, embeddings, retrieval, RAG, summarisation |
| Postgres 17 | + pgvector | relational data and embeddings in one database |

Deployed as: Postgres on **Neon**, file storage on **Supabase Storage**
(S3-compatible), the backend services (`server`, `ai-service`, `guest-ai`) on
**Render**, client on **Vercel**.

### How a question gets answered

```
Browser ──► Node ──────────────────────────────► Python ──► Postgres
            1. verify JWT                        5. rewrite follow-up into
            2. resolve workspace membership         a standalone question
            3. compute allowed_document_ids      6. embed it
               within that workspace             7. vector search,
            4. forward question, history            filtered to allowed ids
               and allowed ids                   8. build prompt from top-k
                                                 9. stream the answer back
           11. persist both turns + audit  ◄──── 10. sources, once complete
```

**Steps 2 and 3 are the part that matters.** Filtering after retrieval would
already have placed restricted text in front of the model. See
`server/src/services/permission.service.js` and
`ai-service/app/core/retriever.py`.

The AI service derives no permissions of its own. It sits behind a shared
`X-Internal-Key` header and should never be exposed publicly.

---

## The free lane: an advanced RAG pipeline

The no-login free lane (`guest-ai/`) is a self-contained RAG service built to go
past the naive "chunk → embed → cosine top-k" pipeline that most "chat with your
PDF" demos stop at. Everything runs in memory for a session — nothing is stored.

**Retrieval (`guest-ai/lib.js`, unit-tested):**

1. **Structure-aware chunking** — documents are split on paragraph boundaries so
   each chunk is one focused section, rather than a fixed word window that
   straddles topics.
2. **Query rewriting (multi-query)** — each question is rephrased a couple of
   ways, so the answer is found even when the document uses different wording.
3. **Hybrid search** — every question (and its rewrites) is scored two ways:
   dense vector similarity (semantic meaning, via Gemini embeddings) *and* BM25
   sparse scoring (exact terms — names, numbers, clause references).
4. **Reciprocal Rank Fusion** merges every ranking, so a passage that ranks well
   under any query or method surfaces.
5. **Maximal Marginal Relevance** then selects the final passages for diversity,
   so the model sees complementary context instead of near-duplicate chunks.

**Generation & trust:**

- A **measurable refusal floor** — if no passage clears a similarity threshold,
  the model is never called and the UI says so, instead of hallucinating.
- Answers are built strictly from retrieved passages and **cite the page** each
  claim came from, with the exact supporting sentence highlighted in each source.
- **Verified answers (claim-level faithfulness check)** — after an answer is
  written, a second pass breaks it into individual claims and judges each one
  against the retrieved sources (supported / partial / unsupported). The UI shows
  a grounding score and flags any statement the sources don't back. This is the
  2026 research direction on RAG faithfulness, applied as a visible trust layer.
- A **confidence level** (high / medium / low) is derived from the best source's
  match strength and shown with every answer.
- A **live retrieval trace** surfaces the real pipeline numbers for each answer
  (passages searched, query variations, fused candidates, passages used).
- **Conversational memory** — recent turns are passed back so follow-ups
  ("tell me more about that") resolve, while every fact still comes from the
  document.
- **Deep dive (agentic research).** For a big, multi-part question, an agent
  *plans* it into focused sub-questions, *retrieves separately* for each, then
  *synthesises* one structured, cited report — and the answer is verified like
  any other. Plan → act → write, with the plan and per-step source counts shown
  in the UI. This is agentic RAG, not a single lookup.
- **Compare documents.** With two or more documents loaded, one click researches
  the same question against each separately and lays the answers out side by
  side — a column per document with its own citations, plus a summary of the key
  differences. Great for contract versions, competing offers, or policy sets.
- **Multilingual.** Ask in any language, about a document in any language, and
  pick the answer's language from the composer — 20 languages in the picker,
  including 11 Indian languages (Hindi, Bengali, Tamil, Telugu, Marathi,
  Gujarati, Kannada, Malayalam, Punjabi, Urdu, Odia), plus auto-detect across
  the 100+ the model supports. Retrieval is cross-lingual out of the box (the
  Gemini embeddings are multilingual); the model answers, briefs and summarises
  in the chosen language, and the refusal signal is a language-independent
  sentinel so "I don't know" is detected whatever the language. The **interface
  itself** is internationalised too — a small i18n layer with an interface-language
  switcher (English, हिन्दी, Español, Français, Deutsch, with graceful English
  fallback), separate from the answer-language control.

**On upload — the AI analyst brief.** One model call reads the document and
returns a structured brief shown before you ask anything: the **document type**,
a plain-language **summary**, the **key points**, any **obligations and
deadlines**, and **risks or watch-outs** (unusual terms, fees, penalties) — plus
four document-specific **suggested questions**. So a 40-page lease or contract
becomes an at-a-glance report instead of a blank box.

**Guardrails:** per-IP rate limiting, a strict grounding prompt, the refusal
floor, and session-only memory (nothing persisted).

## Evaluation

RAG quality is only as good as what you can measure, so the free lane ships with
a small eval harness (`guest-ai/eval/`). It uploads a labeled document and, for
each question in `dataset.json`, reports:

- **Retrieval hit-rate** — did the expected passage get retrieved?
- **Answer match-rate** — did the answer contain the expected fact?
- **Average confidence** across the set.

```bash
cd guest-ai
npm start                 # terminal 1 (LIVE, with your key)
npm run eval              # terminal 2
# point at a deployed helper:  GUEST_API=https://... npm run eval
```

The retrieval metric is informative even without a key: BM25 keyword matching is
deterministic, so `npm run eval` against a mock helper still exercises half of
the hybrid pipeline.

The retrieval and pure-logic code (chunking, BM25, RRF, MMR, confidence) is
covered by unit tests; the service endpoints by API tests. Run all with
`cd guest-ai && npm test`.

---

## Permissions

Two boundaries, always in this order.

**Workspace membership** decides whether anything else is considered. A
non-member gets a 404 rather than a 403: someone outside a workspace
shouldn't learn that it exists.

**Role within that workspace** decides what they may do:

| Role | Can |
|---|---|
| `owner` | everything, plus manage members, transfer ownership, delete the workspace |
| `admin` | manage documents, share, invite people |
| `member` | upload, ask, manage their own documents |
| `viewer` | read and ask only |

A workspace is a shared room: every member reads every document in it, so a
teacher uploads notes once rather than sharing them with thirty students.
Per-document shares are additive — they grant `edit`, `download` or `admin`
beyond the default `view`. Anything that must not be seen belongs in a
different workspace.

### Tested, not asserted

```bash
cd server && npm test        # 16 passing
```

**`tests/isolation.test.js`** — the boundary between workspaces, which is the
catastrophic failure mode:

| Scenario | Expected |
|---|---|
| New signup | gets their own workspace, owned by them |
| Another workspace's documents — list | hidden |
| Another workspace's documents — question endpoint | never enter the search scope |
| Another workspace's document — direct `GET /documents/:id` | 403, not merely unlisted |
| Creating a session in a workspace you aren't in | refused |
| Being an owner elsewhere | grants nothing here |
| After accepting an invite | the documents become reachable |

**`tests/permissions.test.js`** — roles inside one workspace, the everyday
failure mode: viewers can't upload, members can't delete someone else's work,
owners administer everything, and sharing outside the workspace is refused.

The tests assert on the document ID list handed to retrieval, because that
list *is* the boundary. The AI client is substituted through `setAiClient()`
rather than mocked — Node's `mock.method` cannot redefine ES module exports,
and a test that calls a live model would be slow, flaky and quota-bound. No
test dependencies are installed; the suite runs on Node's built-in runner.

---

## Running it locally

**Requirements:** Node 20+, Python **3.12**, PostgreSQL 17 with pgvector,
and a Gemini API key (free tier works — [aistudio.google.com](https://aistudio.google.com)).

> Python 3.12 specifically. Several pinned dependencies (`psycopg-binary`,
> `pydantic`, `tiktoken`) have no prebuilt wheels for 3.13+ at these versions
> and fail to install.

### 1. Database

**With Docker** (includes pgvector, runs migrations on first boot):

```bash
docker compose -f infra/docker-compose.yml up -d postgres
```

**Without Docker, on Windows:** the EDB PostgreSQL installer does *not*
include pgvector. Install PostgreSQL 17, then add a prebuilt pgvector build
matching your major version (e.g. from
[andreiramani/pgvector_pgsql_windows](https://github.com/andreiramani/pgvector_pgsql_windows)),
or compile it from source with the Visual Studio C++ build tools. Then:

```bash
psql -U postgres -c "CREATE DATABASE document_ai;"
psql -U postgres -d document_ai -c "CREATE EXTENSION vector;"
psql -U postgres -d document_ai -f infra/migrations/001_init.sql
psql -U postgres -d document_ai -f infra/migrations/002_workspaces.sql
psql -U postgres -d document_ai -f infra/migrations/003_migrate_to_workspaces.sql
```

Migration 003 moves any existing single-tenant data into one workspace and
drops the old global `role` and `department` columns. On an empty database it
prints harmless notices about there being nothing to migrate.

Verify with `\dt` — 13 tables, including `workspaces` and `document_chunks`.

### 2. Configuration

```bash
cp server/.env.example server/.env
cp ai-service/.env.example ai-service/.env
cp client/.env.example client/.env
```

`INTERNAL_API_KEY` must be identical in `server/.env` and `ai-service/.env`.
Set `JWT_SECRET`, `DATABASE_URL`, and your Gemini key — see
[Configuration](#configuration).

### 3. Services (one terminal each)

```bash
# AI service — :8000
cd ai-service
python -m venv venv
venv\Scripts\activate          # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# API — :4000
cd server
npm install
npm run seed
npm run dev

# Client — :5173
cd client
npm install
npm run dev
```

`npm run seed` creates a **Physics 101** workspace with one account per role,
all with password `password123`:

| Account | Role |
|---|---|
| `teacher@demo.test` | owner |
| `assistant@demo.test` | admin |
| `student@demo.test` | member |
| `guest@demo.test` | viewer |

Each also owns a personal workspace, which is a quick way to see isolation:
switch to it and the documents disappear.

### 4. Check it works

```bash
curl localhost:4000/health   # {"status":"ok","database":"ok","ai_service":"ok"}
cd server && npm test        # 16 passing
```

The health check reports each dependency separately, so a failed question can
be traced to the database or the AI service without reading three terminals.

---

## Configuration

`ai-service/.env`

| Variable | Value used | Notes |
|---|---|---|
| `OPENAI_API_KEY` | Gemini key | name is historical; holds any OpenAI-compatible provider's key |
| `OPENAI_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai/` | omit to use OpenAI directly |
| `EMBEDDING_MODEL` | `gemini-embedding-001` | |
| `EMBEDDING_DIM` | `1536` | must match `VECTOR(n)` in the migration |
| `LLM_MODEL` | `gemini-3.1-flash-lite` | used for answers and for rewriting follow-ups |
| `TOP_K` | `5` | passages retrieved per question |
| `SIMILARITY_THRESHOLD` | `0.35` | cosine floor; below it, the LLM isn't called |
| `CHUNK_TOKENS` / `CHUNK_OVERLAP` | `600` / `80` | |

Storage, in both services:

| Variable | Value | Notes |
|---|---|---|
| `STORAGE_DRIVER` | `local` or `s3` | |
| `S3_ENDPOINT` | provider URL | set for anything that isn't AWS — Supabase, R2, MinIO |
| `AWS_S3_BUCKET` / `AWS_REGION` | | |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | | |

`server/.env` also takes `TRUST_PROXY=true` when deployed behind a proxy, and
`CLIENT_ORIGIN` as a comma-separated list of allowed origins.

---

## Engineering notes

**Workspace membership is checked before role, always.** `getPermissionLevel`
reads the workspace from the *document row*, not from anything the client
sends, so naming a workspace you happen to belong to can't reach a document
in another. `getAccessibleDocumentIds` returns an empty list for a
non-member, so a caller that forgets to check membership still leaks nothing.
Sharing is refused outside the workspace, because a document permission
granted to a non-member would be a path straight around the boundary.

**The token carries no role.** Roles are per-workspace and can be changed or
revoked at any moment; a role baked into a week-long JWT would outlive the
membership it describes. Membership is read from the database on every
request instead.

**Streaming without losing the error path.** An HTTP status code is committed
with the first byte of a response, so a stream that has already started can't
become a 500. Retrieval and rewriting therefore run *before* the response
begins — a database failure or permission error still returns a normal JSON
error with the right status. Only generation is streamed, and failures after
that point arrive as an `error` event inside the stream.

**Sources are sent last, not first.** When the model declines to answer, the
citations are dropped — but that can only be known once the full answer is
in. Sending sources up front would attach citations to a refusal.

**Follow-up questions are rewritten, not appended.** Vector search can't
match "tell me more about this" — those words mean nothing without the
conversation. The last six turns are used for one purpose only: rewriting the
latest message into a standalone question, which is then embedded, searched
and answered. The permission filter is untouched, the history comes from the
user's own verified session, and a failed rewrite falls back to the original
question rather than failing the request.

**Theming is a data problem, not a CSS problem.** Every colour already
resolved through a CSS variable, so adding two themes meant adding two
`[data-theme]` blocks rather than editing rules. Three hardcoded values — a
button hover, button text, and the search highlight — had to be lifted into
variables first; they were the only places the abstraction leaked.

**Retry is atomic.** `markProcessing` moves a document from `failed` back to
`processing` with the status check inside the `UPDATE` itself, so two
simultaneous retries can't both start ingestion.

**Keeping 1536 dimensions under pgvector's index limit.** `gemini-embedding-001`
returns 3072-dimensional vectors by default, but pgvector's HNSW index supports
at most 2000. The service requests reduced-dimension output
(`dimensions=1536`), which the model supports natively, so the schema and
index stay as they are.

**One storage interface, any S3-compatible provider.** Setting `S3_ENDPOINT`
and path-style addressing points the same code at Supabase Storage,
Cloudflare R2 or MinIO. Both services share the key format, so Node writes
and Python reads without either knowing where the bytes live.

**HNSW, not IVFFlat.** IVFFlat needs training data to build a good index and
would be created on an empty table. HNSW works from the first row.

**Buffering at every stream boundary.** Network chunks don't align with event
boundaries, so both the Node client and the browser buffer incoming text and
parse only complete events. Skipping this works on localhost and fails on a
slow connection.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `relation "document_chunks" does not exist` | pgvector missing; migration skipped the one table using `VECTOR` | install pgvector, `CREATE EXTENSION vector;`, re-run the migration |
| `Client.__init__() got an unexpected keyword argument 'proxies'` | `openai==1.35.0` with httpx ≥ 0.28 | `pip install "httpx<0.28"` (already pinned) |
| `No matching distribution found for psycopg-binary` | Python 3.13+ | use Python 3.12 |
| `models/... is not found for API version` | retired model name | list available models with `client.models.list()` |
| `TypeError: Cannot redefine property` in tests | ES module exports can't be mocked | inject the dependency instead (`setAiClient`) |
| `NoSuchBucket` on upload | bucket name doesn't match `AWS_S3_BUCKET` | check the exact name in the provider's dashboard |
| CORS error naming two near-identical origins | trailing slash on `CLIENT_ORIGIN` | origins are compared as exact strings |
| Deployed frontend calls `localhost` | Vite bakes env vars at build time | set the variable, then **redeploy** |

---

## Known limitations

- **The demo sleeps.** The API and AI service run on Render's free tier and
  spin down after 15 minutes idle, so the first request after a quiet period
  takes up to a minute. The frontend itself is always up.
- **No password reset.** Needs an email service.
- **No private documents within a workspace.** Everyone in a workspace reads
  everything in it; privacy means a separate workspace.
- **Rate limits are per instance, in memory.** Running more than one process
  would need Redis.
- **Background tasks aren't durable.** A restart mid-ingestion leaves the
  document in `processing`, though it can be retried from the UI.
- **Free-tier data terms.** On Gemini's free tier, inputs may be used to
  improve Google's models — fine for test documents, not for real private data.
- **Tests cover permissions only.** Ingestion, chunking and retrieval quality
  are untested.

## Worth building next

Password reset · nested folders · bulk document actions · a durable job queue
(BullMQ / Celery) · tests for ingestion and chunking · automatic tagging at
ingest time · per-workspace usage limits.
The two Render services are described in [`render.yaml`](render.yaml).
Secrets and per-environment URLs are left blank there and set in the dashboard.