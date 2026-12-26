# PocketSchool — MVP Status

- **Baseline:** `d3388be` (expanded in this session)
- **Hardware verified:** NVIDIA GeForce RTX 5060 Ti (16,311 MiB VRAM, 14,281 MiB free), 31.6 GB RAM, Ollama `0.40.26`
- **Ollama models installed:** `qwen3-vl:4b-instruct` (3.3 GB), `qwen3-vl:4b` (3.3 GB) — none deleted.

| Capability | Status | Evidence |
|---|---|---|
| Lesson v1 / `.psl` v1 backward compatibility | **PASS** | `tests/unit/schema.test.ts`, `tests/unit/codec.test.ts`, `tests/unit/v2.test.ts` |
| Additive Lesson v2 / `.psl` v2 (PDF, text, Wikipedia attribution, flashcards) | **PASS** | `tests/unit/v2.test.ts` (round-trip v1 & v2, allowlist checks) |
| Unified Create studio (`Photos`, `PDF`, `Text`, `Wikipedia`, `Samples`) | **PASS (UI + unit + E2E)** | `tests/e2e/mvp-expanded.spec.ts` |
| Multi-image upload (up to 4, rotate 90°, reorder, remove, strip metadata) | **PASS (code + build)** | `src/features/create/CreateStudio.tsx`, `src/features/generate/image.ts` |
| Local digital PDF extraction (range, scanned/encrypted/oversize detection) | **PASS (unit + E2E)** | `tests/unit/pdf.test.ts`, `tests/e2e/mvp-expanded.spec.ts` (zero new deps; complex CMap/thumbnails need approved `pdfjs-dist`) |
| Wikipedia fetch & CC BY-SA 4.0 attribution | **PASS (LIVE + unit + mocked E2E)** | Live fetch `en.wikipedia.org` `Photosynthesis`: **304 ms**, 2,315 words, `revid: 1390736525`, `CC BY-SA 4.0` |
| Wikipedia → Lesson v2 (`RO`, 5 flashcards + 5 quiz Qs + attribution) | **PASS (LIVE Ollama)** | **HTTP 200 in 16,714 ms** (`schemaVersion: 2`, `sourceKind: "wikipedia"`, `revid: 1390736525`, `"Fiziologia fotosintezei"`) |
| Text → Lesson v2 (`EN`, 5 flashcards + 5 quiz Qs) | **PASS (LIVE Ollama)** | **HTTP 200 in 8,465 ms** (`schemaVersion: 2`, `sourceKind: "text"`, `"Photosynthesis: How Plants Make Food"`) |
| AI Tutor (`/api/chat` + offline glossary fallback + active-quiz hint mode) | **PASS (LIVE Ollama + unit + E2E fallback)** | Live EN chat: **3,723 ms** (HTTP 200); live RO active-quiz hint mode: **654 ms** (HTTP 200, no answer leaked) |
| Flashcards (shuffle, restart, progress bar, card counter, saved progress, tutor link) | **PASS (unit + E2E)** | `tests/unit/flashcards.test.ts`, `tests/e2e/flashcards.spec.ts`, `tests/e2e/mvp-expanded.spec.ts` |
| Quiz (missed-answer review, retry missed, saved best score, hint link) | **PASS (unit + E2E)** | `tests/unit/quiz.test.ts`, `tests/e2e/samples.spec.ts` |
| Library (search, source filter, sort, progress, quick actions, delete cleanup) | **PASS (E2E offline)** | `tests/e2e/mvp-expanded.spec.ts`, `tests/e2e/offline.spec.ts` |
| Static & animated QR transfer | **PASS (simulated offline)** | `tests/e2e/qr.spec.ts` (278 ms static; 10,740 ms animated 6,170 B / 39 frames w/ loss/reorder/duplicates) |
| GradBuddy (`Explore Your Future`, invalid selection reset on filter) | **PASS (unit + mocked E2E)** | `tests/unit/gradbuddy.test.ts`, `tests/e2e/future.spec.ts` (`POST /v1/plan` not implemented) |
| ErrorBoundary, `sessionStorage` reload restore, `popstate` nav (F01/F09) | **PASS (E2E)** | `tests/e2e/mvp-expanded.spec.ts`, `tests/e2e/storage.spec.ts` |
| EN / RO / FR UI localization & zero overflow `320–1440 px` | **PASS** | `tests/e2e/i18n.spec.ts` + visual screenshots |
| Public AI when developer PC is off | **BLOCKED (terms/key)** | `openaiCompatProvider` implemented for Groq (`GROQ_API_KEY`); no key configured and minor/EU terms require review before enabling publicly |
| Physical phone QA (Android / iOS, real camera QR, real SW update, OS share sheet) | **UNVERIFIED** | Requires physical devices |
| Lighthouse CLI scores | **UNVERIFIED** | Lighthouse CLI not installed locally |

## Audit findings F01–F10 resolution

- **F01:** Added `src/app/ErrorBoundary.tsx` wrapping app shell, lazy routes (`CreateStudio`, `Tutor`, `Wikipedia`).
- **F02:** `QrTransfer.tsx` uses `inversionAttempts: 'attemptBoth'` plus ZXing binary dispatch.
- **F03:** `qr.css` caps QR canvas to `min(100%, 400px, 48vh)` with `aspect-ratio: 1 / 1` so all corners fit on compact screens.
- **F04:** Tightened Ollama/Groq system prompts for single unambiguous answers grounded in source text; added missed-answer review and retry.
- **F05:** Wikipedia entry point in `App.tsx` and `CreateStudio.tsx` is gated on `__WIKIPEDIA_ENABLED__`.
- **F06:** `QrTransfer.tsx` clears stale `error` state on successful decode (`setError('')`).
- **F07:** `ExploreFuture.tsx` clears `college` selection if current filter excludes it.
- **F08:** Translated remaining strings across `ExploreFuture`, `QrTransfer`, `CreateStudio`, `Tutor`, `Library`, `Flashcards`, `Quiz`, `ErrorBoundary`.
- **F09:** Added `sessionStorage` session restore (no photos/secrets/chat history) and `popstate` listener in `App.tsx`.
- **F10:** `file.spec.ts` waits for hydrated `.saved-lesson` before running invalid import assertions.

### Release follow-up

Browser PDF.js now extracts text from the exact selected pages of structurally valid PDFs. The module worker is precached and source files stay in the browser. Up to four selected scanned pages can be rendered locally and processed as images when a vision provider is active. Public pages discover server capabilities without receiving credentials. Wikipedia preview runs independently from AI generation. Changes preserve Lesson v1/v2 and the existing offline transfer.

## Generator quality improvement (prompting + deterministic validation)

- **Baseline commit:** `b8f896c` (live evaluation on local Ollama `qwen3-vl:4b-instruct`, 10 original sources: RO/EN/FR text, digital PDF, textbook page images, cached EN Wikipedia `Solar eclipse`, blurry image `ro-water-blur.jpg`, sparse RO snippet).
- **Real `outputs` selector behavior:** `CreateStudio.tsx` sends `outputs` (`pack | lesson | summary | flashcards | quiz`) to `/api/lesson`, and `src/server/lesson.ts` forwards it to `provider.generateLesson(...)`, **but neither `ollama.ts` nor `openaiCompat.ts` (`cloudflare.ts`) reads `outputs`**. Both always generate the full study pack in a single request. `src/app/App.tsx` uses `outputs` only to choose which view opens after generation (`flashcards` → `cards`, `quiz` → `quiz`, else `reader`).
- **Centralized engine changes (zero new deps, `Lesson v1/v2` and `.psl v1/v2` unchanged):**
  - `src/lib/llm/prompts.ts`: shared pedagogical instructions for both Ollama and OpenAI-compatible/Cloudflare Gemma 4 adapters, with few-shot examples on a strictly disjoint topic (electric conductors & insulators), untrusted-data boundary, plain-prose summary rule (matching `Reader`'s `<p>` rendering), self-contained flashcard questions, and unambiguous quiz distractors.
  - `src/server/quality.ts`: deterministic checks for markdown formatting in summary, duplicate glossary terms, duplicate/leaked flashcards, exact and symmetric reordered-word duplicate quiz options (`between/între/entre`), optional normalized verbatim `evidence` verification (stripped before public `Lesson v1/v2` / `.psl` output), `MIN_SOURCE_WORDS = 40` gate for text sources, numeric non-leaking word-count repair hints, and `balanceCorrectIndices` (rebalances only when ≥4/5 answers share an index, skipping positional wording like `none of the above`).
  - `src/lib/llm/ollama.ts` & `openaiCompat.ts`: bumped output caps (`num_predict: 2400`, `max_tokens: 2800/2400`) and local Ollama `lessonTimeoutMs: 40_000` (default server timeout stays `25_000`).
- **Live Ollama (`qwen3-vl:4b-instruct`) before vs after (`eval-baseline.json` vs `eval-after-v2.json`):**

| Metric | Baseline (`b8f896c`) | After-v2 |
|---|---|---|
| Readable HTTP 200 | 6 / 8 (75%) | **8 / 8 (100%)** |
| First-try valid (1 call, HTTP 200) | 5 / 8 (62.5%) | **6 / 8 (75%)** |
| HTTP 504 timeouts | 2 / 8 (`text-ro`, `wiki-en`) | **0 / 8 (0%)** |
| Bare-term flashcard labels (not questions) | 18 / 35 (51.4%) | **0 / 40 (0%)** |
| Biased quizzes (4–5 identical `correctIndex`) | 3 / 8 (37.5%) | **0 / 9 (0%)** |
| Sparse text rejected (`sparse-ro`) | HTTP 200 (18,547 ms, hallucinated) | **HTTP 422 (0 ms, 0 AI calls)** |
| Blurry image (`image-blur-ro`) | HTTP 200 (15,731 ms, partial OCR) | HTTP 200 (17,202 ms, partial OCR — still legible to 4B VLM) |
| Mean latency (HTTP 200 readable) | 13,076 ms (6 items, excl. 2 timeouts) | 19,616 ms (all 8 items incl. `text-ro` 38.1s & `wiki-en` 32.8s; 14.3s on the 6 shared items) |
| Mean summary length | 92 words | 98 words |
| Internal `evidence` leaked to public JSON / `.psl` | N/A | **0 / 9 (0%)** |

- **Cloudflare Workers AI / Gemma 4 status:** **UNVERIFIED live** (no `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_AI_TOKEN` configured locally). Verified with mocked unit tests only.
- **Remaining 4B model limits (where fine-tuning would help):** Occasional Romanian morphology typos (`albinile`, `ninsoaarea`, `absorbță`), minor phrasing drift on long Wikipedia extracts (`"calculated thus far"` → `"longest recorded"` for 2186 solar eclipse), and occasional close overlap between flashcards and quiz questions on very short single-page images. A separate fine-tuning stage would require ~300–1,000 curated, licensed, human-reviewed `(source, lang, lesson/cards/quiz)` pairs in RO/EN/FR (zero real student data) with negative/unreadable examples, LoRA/QLoRA compute (e.g., 16–24 GB VRAM GPU for a 4B model), and a held-out human factual rubric.
- **Note on PDF eval runner:** `pdfjs-dist` printed Node's `legacy build` warning in SSR, so the offline eval harness parsed the generated `digitalPdf` text stream directly; browser PDF.js extraction itself is verified by `tests/e2e/mvp-expanded.spec.ts` and `tests/unit/pdf.test.ts`.
