# PocketSchool

PocketSchool prepares a lesson with a summary, glossary and five questions from a textbook page. The current build supports the reader, quiz and offline local library, plus private local AI generation on the development computer.

## Run locally

- `npm run dev` opens the sample experience. Try three prepared English lessons, alongside the existing Romanian and French lessons, without Ollama, an account or a key.
- `npm run dev:local` opens private photo generation at `http://127.0.0.1:5174`. Start Ollama first with the approved `qwen3-vl:4b-instruct` model installed. The app binds to loopback and sends the prepared JPEG only to the same computer. It does not store photos or source transcriptions.
- `npm run build` builds the public sample experience. The public serverless route rejects generation requests.

The generated content is an estimate based on the source page. Review the questions and answer key against the page before relying on them. The sample lessons were written for the project and are separate from AI generation.

Open any lesson and choose **Study flashcards** to review glossary definitions and quiz answers. Flip with a tap, Enter or Space, then mark the card known or review it again. Only missed cards repeat in the following round. Review sessions work offline and stay in memory while studying.

The version 1 `.psl` file codec uses native gzip streams and Web Crypto with strict Lesson v1 validation, canonical JSON, SHA-256 and 32 KiB compressed / 64 KiB inflated limits. Local flags are separate from the portable lesson. No new dependency was installed.

To exchange a lesson, open **My library** and download its .psl file. Open the receiving app (previously loaded until Ready offline), go to **My library → Import lesson**, and select the file. Where file sharing is supported, choose Share file then Open share sheet. A duplicate import keeps the saved lesson and local reports. The checksum detects corruption, while actual source accuracy must still be reviewed.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run test:local
```

The E2E suite uses a Chromium installation from Playwright (or an executable specified with `CHROMIUM_PATH`). The regular E2E suite uses controlled mock API responses. The opt-in local suite calls the running Ollama service and saves generated lessons for review in `test-results/`. Its inputs are original illustrated digital pages and synthetic blur/angle variants. They are not yet physical camera captures. It checks JSON validity and quiz behavior; factual quality requires comparison with the source.

### M1 evidence (21 December 2026)

Hardware measured on the development PC: AMD Ryzen 5 7500F, 32 GB RAM, NVIDIA RTX 5060 Ti 16 GB, Ollama 0.40.25. Both Qwen variants are installed. The Thinking alias exhausted 2,400 tokens in roughly 23 seconds without a JSON answer in a direct diagnostic and failed the earlier five-case browser suite. The explicit Instruct variant, fixed JSON object with a readability discriminator, and targeted Zod repair hints restored generation. The original 25-second server timeout remains.

| Digital input | Final live browser capture-to-render after selection | Valid lesson and completed quiz |
|---|---:|---|
| Romanian water page | 13.00 s | Yes |
| English plants page | 8.79 s | Yes |
| French volcano page | 9.95 s | Yes |
| Romanian water, synthetic blur | 11.88 s | Yes |
| English plants, synthetic angle | 8.52 s | Yes |

Two consecutive final-stage browser runs completed 5/5 cases. The last run took 57.1 s including browser/setup and interaction overhead. Timings start at Generate lesson and end when the reader becomes visible, after client image preparation. These are local results from five digital inputs; the 4G p95 target and physical-device tests remain unverified. Review of the final 25 keys found a question about stomata with two plausible answers, and minor repetitive wording, Romanian spelling and French magma/lava precision issues. Structured validation cannot guarantee factual or pedagogical quality. The real AI work was performed locally; public samples remain pre-authored.

See [PLAN.md](PLAN.md) for milestones, decisions, risks and attribution.

### M2 and file-transfer evidence (21 December 2026)

Desktop Chrome baseline reproduced 84/84 unit and 8/8 E2E tests. After the approved judge demo, flashcards and tasks 3a–3b, the final checks passed: lint, typecheck, 92/92 unit, build and 12/12 E2E. The tests use the real browser service worker and `context.setOffline(true)`. Two isolated contexts exchanged a real 977-byte .psl download offline, completed the received quiz, and confirmed sender reports were excluded and receiver reports preserved on re-import. Invalid input was rejected without replacing the saved lesson. Native OS sharing was exercised through a mock only. Desktop layouts at 360×800 and 1280×800 were visually inspected.

M1 remains partial for physical camera captures and answer-key quality. Physical Android/iOS installation, airplane mode relaunch, storage separation, service-worker update transition and native file share remain unverified.

### M3 optical transfer & M3.5 Explore Your Future (21 December 2026)

- Static and animated QR transfer use `qrcode`, `jsqr`, and pinned `@raptorqr/core@0.1.1` with locally bundled and Workbox-precached WASM modules (`raptorqr_raptorq_wasm_bg`, `zxing_writer`, `zxing_reader`) under CSP (`'wasm-unsafe-eval'`, `worker-src 'self'`, `camera=(self)`).
- Fixed responsive square QR rendering (`src/features/transfer/qr.css`) and binary RaptorQ frame dispatch to ZXing (`src/features/transfer/QrTransfer.tsx`).
- Verified in isolated offline desktop Chrome contexts (`CHROMIUM_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"`): static QR transferred in `264 ms` with camera tracks stopped and sender reports excluded; camera denial preserved `.psl` fallback; animated QR reconstructed `6170 bytes` (`39 frames`) in `10834 ms` with simulated frame loss (10%), reversed order, and duplicates.
- **M3.5 Explore Your Future** (GradBuddy) is gated by `VITE_GRADBUDDY_ENABLED` and `GRADBUDDY_ENABLED` (server defaults to disabled / 503). Only allowlisted public GET catalog lookups (`majors`, `colleges`, `programs`) go to `https://plan.gradbuddy.io` with Zod validation, bounded streaming reads, 8 s timeout, rate limiting, and ETag caching. Quiz scores remain preserved offline and on API errors.
- Final checks: `npm run lint` (0 errors/warnings), `npm run typecheck`, `npm test` (**119/119**), `npm run build` (**86.52 kB** gzip initial JS, **26** precache entries / **2947.54 KiB**), and `npm run test:e2e` (**18/18** in `39.5s`). Visual checks at `360×800` and `1280×800` confirmed clean square QR codes, complete quiet zones, and harmonious Explore Your Future layout with zero horizontal overflow.

**Still UNVERIFIED:** physical-phone static and animated QR camera scanning (brightness/angle), real Android/iOS PWA installation and airplane-mode relaunch, real OS share sheet, ongoing public GradBuddy free-access permission, and M1 physical camera captures. M4 has not been started.
