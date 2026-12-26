# PocketSchool — AI Setup Guide

## 1. Local AI (verified working on this PC)

- **Runtime:** Ollama `0.40.26` at `http://127.0.0.1:11434`
- **Model:** `qwen3-vl:4b-instruct` (3.3 GB) — supports **images, text, PDF-derived text, Wikipedia-derived text, flashcards, quizzes, and AI Tutor chat**
- **Hardware verified:** RTX 5060 Ti 16 GB VRAM, 31.6 GB RAM

Create `.env.local` (ignored by Git):

```env
VITE_DEMO_MODE=live
LLM_PROVIDER=ollama
LLM_MODEL=qwen3-vl:4b-instruct
WIKIPEDIA_ENABLED=true
```

Then run:

```sh
npm run dev:local
```

Open `http://127.0.0.1:5174`. All requests stay on loopback; never expose Ollama publicly through a tunnel.

## 2. Optional public AI when developer PC is switched off

| Provider | Free tier / CC | EU / Romania / Minors | Vision | Structured JSON | Decision |
|---|---|---|---|---|---|
| **Google Gemini** | Free tier available | Terms require 18+ commercial/dev use; EEA/UK/CH requires paid; minors prohibited | Yes | Yes | **NOT eligible** for free public minor-facing deployment |
| **Groq** | Free tier, no credit card (~30 RPM, ~8K TPM, daily caps) | Non-consumer developer agreement; US hosting (no EU endpoint); no training by contract | Text models (non-vision) | Yes (`json_object`) | Adapter implemented (`src/lib/llm/openaiCompat.ts`), **disabled by default** pending owner eligibility check & `GROQ_API_KEY` |
| **Cerebras** | $5 trial credit requires verified payment method | US-hosted standard developer terms | No | Yes | **Not configured** (requires payment method) |

To enable Groq for **text / PDF / Wikipedia generation and AI Tutor** on a server (e.g. Vercel) after confirming terms compliance:

```env
LLM_PROVIDER=groq
LLM_MODEL=llama-3.3-70b-versatile
GROQ_API_KEY=<server-side-only-secret>
WIKIPEDIA_ENABLED=true
```

Never prefix API keys with `VITE_`. Image understanding requires a vision-capable provider or local Ollama.

## 3. When no AI provider is configured

Public builds fail closed (`503` on `/api/lesson` and `/api/chat`):
- Prepared sample lessons, quizzes, flashcards, library, `.psl` v1/v2, and QR transfer work **100% offline**.
- PDF text extraction and Wikipedia preview (if `WIKIPEDIA_ENABLED=true`) work without an LLM key.
- AI Tutor honestly shows an unavailable/offline notice alongside the lesson's local glossary.

## Cloud inference on PocketSchool

The Vercel UI reads capabilities from its same-origin API. Public inference is opt-in. The local Ollama command remains independent.

Cloudflare Workers AI is a candidate for text, digital PDF and Wikipedia generation and the tutor. Use a Workers Free account without paid upgrades. Review provider and model terms, allowed audience and data handling before public activation. Set these Production variables in Vercel and redeploy.

- PUBLIC_AI_ENABLED=true
- LLM_PROVIDER=cloudflare
- LLM_MODEL=@cf/meta/llama-3.1-8b-instruct
- CLOUDFLARE_ACCOUNT_ID from the Cloudflare dashboard
- CLOUDFLARE_AI_TOKEN as a sensitive value scoped to Workers AI
- WIKIPEDIA_ENABLED=true for Wikipedia preview and generation

Provider credentials stay on Vercel. Verify a real tutor follow-up and generation from a real digital PDF and Wikipedia after activation. For photos and scanned PDF pages, set CLOUDFLARE_VISION_ENABLED=true only after confirming the Workers Free model availability and Moondream terms. The server calls Moondream for transcription, then sends the text to the lesson model. Images also work through private Ollama. The cloud calls are covered by test doubles and still need live verification.
