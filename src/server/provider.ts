import type { IncomingHttpHeaders } from 'node:http'
import { ollamaModel, ollamaProvider } from '../lib/llm/ollama.js'
import { openaiCompatProvider } from '../lib/llm/openaiCompat.js'
import { cloudflareProvider } from '../lib/llm/cloudflare.js'
import type { LLMProvider } from '../lib/llm/provider.js'

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions'

export function developmentProvider(mode: string, env: Record<string, string | undefined>): LLMProvider | undefined {
  if (mode === 'development' && env.VITE_DEMO_MODE === 'live' &&
    env.LLM_PROVIDER === 'ollama' && env.LLM_MODEL === ollamaModel) {
    return ollamaProvider()
  }
  if (env.LLM_PROVIDER === 'groq' && env.GROQ_API_KEY && env.LLM_MODEL) {
    return openaiCompatProvider(GROQ_CHAT_URL, env.GROQ_API_KEY, env.LLM_MODEL)
  }
}

export function serverProvider(env: Record<string, string | undefined>): LLMProvider | undefined {
  if (env.PUBLIC_AI_ENABLED !== 'true') return
  const account = env.CLOUDFLARE_ACCOUNT_ID
  if (env.LLM_PROVIDER === 'cloudflare' && account && /^[0-9a-f]{32}$/i.test(account) && env.CLOUDFLARE_AI_TOKEN && env.LLM_MODEL) {
    return cloudflareProvider(account, env.CLOUDFLARE_AI_TOKEN, env.LLM_MODEL, env.CLOUDFLARE_VISION_ENABLED === 'true')
  }
  if (env.LLM_PROVIDER === 'groq' && env.GROQ_API_KEY && env.LLM_MODEL) {
    return openaiCompatProvider(GROQ_CHAT_URL, env.GROQ_API_KEY, env.LLM_MODEL)
  }
}

// Require the browser and the server to be on this machine, at the same origin.
export function isPrivateRequest(address: string | undefined, headers: IncomingHttpHeaders, tls = false) {
  if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') return false
  const { host, origin } = headers
  if (!host || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) return false
  if (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin') return false
  return origin === (tls ? 'https://' : 'http://') + host
}

// Same-origin GET requests often omit the Origin header in Chromium/Safari.
export function isPrivateGetRequest(address: string | undefined, headers: IncomingHttpHeaders, tls = false) {
  if (address !== '127.0.0.1' && address !== '::1' && address !== '::ffff:127.0.0.1') return false
  const { host, origin } = headers
  if (!host || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) return false
  if (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin') return false
  return !origin || origin === (tls ? 'https://' : 'http://') + host
}
