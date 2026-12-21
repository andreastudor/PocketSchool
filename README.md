# PocketDrop

PocketDrop prepares a lesson with a summary, glossary and five questions from a textbook page. The current milestone demonstrates the reader and quiz and runs private local AI generation on the development computer. Offline persistence and device-to-device transfer are planned for later milestones.

## Run M1

- `npm run dev` opens the sample experience. Three original, clearly labeled lessons in Romanian, English and French are available.
- `npm run dev:local` opens private photo generation at `http://127.0.0.1:5174`. Start Ollama first with the approved `qwen3-vl:4b-instruct` model installed. The app binds to loopback and sends the prepared JPEG only to the same computer. It does not store photos or source transcriptions.
- `npm run build` builds the public sample experience. The public serverless route rejects generation requests.

The generated content is an estimate based on the source page. Review the questions and answer key against the page before relying on them. The sample lessons were written for the project and are separate from AI generation.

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
