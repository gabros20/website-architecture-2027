# 6. Documents, retrieval, media, speech, storage

Checked 24 Dec 2026. Labels: **V** = verified (read the source/doc/registry), **C** = claimed (vendor or post), **view** = mine.
## Recommendations

| Question | Default | Runner-up | Optional |
| --- | --- | --- | --- |
| Vector search | pgvector 1.0.0, `halfvec(1024)`, HNSW, iterative scan (on by default) | exact scan with a btree on `owner_id` (no ANN index) | VectorChord |
| Keyword search | built-in `tsvector` with `hungarian`/`english` config + `unaccent` | `pg_textsearch` (BM25, PostgreSQL licence) | ParadeDB `pg_search` (AGPL) |
| Fusion / rerank | RRF in one SQL statement; no rerank until an eval asks | Voyage `rerank-3-lite` | local `bge-reranker-v2-m3` |
| Retrieval style | the agent gets tools: `search`, `read_document(range)`, `grep`; whole documents in context when small | single-shot RAG (level 1) | contextual chunk prefixes |
| Embeddings | hosted `voyage-4-lite` (1024 d) | `text-embedding-3-small`; `gemini-embedding-2` (multimodal) | local `bge-m3` (MIT, 1024 d) |
| PDF text | `unpdf` in our process (in a worker with limits) | `pdfjs-dist` | `@llamaindex/liteparse` |
| Scans / layout | vision-capable API: Mistral OCR 4.1 | the chat model reads the pages | Docling service (MIT) for self-host |
| Office | `mammoth` (docx), `read-excel-file` (xlsx), `officeparser` | MarkItDown in a Python sidecar | |
| Links to text | own guarded fetch + Defuddle | Readability + Turndown | Firecrawl / Jina Reader as API |
| Web search for agents | provider behind one `searchWeb()`; Brave ($5/1k) | Parallel ($1/1k), Ceramic ($0.25/1k) | SearXNG self-host |
| STT batch | ElevenLabs Scribe ($0.20/h) | `gpt-transcribe` ($0.0045/min) / Soniox ($0.10/h) | Parakeet or Canary locally |
| TTS | ElevenLabs (Flash/v4 Turbo $0.04/1k chars) | OpenAI / Azure | Piper `hu_HU` locally |
| Storage | S3 API behind `storage.ts`; Cloudflare R2 hosted | self-host: **Garage** (AGPL, quiet) or SeaweedFS (Apache) | local disk driver for dev |
| Jobs | a `jobs` table with `FOR UPDATE SKIP LOCKED` (shared with the durable-runs design) | pg-boss 12 | graphile-worker |

Not the default: MinIO (repository says it is no longer maintained, V), Marker (model weights under a modified OpenRAIL-M, V), MuPDF (AGPL, V), `xlsx` from npm (stuck at 0.18.5 since 2022, V).

## 1. Search inside Postgres

**pgvector.** 1.0.0, released 8 Dec 2026; iterative index scans are now on by default for HNSW (V, [CHANGELOG](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md)). This matters for per-user filters: HNSW filters after the index walk, and iterative scans keep walking until `LIMIT` is filled (up to `hnsw.max_scan_tuples`). Index limits: 2,000 dims for `vector`, 4,000 for `halfvec` (V, README).
- Docker: `pgvector/pgvector:pg17` / `1.0.0-pg17` (V, Docker Hub tags).
- PGlite: **0.6 no longer bundles it in core; install `@electric-sql/pglite-pgvector` 0.2.0** (peer `pglite` 0.6.4, Apache-2.0, published 22 Dec 2026) (V, npm). PGlite also ships `pglite-pg_textsearch` as a package in its repo (V, `packages/pglite-extensions`), so BM25 is testable in PGlite. The pgvector source pinned in PGlite's repo (main) is 1.0.0 (V); I did not confirm that the published 0.2.0 package was built from that commit.
- Hosts: Neon 0.8.7 (V, [list](https://neon.com/docs/extensions/pg-extensions)); RDS 0.8.2 to 0.8.6 depending on minor (V, [list](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html)); Supabase yes (V, version not read). **So on managed hosts do not rely on the 1.0 default: set `SET LOCAL hnsw.iterative_scan = relaxed_order` explicitly.**

**Keyword / BM25.**

| Option | Version | Licence | Managed hosts | Note |
| --- | --- | --- | --- | --- |
| `tsvector` + GIN | built in | PostgreSQL | all | `ts_rank` is not BM25 and scores every match; has a Hungarian stemmer |
| [pg_textsearch](https://github.com/timescale/pg_textsearch) | 1.6.1, 5 Dec 2026 | PostgreSQL | Cloud SQL (V, [doc](https://docs.cloud.google.com/sql/docs/postgres/pg-textsearch)), Azure HorizonDB, Aurora 19 preview (V, search result titles); **not** in the RDS PG list; not on Neon; Supabase not found | needs `shared_preload_libraries`, PG17+, uses Postgres text configs (so Hungarian works) |
| [ParadeDB pg_search](https://github.com/paradedb/paradedb) | 0.28.4 | AGPL-3.0, Enterprise paid | Neon: **"unavailable"** (V) | own image |
| [VectorChord](https://github.com/supervc-stack/VectorChord) / -bm25 | 1.1.1 / 0.3.0 | AGPL-3.0 or ELv2 | own image | quiet since Aug 2026 |
| Neon `lakebase_text` / `lakebase_vector` | 1.0.0-dev | Neon only | Neon | lock-in |

**view:** ship `tsvector` because it runs everywhere including PGlite and every host. Keep the keyword leg one SQL function so BM25 can replace it. Index `unaccent`ed text too: users often type Hungarian without accents.

**Hybrid.** Two CTEs (top 40 vector, top 40 keyword), `sum(1.0/(60+rank))`, top 8. No score calibration needed.

**Rerank prices.** Voyage `rerank-3` $0.05 and `rerank-3-lite` $0.02 per 1M tokens, 200M free (V, [pricing](https://docs.voyageai.com/docs/pricing)). Cost per query with 40 chunks of 500 tokens: about $0.0004 (lite). Local: `bge-reranker-v2-m3` (Apache-2.0), `Qwen3-Reranker-0.6B` (Apache-2.0); Jina reranker v3 is CC-BY-NC (V, HF cards). Served by [text-embeddings-inference](https://github.com/huggingface/text-embeddings-inference) 1.10.1; wants a GPU for interactive latency (view).

**How far is this enough (view, rules of thumb, not measured).** 1024-d `halfvec` is about 2 KB per vector, plus HNSW about the same again. Up to ~100k chunks per filter, exact scan is fine. HNSW is comfortable to a few million chunks on one 8 to 16 GB server (1M chunks ≈ 4 to 5 GB of vectors and index, should be in RAM). Beyond ~10M, or very selective filters over a huge shared index, partition by tenant or leave the single server.

## 2. Classic RAG, agentic search, long context

Evidence:
- [Is Grep All You Need?](https://arxiv.org/abs/2605.15184) (May 2026): in agent loops grep often beat vector search, but the result depended heavily on harness and model; vector led in several configurations (V, read search excerpt of results). One conversational-memory corpus, 116 questions.
- [Keyword search is all you need](https://arxiv.org/abs/2602.23368) (Amazon, AAAI 2026): agent with `rga`/`pdfgrep` reached about 90% of vector RAG's scores without an index (C, abstract and secondary summary).
- [LlamaIndex benchmark](https://www.llamaindex.ai/blog/did-filesystem-tools-kill-vector-search) (vendor): file-tool agent beat RAG on correctness 8.4 vs 6.4 on a few papers but was 3.8 s slower; at 100 to 1,000 documents RAG was faster and slightly more correct (V, read).
- [Anthropic](https://www.anthropic.com/engineering/contextual-retrieval): under ~200k tokens just put everything in the prompt, with caching; contextual embeddings + BM25 cut retrieval failures 49%, with rerank 67% (V, 2024, vendor).
- [Upgrade the Retriever First](https://arxiv.org/abs/2603.23533) (2026): with a strong embedder and reranker, LLM-written contextual chunks were equivalent to a free heading-path prefix; chunk at headings (V, abstract).
- [Chunking analysis](https://arxiv.org/abs/2601.14123) (2026): overlap gave no measurable benefit; sentence chunking matched semantic chunking; quality fell beyond ~2.5k tokens of context (V, abstract; SPLADE + a small generator).

**view.** "Classic RAG" as a single forced retrieval step is no longer the right default for level 2 and up. The default is retrieval **as a tool** over a hybrid index: the model searches, reads around a hit, searches again. The index stays, because per-user filtering, latency and token cost need it. Chunking: split at headings/paragraphs, ~400 to 600 tokens, no overlap, prefix "file title > heading path" to both the embedded and the keyword text. Store page and offsets for citations. Skip late chunking (needs token-level embeddings from a local long-context model). LLM contextual prefixes: optional job step.

## 3. Embedding models

| Model | $/1M tokens | Dims | Context | Licence / where |
| --- | --- | --- | --- | --- |
| voyage-4-lite / 4 / 4-large | 0.02 / 0.06 / 0.12, first 200M free (V) | 256 to 2048, default 1024 | 32k | API; one shared vector space across the series (C) |
| text-embedding-3-small / large | 0.02 / 0.13 (V) | 1536 / 3072 (shortenable) | 8k | API |
| gemini-embedding-2 | 0.20 text (V via OpenRouter list) | multimodal | 8k | API |
| Cohere embed 5 fast / pro | 0.08 / 0.12 (V, OpenRouter) | 256 to 2048 | 128k | API |
| qwen3-embedding-8b | 0.01 (V, OpenRouter) | up to 4096 | 32k | Apache-2.0, local or API |
| bge-m3 | 0.01 (V, OpenRouter) | 1024 | 8k | MIT, local, dense+sparse |
| Qwen3-Embedding-0.6B | local | 1024 | 32k | Apache-2.0 |
| harrier-oss-v1-270m/0.6b/27b | local | | | MIT; tops several size classes of MTEB multilingual v2.2 (C, [leaderboard](https://huggingface.co/spaces/mteb/leaderboard)) |
| pplx-embed-v2-context 0.6b / 9b | 0.02 / 0.12 | | 32k | released Dec 2026 |

Avoid `jina-embeddings-v3`/`reranker-v3` self-hosted (CC-BY-NC, V).

**Hungarian:** I found no trustworthy current Hungarian retrieval ranking. [margitantal68/hungarian-embeddings](https://github.com/margitantal68/hungarian-embeddings) compares older models on QA sets. So: ship a 30-question Hungarian + English retrieval eval as a check in the template, and store `model` and `dims` with every embedding so the model can be changed by re-embedding. OpenRouter and most providers speak the OpenAI `/embeddings` shape, so one function covers them.

## 4. Documents, OCR, Office, images

**In our own JS process** (V, npm, 24 Dec): `unpdf` 3.1.0 MIT, 0 deps, 2.5 MB; `pdfjs-dist` 6.5.438 Apache-2.0, 37 MB; `mupdf` 1.28.6 **AGPL-3.0**; `mammoth` 1.13.1 BSD-2; `officeparser` 8.9.1 MIT, 38 MB; `read-excel-file` 9.3.32 MIT; `exceljs` 4.4.0 last stable Dec 2024; `@llamaindex/liteparse` 2.26.0 Apache-2.0, 37 MB, native, layout-aware local parsing; `markitdown-ts` 0.0.10, immature.
pdf.js had "arbitrary JavaScript execution upon opening a malicious PDF" (high) in May 2024 and again July 2026 (V, [advisories](https://github.com/mozilla/pdf.js/security/advisories)): pin current, set `isEvalSupported: false`, never parse in the web request process.

**Python service:** [Docling](https://github.com/docling-project/docling) 2.159 MIT (V, very active; 1.4k open issues); [MarkItDown](https://github.com/microsoft/markitdown) 0.1.10 MIT; [Marker](https://github.com/datalab-to/marker) 2.2.1 code Apache-2.0 but weights OpenRAIL-M with use restrictions (V); [MinerU](https://github.com/opendatalab/MinerU) own licence; [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) 3.8 Apache-2.0; [dots.ocr](https://github.com/studio-dots-ai/dots.ocr) MIT, needs GPU; olmOCR quiet since Mar 2026.

**Cost per 1,000 pages** (C unless noted):

| Route | $/1,000 pages |
| --- | --- |
| text layer with unpdf | 0 |
| Mistral OCR 4.1 / batch; OCR 3 | 4 / 2; 2 (V, [mistral.ai/pricing/api](https://mistral.ai/pricing/api)) |
| Azure Read, Google OCR, Textract text | 1.50; layout 10 |
| LlamaParse | 1.50 to 37.50 |
| Reducto r-1 mini / r-1 | 1 / 10 |
| frontier vision model | about 70 |

Pipeline (view): try the text layer; if a page has almost no text or looks garbled, send only that page to OCR. Images: one call to a cheap vision model returning `{caption, keywords[], text}` through a Zod schema; caption and OCR text become chunks. Test Hungarian accents (ő, ű) on real scans before choosing an OCR.

## 5. Links to clean content

**Safe fetch** (one function, used by ingestion and every agent fetch tool): only `http`/`https`, ports 80/443; resolve DNS yourself and reject private, loopback, link-local (169.254.169.254), CGNAT, ULA and IPv4-mapped addresses; **connect to the checked IP** (otherwise DNS rebinding); `redirect: 'manual'`, re-check each hop, max 5; total timeout; cap decompressed bytes (e.g. 10 MB); allowlist content types; never forward cookies or auth. `ipaddr.js` 2.5.0 (0 deps) for ranges; `request-filtering-agent` 3.3.2 (MIT, updated 22 Dec) works with Node `http.Agent`, not with `fetch`/undici; verify pinning behaviour under Bun before trusting it (unverified).

**Extraction:** `defuddle` 0.19.13 MIT, 2 deps, outputs Markdown, active; note a run of XSS advisories Aug to Nov 2026 (V), so sanitize its HTML/Markdown before rendering. `@mozilla/readability` 0.6.0 Apache-2.0 (Mar 2025), stable; needs a DOM (`linkedom` 0.18). `turndown` 7.2.5.

**Services:** [Firecrawl](https://github.com/firecrawl/firecrawl) AGPL-3.0; self-host Compose is "a starting point, not production" and lacks Fire-engine (V, SELF_HOST.md); critical RCE and two high advisories (V). [Jina Reader](https://github.com/jina-ai/reader) Apache-2.0. [Crawl4AI](https://github.com/unclecode/crawl4ai) 0.9.6 Apache-2.0, Python. [Browserless](https://github.com/browserless/browserless) non-OSI licence. JS-rendered pages: optional, in the sandbox level, never in the app container.

**Structured extraction:** provider structured output + Zod `safeParse`, one retry with the error. No library needed.

**Web search** (official pages read 6 to 7 Oct 2026, not re-checked): Ceramic $0.25/1k, Parallel $1/1k, Perplexity fast $1/1k, Brave/You.com $5/1k, Exa $7/1k, Tavily $5 to 8/1k, OpenAI/Anthropic built-in $10/1k plus tokens, Gemini grounding $14/1k. Non-English queries: Parallel's cheap modes are documented for English/Japanese, so test Hungarian.

## 6. Speech

Prices V unless noted.

| Provider | Price | Hungarian |
| --- | --- | --- |
| ElevenLabs Scribe v3 batch | $0.20/h (V, [pricing](https://elevenlabs.io/pricing/api)) | 90+ languages; Scribe v1 5.1% WER on FLEURS-hu (C) |
| OpenAI gpt-transcribe / 4o-mini / live | $0.0045 / $0.003 / $0.017 per min (V) | supported, no published WER |
| Soniox | $0.10/h async, $0.12/h live (V) | listed language (V) |
| Mistral Voxtral Mini Transcribe 3.1 | $0.0035/min, realtime $0.008 (V) | unverified |
| Deepgram Nova-3 `hu` | see pricing | HU batch improved Aug 2026 (C); `multi` excludes HU (C) |
| local Canary-1b-v2 / Parakeet-tdt-0.6b-v3 | free, CC-BY-4.0 | 12.9% / 15.7% WER FLEURS-hu (C, HF cards); Whisper large-v3 ~20% |

The 5.1% figure is for v1 and is a vendor number.

**TTS:** ElevenLabs $0.04 (Flash, v4 Turbo) to $0.08 (v4, v3) per 1k chars (V). Local: [piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) 1.9.2 **GPL-3.0** (run as separate service); old rhasspy/piper archived; Kokoro has no Hungarian (C). Piper has three `hu_HU` voices (anna, berta, imre; V, [voices](https://huggingface.co/rhasspy/piper-voices/tree/main/hu/hu_HU)).

**Browser mic.** Batch: `getUserMedia` + `MediaRecorder` (webm/opus; Safari gives mp4) → upload → transcribe. Covers voice input in chat with no new infrastructure: make this the template default. Live: the server mints a short-lived token and the browser connects to the provider by WebSocket or WebRTC, so audio does not pass through our server and Vercel works. Self-hosted live voice agents need [LiveKit Agents](https://github.com/livekit/agents) 1.9 or [Pipecat](https://github.com/pipecat-ai/pipecat) 1.19 (Python, plus a media server): out of scope for the templates.

**Realtime speech models.** Speech-to-speech models (OpenAI `gpt-realtime` family: $4/$16 per 1M text tokens, audio billed higher, V for text) take and produce audio directly, with lower latency and natural turn-taking, but they cost more, give less control over the text (guardrails, logging run on a side transcript) and Hungarian quality is unmeasured. Keep it an optional add-on; the default is STT → the same agent loop → TTS, so tools, approvals and usage limits apply unchanged.

## 7. File storage

| Store | State (V, 24 Dec) | Licence | Notes |
| --- | --- | --- | --- |
| MinIO | **archived, "no longer maintained"**, points to proprietary AIStor | AGPL-3.0 | do not start on it |
| [Garage](https://github.com/deuxfleurs-org/garage) | active, 2 open issues on the GitHub mirror, no GitHub advisories | AGPL-3.0 | small, one binary; no conditional PUT (reported, Oct) |
| [SeaweedFS](https://github.com/seaweedfs/seaweedfs) | 4.59, 21 Dec | Apache-2.0 | several S3 authorization advisories Nov 2026 |
| [RustFS](https://github.com/rustfs/rustfs) | 1.1.0, 18 Dec | Apache-2.0 | five advisories on 21 Dec alone, incl. IAM deny bypass; young |
| R2 | hosted | | $0.015/GB-mo, no egress fee, 10 GB free |
| Vercel Blob | `@vercel/blob` 3.0.1 | Apache SDK | proprietary API, a second driver |


**view:** one `storage.ts` with `put/get/delete/list/signUpload/signDownload`, speaking S3 with `aws4fetch` 1.0.20 (0 deps; last release 2024) or `@aws-sdk/client-s3`; Bun also has a built-in S3 client but it would tie us to Bun. Dev/test: a directory driver, so nothing to install. Compose default: Garage, never exposed beyond Caddy.

**Presigned uploads and private files.** Server issues a short-lived URL for a server-chosen key (`org/<id>/<uuid>`), then a `complete` call verifies size and magic bytes (`file-type` 22, MIT) before the row becomes `ready`. A presigned PUT cannot enforce a size limit; use presigned POST with `content-length-range` where the store supports it (**R2 does not support POST**, V, [docs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)), else HEAD and delete. Vercel functions cap request bodies at 4.5 MB by default (20 MiB in public beta on Node/Bun) (V, [limits](https://vercel.com/docs/functions/limitations)), so upload directly to storage. Downloads: authorize, then a 60 s signed URL with `Content-Disposition: attachment`; serve user HTML/SVG only from a separate origin. Virus scan: optional [ClamAV](https://github.com/Cisco-Talos/clamav) 1.5.5 (GPL-2.0) container, needs ~2 to 3 GB RAM (C).

## 8. Security of the pipeline

1. **Hostile files.** Parse in a separate worker process/container: memory and CPU limits, wall-clock timeout, no network, no secrets, read-only filesystem. Cap pages, pixels, unzipped size (docx/xlsx are zips). Disable XML external entities.
2. **Instructions inside documents.** No filter solves this. Retrieved text goes in as tool results, marked as data; document-derived turns must not silently trigger side-effect tools (approval required); no auto-loading of remote images or links in rendered answers (exfiltration channel); strip hidden text where cheap.
3. **Cross-customer leaks.** `owner_id` NOT NULL on documents, versions, chunks, jobs; every query goes through one function that takes the owner from the session, never from model arguments; composite FKs; optional Postgres RLS as second line; a test that user A never retrieves B's chunk, including through `read_document`. Never cache answers or embeddings across owners by text hash without the owner in the key.
4. **Deletion.** Chunks (text, embedding, tsvector) cascade from versions; object keys recorded in a `derived_files` table and removed by a job enqueued in the same transaction; also provider-side files, run traces, chat messages that quote the document (store citation ids, not copies), memory entries derived from it (keep `source_document_id`), backups expire on a stated schedule.

## Table design

```
documents(id, owner_id, collection_id, title, source_kind[upload|url|connector], source_url,
          current_version_id, deleted_at, created_at)
document_versions(id, document_id, owner_id, sha256, mime, bytes, storage_key, status
          [uploaded|processing|ready|failed], parser, parser_version, pages, text_md, error, created_at)
          unique(document_id, sha256)
chunks(id, owner_id, document_id, version_id FK cascade, ordinal, page_from, page_to,
       heading_path, text, tsv tsvector, embedding halfvec(1024), embedding_model)
       HNSW(embedding halfvec_cosine_ops), GIN(tsv), btree(owner_id, document_id)
derived_files(id, version_id, owner_id, kind[page_image|thumbnail|audio|transcript], storage_key)
jobs(id, owner_id, kind, payload jsonb, idempotency_key unique, state, attempts, max_attempts,
     run_after, locked_by, locked_until, last_error, created_at)
```
Search only `current_version_id`; switch it when the new version is `ready`, so re-ingestion never leaves a half index. A second embedding model = a new column or a `chunk_embeddings` table during migration.

**Optional modules** (each off until configured): rerank, contextual prefixes, OCR, image captions, audio transcription, link ingestion, web search, TTS, live voice, virus scan, BM25 extension, local models.

**Local models.** The CPU-friendly local set is bge-m3 or Qwen3-Embedding-0.6B and Parakeet; OCR and rerank want a GPU (view).

## Not verified

- Supabase's pgvector version.
- Supabase support for pg_textsearch (not found on the extensions page; absence is not proof).
- The sizing thresholds (arithmetic and rules of thumb, no benchmark run).
- Hungarian retrieval quality of any embedding model; Hungarian WER for any current API; Hungarian TTS quality.
- OCR prices other than Mistral come from third-party comparison pages.
- ClamAV RAM, Bun behaviour of the SSRF agent.
- Web search prices are from October.
