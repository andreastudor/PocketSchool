import { openaiCompatProvider } from './openaiCompat.js'
import type { LLMProvider } from './provider.js'

export function cloudflareProvider(account: string, token: string, model: string, vision: boolean): LLMProvider {
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/v1/chat/completions'
  const gemma = model.startsWith('@cf/google/gemma-4-')
  return {
    ...openaiCompatProvider(endpoint, token, model, { vision: vision && gemma, disableThinking: gemma }),
    lessonTimeoutMs: 42_000,
  }
}
