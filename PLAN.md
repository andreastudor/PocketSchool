# PocketSchool implementation plan

**One connected learner prepares a lesson. A classmate receives the whole quiz offline.** Both phones must have opened the app online once. A successful demonstration ends with phone B answering a question in airplane mode, without visiting a link.

Scope follows all 15 sections of `PocketSchool_SPEC.md` supplied from Downloads. This plan proposes defaults for approval in §J. No accounts, server library, tracking, TTS, Bluetooth, WebRTC or FSRS. All effort and performance figures below are planning estimates or proposed gates. **UNVERIFIED** marks missing evidence.

## Findings before implementation

Checked 20 December 2026. Dates link to the latest default-branch commit observed via GitHub, including maintenance commits. Package checks used registry metadata and the existing lockfile. No source copying is required.

| Reference | Last commit (UTC) | License and reuse decision |
|---|---|---|
| [Saberloop](https://github.com/vitorsilva/saberloop) | [2026-01-23](https://github.com/vitorsilva/saberloop/commit/1918c1eb6de12c5d8e3d08c61580399950f7398d) | **UNVERIFIED**. README says MIT, [package](https://github.com/vitorsilva/saberloop/blob/main/package.json) says ISC, no root license. Study quiz services and provider routing only. Keep keys on our server. |
| [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) | [2026-12-12](https://github.com/vite-pwa/vite-plugin-pwa/commit/e23e1a52d70d94274b5456ed85ac2e122c750377) | MIT. Use the plugin and its React examples for manifest, service worker and updates. |
| [CitizenReady](https://github.com/iiamit/CitizenReady) | [2026-10-25](https://github.com/iiamit/CitizenReady/commit/ac761d5ae11364980bb7af64e97032bb1f49eb5b) | **UNVERIFIED**. No root license or package license found. Study view, IndexedDB and storage separation only. |
| [screenferry](https://github.com/LukeAFullard/screenferry) | [2026-08-30](https://github.com/LukeAFullard/screenferry/commit/9672b3a3734722f6770015998fda9fcdc6a16c42) | MIT. Attractive LT fountain codec, camera sessions and integrity checks. Repo says 2.0.0, [registry](https://registry.npmjs.org/screenferry) returned 404 on repeat checks, zero GitHub releases. Published install **UNVERIFIED**. Study its loopback and camera diagnostics. |
| [RaptorQR](https://github.com/infrost/RaptorQR) | [2026-07-13](https://github.com/infrost/RaptorQR/commit/fdb434e1fc1126f84b98e407be8d24bbb683b597) | MIT. Select the [published core](https://registry.npmjs.org/@raptorqr/core/0.1.1) for animated QR. Pin its early release and isolate WASM behind one adapter. |
| [LighteningSend](https://github.com/intelQong/LighteningSend) | [2026-08-03](https://github.com/intelQong/LighteningSend/commit/11336a76d2ff1ae8ba4977d92869b1aaed4ff3b9) | MIT app. Learn from full-screen framing, density tests and speed controls. Skip vendored ZBar (LGPL-2.1) and bespoke framing. |
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | [2026-12-19](https://github.com/open-spaced-repetition/ts-fsrs/commit/33b516d0e683cf9322985f2f9462d3fcac719319) | MIT. Future scheduler candidate only. No package or review state in M1–M4. |

### Free generation and public access

- [Gemini 3.8 Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash) lists free input/output, images and structured responses. [Quota rules](https://ai.google.dev/gemini-api/docs/rate-limits) apply per project and model across keys. Requests/minute, input tokens/minute and requests/day can each stop a run. Daily reset is midnight Pacific. **UNVERIFIED** exact account limits and model access. An eligible owner must record all three values from [AI Studio](https://aistudio.google.com/rate-limit?timeRange=last-28-days) before live tests. Budget up to 10 calls for five photos and one repair each. Space calls within both minute limits.
- [Google's terms](https://ai.google.dev/gemini-api/terms) require developers aged 18+ and professional/business use. Clients directed at or likely accessed by minors are prohibited. Serving EEA, UK or Swiss users requires paid services. [Romania's regional availability](https://ai.google.dev/gemini-api/docs/available-regions) does not waive those conditions. No free public Gemini deployment for this audience. Restrict any free Gemini work to a separate eligible adult's private provider evaluation, only if permitted. Eligibility here is **UNVERIFIED**. Keep it off by default.
- **Public demo** runs reviewed, team-authored examples locally with an explicit “Sample lesson” label. Remove upload controls and reject live requests on the server before reading bodies. Keep real quizzes, storage and transfer. **Private real-photo path** if Gemini is unavailable, use [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct) through [local Ollama vision](https://docs.ollama.com/capabilities/vision) on existing hardware after approval. No hosted inference fee. Hardware speed and quality **UNVERIFIED**. Never expose the local server publicly. Sample playback cannot pass M1's real generation gate.

## A. Architecture and data boundaries

One Vite project, React 18, strict TypeScript, Tailwind, Vercel Node function and native fetch. Use one display name in `src/config/brand.ts` for header, HTML title, manifest and demo text. Keep origin, database name, manifest ID, extension and wire version stable across renames.

```mermaid
flowchart TD
  A[Photo or Wikipedia title] -->|Eligible live mode only| B[Validate and prepare input]
  B -->|POST /api/lesson| C[Node handler with limits]
  C -->|Wikipedia only| W[Allowlisted MediaWiki extract]
  W --> D[LLMProvider]
  C -->|Photo| D
  D --> E[Zod and server metadata]
  E -->|Invalid once| D
  E -->|Typed error| F[Retry or retake]
  E -->|Lesson v1| G[Browser validation]
  S[Reviewed sample] --> G
  G --> H[Lesson and quiz]
  G --> I[(Phone A IndexedDB)]
  I --> H
  I --> J[Portable lesson and checksum]
  J -->|File or QR without network| K[Phone B bounded import]
  K -->|Valid and new| L[(Phone B IndexedDB)]
  L --> M[Offline quiz]
  P[Workbox app shell] -.-> H
  P -.-> M
```

- **Server.** Accept exactly one of JPEG base64 or `wikipedia:{title,lang}`, plus independent `lessonLang` in en/ro/fr. Both Vite middleware and Vercel call the same handler. Resolve Wikipedia only on fixed language hosts. Pass normalized text or JPEG through `LLMProvider.generateLesson(input): Promise<unknown>`. Provider-specific prompts and response formats stay in adapters. Groq/Cerebras are future options subject to capability and terms checks.
- **Validation.** Ask for source-grounded content in the target language, plausible mutually exclusive choices and explanations pointing to the page. Treat source instructions as data. Gemini uses JSON MIME, `responseSchema` and temperature 0.3. Parse envelope, content and final Lesson with Zod. Reject invented metadata. One repair within the same timeout, then 502. Explicit unreadable results return 422 immediately. An empty or short quiz never opens.
- **Identity.** Hash NFC source text with trimmed/collapsed whitespace, LF and target language using SHA-256. Use the actual article extract or model transcription. Before a call, check a local alias for an identical prepared JPEG plus language. After a call, reuse matching lesson IDs. Different photos may need a call and OCR can vary. Never save source images or transcriptions. Store flags separately by lesson/question ID.
- **Offline.** Cache versioned shell, locale files, lazy chunks, workers, WASM and icons. Use stale-while-revalidate only for same-origin static fonts/images. Exclude API, uploads and lesson data. Each installed app must reach a controlled, offline-ready state before disconnecting. Diagram rendering in your viewer is **UNVERIFIED**.

## B. Packages and transfer decision

Existing packages use the lockfile. Proposed additions enter only in the milestone that uses them. Check lockfile changes and retain third-party notices before release. Ask before adding any unlisted direct dependency, including peers outside the spec.

| Packages | License | Purpose and maintenance review |
|---|---|---|
| `react`, `react-dom`, `zod` | MIT | Existing UI and shared schemas. Keep React 18 per spec. |
| `vite`, `@vitejs/plugin-react`, `tailwindcss`, `vitest` | MIT | Existing build, JSX, CSS and unit tests. Keep Tailwind 3 configuration. |
| `typescript` | Apache-2.0 | Existing strict compiler. |
| `eslint`, `@eslint/js`, `typescript-eslint`, `@types/node`, `@types/react`, `@types/react-dom` | MIT | Existing approved lint and types. |
| `@playwright/test` | Apache-2.0 | Browser tests from M1. |
| `idb` | ISC | IndexedDB transactions and migrations. |
| `vite-plugin-pwa@2.0.0`, `workbox-build`, `workbox-window` | MIT | Vite 8 compatible per [peer range](https://registry.npmjs.org/vite-plugin-pwa/2.0.0). Workbox 7.4.1 via plugin. |
| `fflate`, `qrcode`, `@types/qrcode` | MIT | gzip, static QR and types. Approve types. [qrcode](https://registry.npmjs.org/qrcode) last published 2024, pin and test capacity. |
| `jsqr` | Apache-2.0 | Static QR fallback when BarcodeDetector is unavailable. [Last release 2021](https://registry.npmjs.org/jsqr), maintenance **UNVERIFIED**. Restrict to bounded images. |
| `@raptorqr/core@0.1.1` | MIT | **Approval needed.** Early version with TS source exports. Transitive `@raptorqr/fast-qr-wasm`, `@raptorqr/raptorq-wasm`, `zxing-wasm`, `gifenc` report MIT. Audit embedded native notices and asset paths before shipping. Full binary provenance **UNVERIFIED**. |
| `react-i18next`, `i18next` | MIT | UI strings. Approve the required i18next peer. |
| `tesseract.js` | Apache-2.0 | Optional only after measured OCR failures. Worker and language data cost memory and bandwidth. Leave uninstalled by default. |
| Local option only, `ollama` runtime and `qwen3-vl:4b-instruct` model | [MIT](https://github.com/ollama/ollama/blob/main/LICENSE) / Apache-2.0 | Approved local runtime and weights, no JS SDK. Model download about [3.3 GB](https://ollama.com/library/qwen3-vl:4b-instruct). The existing `4b` Thinking variant remains installed for comparison. |

### Transport contract replacing custom chunking

1. Make `.psl` a gzip-compressed JSON envelope containing format version, portable lesson and SHA-256 checksum of its canonical UTF-8 JSON (sorted keys, stable array order, no flags). The source ID cannot verify payload integrity. A checksum detects corruption, not authorship. Reject unsupported versions, malformed data or mismatch before writing. Caps are 32 KiB compressed and 64 KiB inflated, enforced while streaming. Target raw lesson under 20 KB and typical gzip under 6 KB. Approved decision: use native CompressionStream/DecompressionStream instead of installing fflate, with Web Crypto SHA-256. Keep gzip wire compatibility; browsers lacking these APIs show an unsupported error.
2. Use a single static QR with `psl:1:` and base64url when the entire string fits 2,048 bytes. Use native detection if supported, then jsQR. Dense scans can switch to animated mode. For larger transfers pass raw .psl bytes to RaptorQR with secondary compression off. Use its packetizer, playback, CRC32C parser and RaptorQ decoder. No custom frame numbering. Decode binary frames with the library's ZXing reader.
3. [Protocol constants](https://github.com/infrost/RaptorQR/blob/master/packages/raptorqr-core/src/protocol/constants.ts) allow 213 bytes per version 10-M symbol. Subtract 12 transport bytes and [4 RaptorQ bytes](https://github.com/infrost/RaptorQR/blob/master/packages/raptorqr-core/src/sender/raptorq_packetizer.ts). At 197 useful bytes each, 6,144 bytes need **at least 32 source frames** before file metadata, padding and repair. Start at 20% repair, 4 fps, full screen and a four-module quiet zone. Roughly 10 seconds per clean loop is an estimate. Offer pause, slower playback and a flashing-pattern warning.
4. Production WASM loading, camera readability and transfer speed remain **UNVERIFIED**. Gate animation on §E. Always expose downloadable .psl and local import, plus file sharing when supported. If testing fails, ship file and proven static QR only and mark M3 partial. Never silently replace the lesson with a URL.

## C. Implementation tasks

**Starting point.** The workspace already has package files, Vite middleware, Zod schemas, a Gemini adapter, limits and a Vercel handler. There is no HTML entry, React UI or test suite. The last typecheck reported TS2345 for headers in `vite.config.ts`. Current build status **UNVERIFIED**. Preserve useful work and disclose its timeline.

S ≈ 1–2 hours, M ≈ 3–5 hours, L ≈ 6–8 hours for one contributor. Paths starting with `features/`, `app/`, `lib/`, `config/`, `server/` or `i18n/` are under `src/`. Dependency tasks also touch `package.json` and `package-lock.json`. Each row is a separate reviewable change.

**After every milestone** run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and the relevant Playwright suite via proposed `npm run test:e2e`. Report results, open failures, mocks vs live evidence, and cuts. Stop for review. No live model calls in CI.

### M1 — Photo to lesson to quiz online

| ID | Task and files | Acceptance | Size | Needs |
|---|---|---|---|---|
| 1a | Inspect baseline, narrow header types, add root, CSS and central name. `vite.config.ts`, `index.html`, `src/main.tsx`, `app/App.tsx`, `src/index.css`, `config/brand.ts` | Development server opens, typecheck and production build pass. One edit changes title and header. | S | §J |
| 1b | Lock the Lesson contract and content ID. `lib/schema.ts`, `server/lesson.ts`, `tests/unit/schema.test.ts` | §E boundaries pass. Same normalized source and language yield one ID. Model cannot set IDs, flags or timestamps. | M | 1a |
| 1c | Author three paired photo/lesson samples and label replay. `public/samples/`, `features/generate/samples.ts`, `app/App.tsx` | All three pass Zod, show matching source and load without upload or secret. | M | 1b |
| 1d | Build reader and quiz. `features/quiz/{Lesson,Quiz,Score}.tsx`, `tests/unit/quiz.test.ts` | Summary and glossary visible. Lock first answer, show correct answer and rationale immediately, score out of five, restart resets state. | M | 1c |
| 1e | Share server provider selection, add safety gate and check Gemini conversion. `lib/llm/{provider,gemini}.ts`, `server/{lesson,limits,provider}.ts`, `api/lesson.ts`, `vite.config.ts`, `.env.example`, `tests/unit/api.test.ts` | Public and missing config fail closed. Fake provider covers every §E HTTP case, repair and timeout. No secret or input reaches logs or client bundle. | M | 1b |
| 1f | Select the eligible real adapter. Add optional local path only if approved. `lib/llm/ollama.ts` if needed, `server/provider.ts`, `tests/unit/provider.test.ts` | One approved test JPEG through the real adapter returns validated content. No eligible host means **BLOCKED** for live M1. Sample work continues. | M | 1e |
| 1g | Add camera/file, preview, retake, language, consent notice and generation. `features/generate/{Capture.tsx,image.ts,request.ts}`, `app/App.tsx` | Rotate correctly, canvas JPEG at quality ≈0.8, long edge ≤1600 px, check serialized body, show progress and actionable errors. Stop camera and revoke previews. | L | 1d, 1e |
| 1h | Add browser tests and run five inputs. `playwright.config.ts`, `tests/e2e/photo.spec.ts`, `tests/fixtures/`, `README.md` | Mocked browser path passes. Separately record 5/5 live validated lessons with reviewed keys and durations. No live evidence means M1 partial. | M | 1f, 1g |

### M2 — Persistent and installable

| ID | Task and files | Acceptance | Size | Needs |
|---|---|---|---|---|
| 2a | Version local stores for lessons, aliases and flags. `lib/db.ts`, `features/generate/request.ts`, `tests/e2e/storage.spec.ts` | Atomic saves survive reload. Same JPEG/language reuses a saved result without API traffic. Quota errors preserve in-memory quiz and warn. | M | 1d, 1g |
| 2b | Add library, delete confirmation, local question report and storage request. `features/library/Library.tsx`, `features/quiz/Quiz.tsx`, `lib/db.ts` | Reopen and flag offline. Deleting clears aliases and flags. Persistence refusal leaves usable storage with a warning. | M | 2a |
| 2c | Configure `generateSW`, manifest and same-origin assets. `vite.config.ts`, `public/icons/`, `app/Connectivity.tsx` | Brand flows into manifest. Include 192/512 and maskable icons. Offline indicator disables only live generation, including network failures. Updates wait until quiz ends. | M | 1a, 1d |
| 2d | Prove offline start on built assets. `tests/e2e/offline.spec.ts`, `playwright.config.ts` | §E cold reopen, quiz, report and deletion pass offline. No cached API response. Both installed phone modes checked. | M | 2b, 2c |

**M2 verification (21 December 2026).** Automated desktop Chromium checks pass (`npm run lint`, `npm run typecheck`, `npm test` 84/84, `npm run build` with 19 precached entries / 1025.41 KiB and 79.08 kB gzip initial JS, `npm run test:e2e` 8/8 including `storage.spec.ts` and `offline.spec.ts` cold reopen with `context.setOffline(true)`). Fixed `tests/unit/image.test.ts` to mock `lib/db` and cover alias reuse plus storage-error warning; adjusted `.pwa-status` layout in `src/app/pwa.css` after visual checks at 360×800 and 1280×800 (no horizontal overflow). **Remaining / UNVERIFIED:** physical Android Chrome and iOS Safari installation, standalone storage separation, real airplane mode relaunch, and live-triggered service-worker update prompt transition. M1 stays partial for physical captures and minor key-quality issues noted in `README.md`.

### M3 — File first, then optical transfer

**Approved follow-up (21 December 2026).** Baseline rerun: lint, typecheck, 84/84 unit tests, production build and 8/8 E2E on installed desktop Chrome. Step 1 adds a clear demo entry, three original prepared English lessons (water cycle, photosynthesis, volcanoes), retains the Romanian and French samples, and renames the display brand to PocketSchool by approval. All five lessons are bundled and the three English ones completed offline without API traffic. Step 1 verification: 85/85 unit, 9/9 E2E, lint/typecheck/build pass, visual checks 360×800 and 1280×800.

**Step 2, flashcards.** Derive term/definition and question/answer cards from Lesson v1. Session-only progress, explicit keyboard/touch reveal and self-assessment, subsequent rounds contain only missed cards. No scheduling, AI calls or additional stored state. App updates are deferred during a card review. Verification: 87/87 unit, 10/10 E2E, lint/typecheck/build passed, both desktop and mobile layouts inspected.

**Step 3 / 3a.** Version 1 codec implemented with strict Zod envelope, canonical UTF-8 JSON and native bounded gzip. Unit tests cover Unicode round trip, independent SHA-256, CRC damage, truncation, malformed UTF-8, future versions, flags, and compressed/inflated caps. Codec is independent of IndexedDB. Verification: 92/92 unit, 10/10 E2E, lint/typecheck/build passed, 360×800 and 1280×800 screenshots checked. Browser integration follows in 3b.

**Step 4 / 3b.** Library now imports and downloads .psl, and prepares native file sharing only when the browser supports it; a second tap opens the native share sheet with user activation. Decode completely before saving. Existing IDs and reports stay untouched; imported content is rendered as React text. Real downloaded 977-byte sample file transferred between isolated Chrome contexts with both offline, preserved the exact lesson and quiz, excluded sender reports and retained the receiver's own report on duplicate import. Corrupt and oversized imports leave its library unchanged. Native share invocation tested with a mock, real OS share sheet and phone file manager **UNVERIFIED**.

**Step 5 / 3c–3f (21 December 2026).** Static and animated QR transfer implemented with `qrcode`, `jsqr`, and pinned `@raptorqr/core@0.1.1`. All three WASM modules (`raptorqr_raptorq_wasm_bg`, `zxing_writer`, `zxing_reader`) are bundled locally and precached for offline use under CSP (`'wasm-unsafe-eval'`, `worker-src 'self'`, `camera=(self)`). Fixed two verified defects: `.qr-frame canvas` in `src/features/transfer/qr.css` previously stretched vertically (`520×720`) and clipped inside the modal dialog (now a crisp responsive square with `aspect-ratio: 1 / 1` and full quiet zone visible at 320–1280 px); `src/features/transfer/QrTransfer.tsx` previously skipped `decodeQRFromCanvas` for binary RaptorQ frames when `jsQR` returned an empty UTF-8 string (now any `jsQR` detection routes non-`psl:` codes to ZXing). Fixed `tests/e2e/file.spec.ts` to wait for library hydration before testing invalid imports. Verified in isolated offline desktop Chrome contexts: static QR transferred in `264 ms` with camera tracks stopped and reports excluded; camera denial preserved `.psl` fallback; animated QR reconstructed `6170 bytes` (`39 frames`) in `10834 ms` with 10% drops, reversed order, and periodic duplicates. **Remaining / UNVERIFIED:** physical Android/iOS camera scanning, brightness/angle tests, real airplane mode relaunch, and live OS share sheet.

**M3.5 — Explore Your Future (21 December 2026).** Implemented behind `VITE_GRADBUDDY_ENABLED` / `GRADBUDDY_ENABLED` flags (off by default on production server). Independent serverless `/api/future` allowlists only three GET catalog routes (`majors`, `colleges`, `programs`) against `https://plan.gradbuddy.io` with strict Zod validation, bounded streaming JSON (2 MiB), 8 s timeout, `redirect: 'error'`, 30 req/min/IP rate limit, and 24 h max ETag caching. No photos, lesson text, quiz scores, financial details, or personal identifiers leave the app. Lazy-loaded `ExploreFuture` chunk is `2.81 kB` gzip. Fixed `tests/e2e/future.spec.ts` combobox selector (`getByRole('combobox', { name: 'College', exact: true })`). Verified offline local suggestions, 503 fallback, disabled feature flag, preserved `5 / 5` quiz score, and mobile/desktop layouts (`360×800`, `1280×800`). Live catalog smoke checks returned HTTP 200 per previous Codex run. Public deployment permissions for ongoing free GradBuddy access remain **UNVERIFIED**.

**Final verification (21 December 2026):** `npm run lint` (0 errors/warnings), `npm run typecheck`, `npm test` (119/119 across 11 files), `npm run build` (`86.52 kB` gzip initial JS; `26` precache entries / `2947.54 KiB` including WASM), and `npm run test:e2e` (18/18 on desktop Chrome in `39.5s`). M4 has not been started.

| ID | Task and files | Acceptance | Size | Needs |
|---|---|---|---|---|
| 3a | Implement the versioned codec in §B. `features/transfer/codec.ts`, `tests/unit/codec.test.ts` | Byte round trip preserves Unicode, IDs and question order. Corrupt, oversized and future formats fail safely. Flags never travel. | M | 2a |
| 3b | Export/import from library, file share when available. `features/transfer/FileTransfer.tsx`, `lib/db.ts`, `tests/e2e/file.spec.ts` | A downloads, B imports offline and completes quiz. Second import leaves local flags and lesson untouched. | M | 3a, 2b, 2c |
| 3c | Build a time-boxed RaptorQR compatibility test. `features/transfer/raptor.ts`, `vite.config.ts`, `vercel.json`, `tests/e2e/raptor.spec.ts` | Production build loads local WASM from precache under CSP. A 6 KiB payload recovers after 10% loss. If blocked after 4 h, retain 3b and 3d, document cause. | M | 3a, 2c, §J approval |
| 3d | Implement static QR, permission handling and rear-camera capture. `features/transfer/{StaticQR,Scan}.tsx`, `features/transfer/camera.ts` | Boundary-size sample scans offline via native or jsQR. Denial offers file import. Cancel closes tracks. | M | 3b |
| 3e | Connect animated sender and receiver. `features/transfer/{Send,Scan}.tsx`, `features/transfer/raptor.ts` | Packet integrity and size checked before allocation. Progress, pause, reset, timeout and file fallback work. Stop scanning on background or completion. | L | 3c, 3d |
| 3f | Simulate two devices and test actual phones. `tests/e2e/transfer.spec.ts`, `README.md` | Static and animated tests pass §E in both directions. Document phone versions, times and fallback results. | M | 3e, 2d |

### M3.5 — Explore Your Future (optional, approved)

Start only after M2 and M3 pass their review gates, subject to time and API availability. The GradBuddy track offers $200 Best Overall and $100 Best High School for projects using its API ([official track](https://www.cosmohacks.com/)).

| ID | Task | Acceptance |
|---|---|---|
| 3.5a | Verify free hackathon access and API limits against [OpenAPI](https://plan.gradbuddy.io/openapi.yaml), define local topic-to-CIP mapping and validated response subset. | Real lookup returns relevant fields of study and earnings estimates. Confirm permitted use before public release. |
| 3.5b | Add independent serverless `/api/future` with allowlisted GradBuddy routes, Zod, bounded requests, timeout, 429/503 handling and 24h catalog cache with ETag. | Only validated public college IDs, degree and CIP codes leave the app. No photos, lesson text, quiz scores, financial details or identifiers. |
| 3.5c | Add optional lazy-loaded action after quiz completion, feature flag and at most three relevant programs. | Show US institutions, USD estimated first-year earnings, data year and projected year, and source. If costs are added, use clearly labeled hypothetical scenarios only. Offline or API failure leaves the quiz and score usable. |
| 3.5d | Test real catalog call separately from mocked error/offline tests. Review privacy, accessibility and demo fit. | Confirm no new dependencies, no paid services, no change to Lesson v1 or .psl, and no effect on core offline and transfer gates. |

GradBuddy API needs no key. The catalog endpoints include `/v1/majors` and `/v1/colleges/{unit_id}/majors`. `POST /v1/plan` requires financial assumptions for estimated costs, so defer it if a safe hypothetical scenario cannot be verified. Educational estimates only. Avoid recommending loans or collecting actual family income, particularly for minors. Free access is documented for schools and nonprofits, and continued public use needs confirmation from GradBuddy. See [developer documentation](https://uat.gradbuddy.io/developers). Keep the original three-minute offline demonstration as the priority.

### M4 — Remaining input, localization and release quality

**M4 verification (21 December 2026).**
- **4a (Wikipedia preview):** Implemented `src/lib/wiki.ts`, `src/server/wiki.ts`, `api/wiki.ts`, `src/features/generate/Wikipedia.tsx`, `src/features/generate/wiki.css`, `tests/unit/wiki.test.ts` (16 unit tests), and `tests/e2e/wiki.spec.ts`. Strict host allowlist (`en/ro/fr.wikipedia.org` HTTPS only), bounded 512 KiB response / 16,000-char extract, 8 s timeout, `redirect: 'error'`, 15 req/min/IP limit, defaults to `503` unless `WIKIPEDIA_ENABLED=true`, wired into Vite dev server under `isPrivateRequest`. Displays full CC BY-SA 4.0 attribution (source, exact revision, history/contributors, license, adaptation notice). **Schema finding:** `Lesson v1` (`source: { kind: 'image' }`) and `.psl v1` (`z.strictObject`) cannot store Wikipedia attribution metadata; preserved both schemas untouched and documented that persistence requires a future v2 schema. Live AI generation from Wikipedia is not simulated.
- **4b (UI localization):** Installed approved `react-i18next` and `i18next`. Added offline-bundled `src/i18n/{index.ts,en.json,ro.json,fr.json}` covering all UI controls, dialogs, errors, flashcards, library, transfer, QR, Wikipedia, and GradBuddy. UI language selector persists in `localStorage` and stays independent of lesson language. Verified offline across EN/RO/FR with `tests/e2e/i18n.spec.ts`.
- **4c (Accessibility, reliability, security, bundle):** Added skip link (`Skip to content` / localized), `prefers-reduced-motion: reduce`, narrow header wrapping (`<= 420px`), and zero horizontal overflow verified across `320, 360, 390, 768, 1024, 1280 px`. Visual checks inspected at `320×800`, `360×800`, and `1280×800`. Initial JS gzip is **`116.04 kB`** (< 250 kB target); lazy chunks (`Wikipedia` `1.57 kB`, `ExploreFuture` `2.62 kB`, `raptor` `20.28 kB`, `QrTransfer` `57.38 kB` gzip); **28 precache entries / `3041.49 KiB`** including all 3 WASM assets. `npm audit --omit=dev` flagged 4 moderate build-time advisories in `glob`/`minimatch` via `workbox-build` (no runtime impact; `--force` downgrades `workbox-build` breakingly). Lighthouse CLI is not installed locally (**UNVERIFIED**).
- **4d (Submission docs):** Updated `README.md` with architecture, env vars, zero-setup judge testing guide, Cosmo Hacks 2026 rules alignment, AI disclosure, GradBuddy factual status, known limitations, and a 2:40 demo video script stating division at start.
- **Final checks:** `npm run lint` (0 errors/warnings), `npm run typecheck`, `npm test` (**135/135**), `npm run build`, `npm run test:e2e` (**20/20** in `41.1s` with local Chrome). No push or deploy performed.

| ID | Task and files | Acceptance | Size | Needs |
|---|---|---|---|---|
| 4a | Add MVP Wikipedia input here to protect the photo path. `features/generate/Wikipedia.tsx`, `server/{wiki,lesson}.ts`, `lib/schema.ts`, `lib/llm/`, `tests/unit/wiki.test.ts` | Normalize URL/title and source language. Fetch bounded [plain-text extract](https://www.mediawiki.org/wiki/Extension:TextExtracts) from fixed en/ro/fr hosts only. Reject foreign URLs, disambiguation, missing and short sources. Preserve revision link, contributors, license and adaptation notice per [Wikimedia terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use). | L | 1e, 1f, 2a, 3a |
| 4b | Translate all controls and errors. `i18n/{index.ts,en.json,ro.json,fr.json}`, `features/`, `app/` | UI language and lesson language vary independently. Nine combinations work, including offline. Flags remain local. | M | 2b, 3b, 4a or agreed cut |
| 4c | Review phone layout, accessibility, privacy, CSP and bundle. `src/index.css`, `app/`, `features/`, `vite.config.ts`, `vercel.json`, `tests/e2e/quality.spec.ts` | §E checks pass. No external runtime assets. Report actual initial JS and any missed targets. | M | 4b, 3f or fallback |
| 4d | Rehearse, deploy and document. `README.md`, `.env.example`, `vercel.json`, `public/samples/` | §G smoke test passes. §H takes ≤180 s. Public source, credits, AI use and limitations are clear. | M | 4c |

## D. Delivery order and cuts

1. **First usable build** runs 1a → 1b → 1c → 1d. Show a clearly labeled sample and a real scored quiz without waiting for credentials.
2. **Prove feasibility early.** Check provider eligibility immediately. Follow with 1e–1h, then 2a–2d. If live generation is blocked, exercise 1g using tests and keep the live gate open. Avoid further provider work until a permitted option exists.
3. **Secure the demo.** Complete 3a–3b. Try 3c early enough to fix WASM packaging. Then 3d–3f, optional M3.5 if core gates pass, and 4a–4d. Reserve the final two days for physical tests, recording and submission.
4. **Cut in order if needed.** Defer M3.5 if it threatens the core demo or submission. Skip optional OCR, secondary adapters and native file share first. Defer Wikipedia, then secondary UI translations. If animation fails its gate, demo .psl and any proven static QR. Record each missed requirement as partial. Preserve one complete quiz, consent, validation, offline reopening and a real transfer.

## E. Evidence and release gates

**Unit tests (Vitest)**

- Check schemaVersion 1, hex SHA-256, ISO date, allowed source/language, nonempty trimmed fields, 100/101-character titles, 79/80/150/151-word summaries, 2/3/8/9 terms, 4/5/6 questions, unique IDs and prompts, four distinct options, indices 0–3, explanations and local-only flags.
- Inject fake providers and mocked fetch. Assert 200 success, 400 malformed JSON/base64 or ambiguous input, 405 wrong method, 413 announced and streamed overflow, 422 unreadable, 429 local/provider throttle, 502 two invalid results, 503 disabled/missing config or upstream failure, 504 timeout. Verify one repair after invalid output, none on explicit 422 or 429. Low-quality output prompts a clearer retake. Test rate refill and separate IPs.
- Compare Unicode normalization, language changes, scoring after repeated taps, imports with corrupted checksum, duplicate IDs, truncated gzip, excessive expansion, mixed sessions, repeated frames and unsupported versions. Any failed import leaves the database unchanged.

**Playwright against production assets** with controlled test data and real service worker. Keep one separate opt-in real endpoint test. Vite preview alone does not run the Vercel function.

1. Upload large, rotated and blurred fixtures. Inspect JPEG size and request only in a local test double. Assert correction feedback, perfect and mixed scores, retry, and no secret in built assets. Public sample mode must send no uploads.
2. Wait for worker ready **and** page control. Save, set `context.setOffline(true)`, close the page, reopen the same origin in the same context and reload. Open saved quiz, flag, export, delete, import, repeat and verify no duplicate. Restore connectivity and check generation availability in eligible mode.
3. Warm isolated contexts A and B on the same origin. A alone holds the lesson. Disconnect both. Send screenshots of A's actual QR area via the test runner to a canvas video stream replacing only B's camera. Keep actual decoding, validation and storage. Never pass decoded data between pages. Test small static, threshold ±1 byte, 2/6/12 KiB animated and a seeded run with 10% drops, duplicates and reordering. Match checksum, answer key and quiz completion after B reloads. Also test cancellation, scanner failure and .psl transfer.
4. Measure initial JS gzip ≤250 KB, excluding genuinely deferred chunks. Separately record offline cache size and inspect it for required lazy assets. Measure capture-to-render p95 ≤15 s over ≥20 permitted live 4G runs as quota allows, including repairs. Five acceptance photos establish function only. Report insufficient timing data as **UNVERIFIED**.
5. [Lighthouse removed its PWA category](https://github.com/GoogleChrome/lighthouse/issues/16106). Proposed substitute for “PWA ≥90” is mobile performance and accessibility each ≥90 plus real install/offline tests. Check keyboard focus, announced errors and explanations, 200% zoom, 320 px layout, WCAG AA contrast and reduced motion manually.

**Real-phone checklist** — all results **UNVERIFIED** until recorded.

- [ ] Android Chrome and iOS Safari, in a tab and from Home Screen. Install first, open online and save in the intended context. [WebKit storage separation](https://webkit.org/blog/14487/webkit-features-in-safari-17-2/) can affect installed copies. Record model, OS, browser and app version.
- [ ] Use HTTPS, rear camera, portrait and landscape, photo picker, permission denial and retry. Check glare, slight blur, app background/resume and stopped camera indicator.
- [ ] Enable airplane mode with Wi-Fi off, relaunch both apps, open, answer, report, export and import through Downloads/Files. Verify storage denial or clearing and recovery from backup.
- [ ] Android → iPhone and iPhone → Android. Test static and animated transfers, each at least 4/5 successful within 30 s at normal indoor light, including 6 KiB animated. Try reduced brightness and oblique angle. Verify progress reset and fallback. Never claim a browser simulation proves camera performance.

## F. Top ten risks

| # | Failure and signal | Mitigation and response |
|---|---|---|
| 1 | Plausible but wrong AI answer or invalid JSON | Ground in source, validate, repair once, review all 25 answers against five pages. Display AI notice and local report action. |
| 2 | Glare, handwriting or bad OCR changes meaning | Preview and retake tips, explicit 422, compare transcriptions during eligible tests. Consider optional local OCR only after failures. |
| 3 | Terms prohibit live school use | Public mode has no provider key or live uploads. Verify eligibility per provider and audience before enabling any new host. |
| 4 | Free quota exhausted or slow generation | Inspect quota, reserve repair capacity, limit per IP, cancel at 25 s. Offer reviewed examples on 429/504 with an explicit switch. |
| 5 | Uploaded photos expose people or names | Team-owned pages only in demos. Warn before upload, strip metadata, restrict logs and disclose provider processing. No zero-retention promises. |
| 6 | Phone misses dense QR frames | Full-screen quiet zone, slower rate, fountain repair, visible progress. Switch to file after 30 s. |
| 7 | WASM fails under CSP or offline | Pin core, check notices, bundle and precache locally, smoke-test cold start. Keep static QR and file routes independent. |
| 8 | iOS loses camera permission or installed context differs | Use explicit start gesture, inline video, reacquire on resume, prime installed copy. Allow Files and picker. |
| 9 | IndexedDB quota or [eviction](https://webkit.org/blog/14403/updates-to-storage-policy/) removes work | Request persistence, catch write failures, show unsaved state, offer .psl backups. No recovery guarantee without export. |
| 10 | Malformed files or mixed QR frames exhaust memory or corrupt data | Limit declared lengths, frames, session time and inflation. Verify CRC, checksum and schema. Reset on inconsistency. Render plain text only. |

## G. Zero-budget deployment

1. Confirm [Vercel Hobby](https://vercel.com/legal/terms) personal/non-commercial eligibility and free limits. Use a personal repo and a stable HTTPS production origin. Build Vite with `npm ci` and `npm run build`, output `dist`. Keep `api/lesson.ts` at the root API path on Node. Review privacy settings and opt out of content training where offered. No paid upgrade or paid storage.
2. **Proposed settings** follow this table. Keep the production guard in the function even if the UI is bypassed. Unknown configuration fails closed.

| Scope | Values |
|---|---|
| Public preview and production | `VITE_DEMO_MODE=samples` for display, `LLM_PROVIDER=disabled` enforced server-side. No key. Reject POST with 503 before processing. Never trust a browser-supplied mode. |
| Eligible isolated developer session only | `VITE_DEMO_MODE=live`, `LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-3.8-flash` after availability check, `GEMINI_API_KEY` in ignored `.env.local`. Gemini remains the default supported cloud adapter. |
| Approved private local alternative | `VITE_DEMO_MODE=live`, `LLM_PROVIDER=ollama`, `LLM_MODEL=qwen3-vl:4b-instruct`. Fixed loopback endpoint on the development host. No API key, browser direct access or public tunnel. |

3. Commit placeholders only. No `VITE_` secrets, client imports of adapters, request-body logging, persistent sources, cookies or trackers. Scan built JS, maps, logs and Git history with a harmless sentinel before publishing. Revoke exposed keys. Use `Cache-Control: no-store` on API responses. Keep CSP same-origin, allow camera only on self, allow local worker and WASM compilation narrowly if required. Test production headers.
4. Limit JSON including base64 to 4 MiB client and server, count streamed bytes and handle non-JSON 413 from the [platform](https://vercel.com/docs/functions/limitations). Use direct Vercel [forwarded address](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for) or local socket. Ten-token bucket per IP, refill one/minute, expire idle keys, return 429 with retry guidance. This permits bursts and is instance-local. Move to shared free-tier KV/Redis only after approval before opening a live public endpoint.
5. On preview verify disabled endpoint, sample, precache, manifest, no unexpected origins and both transfers. Promote the tested build, repeat under production origin, warm both phones there. If broken, restore the previous deployment and check service-worker update plus database compatibility. Keep backup files off-device.

## H. Three-minute demo

**Prepare these three original textbook-style photos** from team-written, printed pages of 130–180 words each. Include five distinct facts and a labeled diagram. No people, personal notes or third-party scans. Photos and results **UNVERIFIED**. These are future fixtures.

| File | Content and answer to check |
|---|---|
| `ro-water.jpg` | Romanian, “Circuitul apei”. Cover evaporation, cooling, condensation, precipitation and collection. Check that cooling vapor forms droplets. |
| `en-plants.jpg` | English, “Photosynthesis”. Cover light, chlorophyll, water, carbon dioxide and oxygen. Check which gas leaves the leaf. |
| `fr-volcano.jpg` | French, “Les volcans”. Label magma, cheminée, cratère, lave and cendres. Check the term for magma at the surface. |

Add `ro-water-blur.jpg` with slight motion blur and `en-plants-angle.jpg` at a mild angle for the five-photo gate. Save reviewed sample lessons, exported backups and a recording of any verified live run. Keep both phones primed with B's library empty.

| Time | Show and say |
|---|---|
| 0:00–0:20 | “We compete in [actual division]. One student has a connection at school. How can the rest of the class study at home?” Show both phones and the page. |
| 0:20–0:50 | Show a verified private generation recording if permitted, labeled with adapter and measured time. Otherwise say “This is a prepared sample” and open the Romanian page and matching lesson. Never imply live generation from a sample. |
| 0:50–1:15 | Compare the summary and glossary to the page. Answer incorrectly and show the source-based explanation. Explain server validation and local storage. |
| 1:15–1:40 | Disable networks on both phones. Relaunch A and reopen the saved lesson. Show B's empty library. |
| 1:40–2:15 | Transfer the whole lesson by QR. Show decoding progress on B. Explain that repair frames tolerate missed scans. If animation fails, immediately use the backup file and state the switch. |
| 2:15–2:45 | On B answer the five questions, show score and local flag, reopen offline. Give measured lesson size and transfer time only if recorded. |
| 2:45–3:00 | “One connection prepared a lesson that another student could use offline.” State what AI did, what the team built and any remaining live-access limits. |

**Failure drill.** Internet down → launch installed copies and open the reviewed sample. Camera denied → choose file import using a pre-positioned .psl and identify it as a backup. If both phones fail, play a clearly labeled local recording. Explain any unproven feature. Follow [Cosmo Hacks submission rules](https://cosmohacks.devpost.com/) for the opening division, public repo and commit history, prior-work disclosure, credits and AI use. Verify registration and video access before the January 18, 2027, 4 pm CST deadline.

## I. Pitch differences

- [EduBridge Lite](https://devpost.com/software/edubridge-lite-fzr4ts) already describes offline heuristic study packs, quizzes, local storage and a PDF code linking back to the app. Show the complete portable quiz crossing devices with both networks off. Acknowledge our live generation needs a connected or local model host.
- [ExamBrain's creator](https://peerlist.io/nikkipan848) describes AI quizzes from PDFs, notes and photos. Further details on the [project page](https://peerlist.io/nikkipan848/project/exambrain) are **UNVERIFIED**. Show the second learner's experience, source-language choice and zero repeat generation on import.
- [Saberloop](https://github.com/vitorsilva/saberloop) already supports topic-based AI quizzes and offline use. Emphasize one shared source page, glossary, explanations and a measured offline exchange. Avoid exclusivity claims about competitors.

## J. Decisions before M1

The user approved all seven defaults and M1 implementation. Later approved optional M3.5 after M2 and M3. Stop for explicit approval before starting the next milestone.

| # | Decision | Recommended default |
|---|---|---|
| 1 | Who will use the public build? | Students and judges, including possible minors. Public samples only, with live generation disabled server-side. |
| 2 | Which host can run real photo tests? | Use eligible private Gemini only if confirmed. Otherwise approve local Ollama/Qwen on existing hardware. If neither works, report M1 blocked for real inference. |
| 3 | How should prior work and naming be handled? | Continue the partial project, document its history, keep PocketSchool configurable and retain .psl. Display rename approved; database, manifest ID and cache identifiers remain stable. |
| 4 | Which extra packages are approved? | Approve pinned `@raptorqr/core`, `@types/qrcode` and `i18next` only at their listed milestones. Recheck licenses before installing. |
| 5 | Which transfer contract wins over spec §10? | Adopt the checksummed envelope, static QR and RaptorQR path in §B. Treat file-only as incomplete QR delivery. |
| 6 | What should slip first? | Follow §D. Keep Wikipedia in M4, use English UI initially and en/ro/fr lesson selection from M1. |
| 7 | What replaces the retired PWA score? | Approve §E's install, offline, performance and accessibility gates. Require physical phone evidence before advertising animated QR. |

### Public release follow-up

- Public demo [PocketSchool on Vercel](https://pocketschool-eight.vercel.app/) and source [GitHub](https://github.com/andreastudor/PocketSchool). The Vercel production branch is master.
- Live Wikipedia preview returned Photosynthesis with CC BY-SA 4.0 attribution and revision 1390736525. A production Chrome session verified attribution and reopened flashcards offline at mobile and desktop widths.
- PDF.js reads selected digital pages in the browser. Scanned pages can render as images when a vision model is available. The PDF worker is part of the offline precache.
- Public AI remains blocked on account access, provider terms and live verification. Cloudflare text and optional image transcription are wired behind server-side configuration. Prepared lessons and offline study remain available.
- The release build uses Glob 15 for Workbox globbing. npm audit --omit=dev reported zero vulnerabilities after the scoped override.
