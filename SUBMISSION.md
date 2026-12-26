# PocketSchool — Cosmo Hacks 2026 Submission Package

- **Theme:** Tech for Student & Community Life
- **Deadline:** January 18, 2027, 4:00 PM CST (build window started December 19, 2026, 10:00 AM CST)
- **Division:** *(Insert exact division: Middle & High School OR College+)*
- **Repository:** [GitHub](https://github.com/andreastudor/PocketSchool)
- **Live demo:** [PocketSchool](https://pocketschool-eight.vercel.app/) *(2–3 minutes, public YouTube / Google Drive link — script below is 2:40)*
- **Optional Sponsor Track:** GradBuddy Prize Track ($200 Best Overall / $100 Best High School) — *see eligibility & permission note below*

## Devpost project description

### Inspiration
Millions of students share a single reliable internet connection at school, then return home with weak or zero connectivity. We wanted a lightweight web app where **one connected learner prepares a lesson, and a classmate receives and studies the entire lesson, quiz, and flashcards offline**—no accounts, no cloud database, no subscription fees.

### What it does
- **Offline-first study lessons:** Pre-authored sample lessons in English (**The water cycle**, **Photosynthesis**, **How volcanoes work**), Romanian (**Circuitul apei**), and French (**Les volcans**), each with a summary, glossary, 5-question source-grounded quiz, and keyboard/touch flashcards (missed cards repeat next round).
- **Local library (IndexedDB + PWA):** Saves lessons atomically on-device via `idb`, detects duplicates by SHA-256 content hash, supports local question reporting (flags never leave the device), and cold-reopens offline via Workbox service worker.
- **Offline device-to-device transfer (`.psl` + QR):**
  - `.psl` v1/v2 file export/import (canonical UTF-8 JSON, SHA-256 integrity checksum, native gzip capped at 32 KiB compressed / 64 KiB inflated) with native OS share sheet support where available.
  - Static QR (`psl:1:` base64url up to 2,048 chars) via `qrcode` + `jsqr` / `BarcodeDetector`.
  - Animated binary QR via `@raptorqr/core@0.1.1` with locally bundled, offline-precached WASM modules to tolerate missed frames, reordering, and duplicates.
- **Multilingual UI (`EN / RO / FR`):** Powered by `react-i18next` and `i18next`, selectable independently of lesson language, persisted locally, and bundled offline.
- **Wikipedia to lesson:** An allowlisted Wikipedia proxy fetches a bounded extract. Generated Lesson v2 packs retain attribution and can be saved and transferred as .psl v2.
- **Explore Your Future (optional GradBuddy integration):** Post-quiz exploration backed by read-only GradBuddy public catalog routes (`GET /v1/majors`, `GET /v1/colleges`, `GET /v1/colleges/{unit_id}/majors`) behind feature flags (`VITE_GRADBUDDY_ENABLED` / `GRADBUDDY_ENABLED`). Shows local topic-to-CIP matches offline, USD first-year earnings estimates when online, and always preserves the quiz score. **`POST /v1/plan` (cost planning) is not implemented.**
- **Live generator and AI Tutor:** Gemma 4 on Cloudflare Workers AI Free generates study packs from supported sources and answers follow-up questions. PDF.js extracts digital PDF text in the browser. The public demo uses a server-side credential and needs no judge account. Local Ollama is available for development.

### How we built it
Vite 8, React 18, strict TypeScript, Tailwind CSS 3, Zod 4, `idb`, `vite-plugin-pwa` (Workbox `generateSW`), `react-i18next`, `i18next`, `qrcode`, `jsqr`, `@raptorqr/core@0.1.1`, Vitest, and Playwright. Zero paid services, zero accounts, zero tracking.

### Challenges we ran into
- **Keeping AI generation safe & zero-budget:** The application keeps API credentials on the server, labels prepared samples, and keeps saved study packs usable offline when live generation is unavailable. The public AI quota is limited.
- **Square QR rendering & binary RaptorQ dispatch:** CSS aspect-ratio distortion clipped dense QR codes inside modal dialogs, and `jsQR` returns empty UTF-8 text on raw binary RaptorQ frames. Fixing responsive square framing and routing non-`psl:` QR detections to ZXing restored reliable offline reconstruction.
- **Strict v1 schema compatibility:** Preserving `Lesson v1` and `.psl v1` prevented stuffing Wikipedia attribution into `source: { kind: 'image' }`, so v2 stores and transfers attribution while v1 imports remain supported.
- **WASM offline under strict CSP:** Bundling all three WASM modules locally and precaching them in Workbox under `'wasm-unsafe-eval'` kept offline QR working without external CDNs.

### GradBuddy track status & honest note
- **Implemented:** `GET /api/future` serverless proxy for `majors`, `colleges`, and `programs` on `https://plan.gradbuddy.io` (Zod validation, 2 MiB streaming cap, 8 s timeout, 30 req/min/IP rate limit, ETag caching up to 24 h), plus lazy-loaded `ExploreFuture` UI (`2.55 kB` gzip) and local multilingual topic-to-CIP matching.
- **Not implemented:** `POST /v1/plan` (tuition/cost/loan planning).
- **Eligibility & permission:** GradBuddy track requires integrating the GradBuddy API; live catalog smoke checks returned HTTP 200 previously. Ongoing permission for free public production use beyond hackathon testing has **not** yet been confirmed by GradBuddy (`GRADBUDDY_ENABLED` defaults to `false`).

### AI tools disclosure
AI coding assistants (Codex and Antigravity / Gemini) were used to design, implement, localize, test, audit, and document PocketSchool. The public demo uses Cloudflare Workers AI with Gemma 4. Private development uses Ollama. Generated answers can contain errors, and prepared samples are clearly labeled.

### Demo fallback procedures
- **GradBuddy API unavailable / offline:** Local CIP field suggestions stay visible and the quiz score remains intact; explicitly state live catalog is offline/disabled.
- **Camera permission denied:** Immediately switch to **Import lesson (`.psl`)** with a pre-downloaded lesson file.
- **Animated QR scan fails on real phone:** Switch to static QR (for small lessons) or `.psl` file import and state the fallback honestly.
- **No internet connection:** Relaunch installed/cached app (**Ready offline**), open saved samples/library, complete quiz and flashcards, and transfer via QR or `.psl`.

### Physical device QA checklist (manual — currently UNVERIFIED)
- [ ] **Android Chrome:** Open HTTPS URL online until *Ready offline*, install to Home Screen, enable airplane mode (Wi-Fi off), cold relaunch, open sample, complete quiz, flag a question, delete & reload.
- [ ] **iOS Safari:** Same flow in Safari tab **and** after *Add to Home Screen* (check WebKit storage separation).
- [ ] **Rear camera QR (Android ↔ iPhone):** Test static QR (small lesson) and animated QR (`6 KiB`) at normal indoor light, oblique angle, and reduced brightness; record real transfer times and fallback behavior.
- [ ] **Camera permission denial:** Deny camera and confirm `.psl` file import fallback works cleanly.
- [ ] **Native OS share sheet:** Export `.psl` via *Share file → Open share sheet* and re-import via Downloads/Files.
- [ ] **M1 real phone photos (optional local demo):** Capture real printed pages (with glare/slight angle) against local Ollama `qwen3-vl:4b-instruct` and verify answer keys.
- [ ] **SW update prompt:** Verify *Update app* waits until active quiz/flashcard session finishes.

### Deployment instructions (Vercel Hobby, zero budget)
1. Push `master` to a **public GitHub repository** (confirm clean history; no `.env` or secrets).
2. Import into Vercel Hobby (Node serverless runtime, build: `npm run build`, output: `dist`).
3. For a new installation, use the sample-only defaults below. The existing public deployment is already configured for Cloudflare Workers AI and Wikipedia. See [AI_SETUP.md](AI_SETUP.md) for private configuration of those features.
   - `VITE_DEMO_MODE=samples`
   - `LLM_PROVIDER=disabled`
   - `VITE_GRADBUDDY_ENABLED=false` (set `true` only if you want GradBuddy preview UI enabled)
   - `GRADBUDDY_ENABLED=false` (set `true` only after confirming public GradBuddy access permission)
   - `WIKIPEDIA_ENABLED=false` (set `true` to enable live `/api/wiki` preview proxy)
4. Verify headers from `vercel.json` (CSP, `no-referrer`, `Permissions-Policy: camera=(self)`, `nosniff`), check the configured AI capabilities and *Ready offline*, and warm both demo phones on the deployed HTTPS origin.

### Prior work disclosure to complete with your team

The first repository commit on December 21, 2026 imported the existing M1/M2 workspace. Its Git timestamp does not establish when every file was first written. State which parts, if any, existed before the official build window and which were built during Cosmo Hacks. The public commit history records the subsequent flashcards, library, offline transfer, localization, expanded generation, and release work.
