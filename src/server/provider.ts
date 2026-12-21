import type { IncomingHttpHeaders } from 'node:http'
import { ollamaModel, ollamaProvider } from '../lib/llm/ollama.js'

export function developmentProvider(mode: string, env: Record<string, string | undefined>) {
  if (mode === 'development' && env.VITE_DEMO_MODE === 'live' &&
    env.LLM_PROVIDER === 'ollama' && env.LLM_MODEL === ollamaModel) {
    return ollamaProvider()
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
