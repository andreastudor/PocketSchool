# PocketSchool

[Open the public PocketSchool demo](https://pocketschool-eight.vercel.app/). It includes prepared lessons, offline study and transfer, digital PDF preview, and live Wikipedia preview. Live public generation and AI Tutor require a configured provider. See [AI_SETUP.md](AI_SETUP.md) for private local inference and cloud setup.

**One connected learner prepares a lesson. A classmate studies the whole quiz and flashcards offline.**

PocketSchool is an offline-first educational web app built for **Cosmo Hacks 2026** (*Tech for Student & Community Life*). It lets students study concise lessons with summaries, glossaries, quizzes, and flashcards offline, and transfer complete lessons between devices via `.psl` files or QR codes without internet.

## Architecture

- **Frontend:** Vite 8, React 18, strict TypeScript, Tailwind CSS 3, `react-i18next` / `i18next` (EN/RO/FR UI independent of lesson language), `vite-plugin-pwa` (Workbox `generateSW`), IndexedDB via `idb` (`databaseName = 'pocketschool'`).
- **Lesson & File Contract (backward-compatible v1 + additive v2):**
  - `Lesson v1` / `.psl v1` remain strictly preserved for image lessons.
  - Additive `Lesson v2` / `.psl v2` (`src/lib/schema.ts`, `src/features/transfer/codec.ts`) support `image`, `pdf`, `text`, `sample`, and `wikipedia` (preserving full CC BY-SA 4.0 attribution) plus custom `flashcards`. Both use canonical UTF-8 JSON, SHA-256 checksum, and bounded gzip (32 KiB compressed / 64 KiB inflated). Local reports and AI Tutor chats never export.
- **Unified Create & Study Workflow:** `CreateStudio` (`Photos` up to 4 with rotate/reorder, local digital `PDF` extraction with scanned/encrypted detection, `Paste text`, `Wikipedia`, `Samples`), `Flashcards` (shuffle, restart, progress bar, card counter, saved progress, tutor link), `Quiz` (missed-answer review, retry missed, hint link), and `Library` (search, source filter, sort, progress badges).
- **Optical Transfer:** Static QR (`qrcode` + `jsqr` / `BarcodeDetector`, `psl:1:` base64url up to 2,048 chars) and animated binary QR (`@raptorqr/core@0.1.1` + locally bundled, precached WASM modules).
- **Optional Server Endpoints (fail closed by default):**
  - `POST /api/lesson` — Supports legacy image v1 plus v2 (`image`, `pdf`, `text`, `wikipedia`). Uses local loopback Ollama (`qwen3-vl:4b-instruct`) in `npm run dev:local`, or optional server-side Groq (`LLM_PROVIDER=groq`, `GROQ_API_KEY`, text-only) once terms compliance is confirmed.
  - `POST /api/chat` — Contextual **AI Tutor** with active-quiz hint mode (never leaks quiz answers) and honest offline glossary fallback. Conversations remain in memory only.
  - `GET /api/wiki` — Allowlisted plain-text MediaWiki TextExtracts proxy (`en/ro/fr.wikipedia.org` only, bounded to 512 KiB response / 16,000 chars, CC BY-SA 4.0 attribution).
  - `GET /api/future` — Optional GradBuddy catalog proxy (`majors`, `colleges`, `programs` on `https://plan.gradbuddy.io`, Zod validation, 2 MiB cap, 8 s timeout, 30 req/min/IP limit, ETag cache up to 24 h). Defaults to `503` unless `GRADBUDDY_ENABLED=true`.

See also: [MVP_STATUS.md](MVP_STATUS.md) · [AI_SETUP.md](AI_SETUP.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [SUBMISSION.md](SUBMISSION.md) · [PLAN.md](PLAN.md)

## Run locally & environment variables

```sh
npm install
npm run dev        # Sample lessons, flashcards, library, .psl, QR, EN/RO/FR UI (no keys needed)
npm run build      # Production build (dist/) with Workbox service worker and WASM precache
npm run preview    # Preview built app with security headers from vercel.json
npm run dev:local  # Private loopback photo generation via local Ollama (qwen3-vl:4b-instruct)
```

See [`.env.example`](.env.example):
- `VITE_DEMO_MODE=samples` (`live` only for private loopback Ollama dev)
- `LLM_PROVIDER=disabled` (`ollama` only for private loopback dev)
- `LLM_MODEL=` (`qwen3-vl:4b-instruct` for private loopback dev)
- `VITE_GRADBUDDY_ENABLED=false` / `GRADBUDDY_ENABLED=false`
- `WIKIPEDIA_ENABLED=false`

## Judge testing guide (zero setup, no API key)

1. Open the app online once until the status bar shows **Ready offline** (or run `npm run build && npm run preview`).
2. Switch the top-right **Interface language** selector between `EN`, `RO`, and `FR` — the interface switches independently of the lesson language and persists offline.
3. Open any prepared sample lesson (**The water cycle**, **Photosynthesis**, **How volcanoes work**, **Circuitul apei**, or **Les volcans**), inspect the source passage, finish the 5-question quiz, and try **Study flashcards** (tap / Enter / Space to flip; missed cards repeat next round).
4. Open **My library** to download a `.psl` file, import it on another offline context/device, or test **Show QR code** / **Scan QR code**.
5. Expand **Preview a Wikipedia article** to inspect the bounded article preview UI and CC BY-SA 4.0 attribution (requires `WIKIPEDIA_ENABLED=true` and internet; live AI generation from Wikipedia is not simulated).
6. When `VITE_GRADBUDDY_ENABLED=true`, complete a quiz to see **Explore Your Future** with local field matches, optional US college catalog lookup (when `GRADBUDDY_ENABLED=true`), and preserved quiz score offline.

## Verification

```sh
npm run lint       # ESLint (--max-warnings 0)
npm run typecheck  # tsc --noEmit
npm test           # Vitest unit tests
npm run build      # Typecheck + Vite production build + PWA precache
npm run test:e2e   # Playwright E2E (set CHROMIUM_PATH if bundled browser is absent)
npm run test:local # Opt-in local Ollama photo suite
```

### Verified results (21 December 2026)

| Check | Result |
|---|---|
| `npm run lint` | **PASS** (0 errors, 0 warnings) |
| `npm run typecheck` | **PASS** |
| `npm test` | **PASS (135/135)** across 12 test files |
| `npm run build` | **PASS** — initial JS **`116.04 kB` gzip** (< 250 kB target); lazy chunks: `Wikipedia` `1.57 kB`, `ExploreFuture` `2.62 kB`, `raptor` `20.28 kB`, `QrTransfer` `57.38 kB` gzip; **28 precache entries / `3041.49 KiB`** including all 3 WASM assets |
| `npm run test:e2e` | **PASS (20/20)** in `41.1s` on local Chrome (`CHROMIUM_PATH`) |
| Offline static QR (2 isolated contexts) | **PASS** — `305 ms`, camera tracks stopped, sender reports excluded |
| Offline animated QR (`6170 bytes`, `39 frames`) | **PASS** — `10829 ms` with 10% drops, reversed order, and periodic duplicates |
| Wikipedia preview (mocked E2E + unit) | **PASS** — allowlist, bounds, 404/422/429/504, CC BY-SA 4.0 links, offline guard |
| UI localization EN/RO/FR | **PASS** — independent of lesson language, persisted offline, zero horizontal overflow across `320, 360, 390, 768, 1024, 1280 px` |
| GradBuddy (`Explore Your Future`) | **PASS (3/3 E2E + unit)** — optional catalog lookup, offline local suggestions, 503 fallback, disabled flag, preserved `5 / 5` score |
| M1 local Ollama (`qwen3-vl:4b-instruct`) | **5/5** digital pages (`8.52–13.00 s` capture-to-render after selection on RTX 5060 Ti 16 GB; see git history / earlier notes) |
| `npm audit --omit=dev` | **4 moderate** build-time findings in `glob` / `minimatch` via `workbox-build` (`vite-plugin-pwa`); none in browser or API runtime. Fixing with `--force` would downgrade `workbox-build` to `7.3.0` (breaking). |

## Dependencies & licenses

- Runtime: `react`, `react-dom` (MIT), `zod` (MIT), `idb` (ISC), `i18next`, `react-i18next` (MIT), `qrcode` (MIT), `jsqr` (Apache-2.0), `@raptorqr/core@0.1.1` (MIT; transitive WASM modules report MIT), `vite-plugin-pwa`, `workbox-build`, `workbox-window` (MIT).
- Dev/Test: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `vitest`, `eslint`, `typescript-eslint`, `@types/*` (MIT), `typescript`, `@playwright/test` (Apache-2.0).

## AI tools disclosure

- **Development assistance:** AI coding assistants (Codex and Antigravity / Gemini) were used to scaffold and iterate on code, schemas, tests, localization files, security checks, and documentation. All code, tests, builds, and visual checks were executed and verified locally.
- **In-app AI:** Public builds serve **pre-authored sample lessons only** (no API keys, no live AI generation, no fake simulation). Private local generation (`npm run dev:local`) uses `qwen3-vl:4b-instruct` locally through Ollama on the development PC.
- **GradBuddy:** Optional post-quiz career catalog integration (`GET /api/future`) uses public read-only catalog data from `https://plan.gradbuddy.io` when enabled. Live catalog smoke tests returned HTTP 200 in an earlier run; ongoing public free-access permission requires confirmation from GradBuddy.

## Known limitations & UNVERIFIED items

- **Physical devices (UNVERIFIED):** Android Chrome / iOS Safari installation, standalone storage separation, real airplane-mode relaunch, real-camera static/animated QR scanning (glare, brightness, angles), live SW update transition, and native OS share sheet have not been verified on physical phones.
- **M1 real camera captures (partial):** Only digital textbook illustrations and synthetic blur/angle variants were tested via local Ollama; real phone captures and minor answer-key wording precision issues remain open.
- **Wikipedia Lesson v1 limitation:** `Lesson v1` (`source: { kind: 'image' }`) and `.psl v1` (`z.strictObject`) cannot store Wikipedia attribution metadata (revision URL, contributors, license). To preserve backward compatibility, Wikipedia articles are previewed with full CC BY-SA 4.0 attribution and are **not** saved into `.psl v1` or run through fake AI generation. Persisting attributed Wikipedia lessons requires a future `Lesson v2` / `.psl v2` schema.
- **Lighthouse (UNVERIFIED):** Lighthouse CLI is not installed in this environment, so mobile performance/accessibility scores were not measured.
- **GradBuddy:** Public production access permission beyond hackathon testing remains **UNVERIFIED**. Only US college catalog lookups (`majors`, `colleges`, `programs`) are implemented; cost planning (`POST /v1/plan`) is not implemented.

## Demo video script (2:40 — Cosmo Hacks 2026)

- **0:00–0:15 — Intro & Division:** State team division (**Middle & High School** or **College+** — insert actual division). *"One student has internet at school. How does a classmate study the same lesson at home without Wi-Fi? Meet PocketSchool."*
- **0:15–0:45 — Honest Demo Path & Multilingual UI:** Show the app ready offline with no account or API key. Switch UI language (`EN` → `RO` → `FR`) independently of lesson language. Open **The water cycle** (clearly labeled as a prepared sample).
- **0:45–1:15 — Quiz, Flashcards & Optional GradBuddy:** Answer a question wrong to show the explanation, complete the quiz (`5 / 5`), and flip a flashcard with missed-card repetition. Briefly show **Explore Your Future** (optional GradBuddy catalog lookup, noting USD estimates and offline fallback).
- **1:15–1:40 — Offline Library & `.psl` File Transfer:** Turn off connectivity in browser/demo. Reopen from **My library**, download `.psl`, and import it into a second offline context (showing checksum validation and preserved local flags).
- **1:40–2:15 — Offline Static & Animated QR Transfer:** Show static QR transfer (`~300 ms` simulated offline) and animated RaptorQR reconstruction of a `6 KiB` lesson (`39 frames`) with frame loss/reordering, being explicit about simulated vs physical-phone status.
- **2:15–2:40 — Wikipedia Preview, Privacy & Wrap-Up:** Briefly show **Preview a Wikipedia article** with CC BY-SA 4.0 attribution and explain the strict v1 schema decision, server-side secret isolation, AI disclosure, and zero-budget architecture. Close with project impact.

See [PLAN.md](PLAN.md) for milestone tracking, architectural decisions, and risk mitigation.
