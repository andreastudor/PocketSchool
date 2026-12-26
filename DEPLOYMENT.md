# PocketSchool — Deployment & Device QA

## Vercel Hobby (Zero Budget)

1. Push `master` to a **public GitHub repository** (verify no `.env` or secrets exist).
2. Connect the repository to **Vercel Hobby**:
   - Build command: `npm run build`
   - Output directory: `dist`
   - Serverless API routes: `api/lesson.ts`, `api/chat.ts`, `api/capabilities.ts`, `api/wiki.ts`, `api/future.ts`
3. Environment variables (safe defaults — all fail closed):
   - `VITE_DEMO_MODE=samples`
   - `PUBLIC_AI_ENABLED=false` and `LLM_PROVIDER=disabled`
   - `LLM_MODEL=`
   - `WIKIPEDIA_ENABLED=true` *(or `false` to hide live Wikipedia)*
   - `VITE_GRADBUDDY_ENABLED=false`
   - `GRADBUDDY_ENABLED=false`
   - See AI_SETUP.md for optional server-side configuration.
4. Verify security headers from `vercel.json` (CSP with `'wasm-unsafe-eval'`, `worker-src 'self'`, `Permissions-Policy: camera=(self)`, `no-referrer`, `nosniff`).
5. Open the deployed HTTPS URL on both demo phones until **Ready offline** appears.

## Physical Device QA Checklist (currently UNVERIFIED)

- [ ] **Android Chrome:** Open online → wait for *Ready offline* → Install app → enable airplane mode (Wi-Fi off) → cold relaunch → open library, flashcards, quiz, delete & reload.
- [ ] **iOS Safari:** Repeat in Safari tab **and** after *Add to Home Screen* (check storage separation).
- [ ] **Real camera QR (Android ↔ iPhone):** Test static QR (small `.psl`) and animated QR (`6 KiB`) at indoor lighting, slight angle, and lowered brightness. Record real transfer seconds.
- [ ] **Camera permission denial:** Confirm `.psl` import fallback stays usable.
- [ ] **OS Share sheet:** Test *Share file → Open share sheet* and import from Files/Downloads.
- [ ] **Service worker update:** Confirm update waits until active quiz/flashcard session ends.
- [ ] **Real textbook photos (local Ollama):** Capture physical printed pages with glare/angle and verify answer keys.
