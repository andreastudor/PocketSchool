import { ApiError, type LLMProvider } from '../lib/llm/provider.js'
import { chatRequestSchema } from '../lib/chat.js'
import { createLimiter, readBody } from './limits.js'

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
}

export function createChatHandler(provider?: LLMProvider) {
  const limit = createLimiter()
  return async function handle(request: Request, ip: string) {
    if (request.method !== 'POST') {
      const response = reply({ error: 'bad_request' }, 405)
      response.headers.set('Allow', 'POST')
      return response
    }
    if (!provider?.chat) return reply({ error: 'service_unavailable' }, 503)
    const timeout = AbortSignal.timeout(30_000)
    const signal = AbortSignal.any([timeout, request.signal])
    try {
      limit(ip)
      const parsed = chatRequestSchema.safeParse(await readBody(request, signal))
      if (!parsed.success) throw new ApiError('bad_request')
      const text = await provider.chat({ ...parsed.data, signal })
      return reply({ reply: text })
    } catch (error) {
      const code = signal.aborted ? 'upstream_timeout'
        : error instanceof ApiError ? error.code : 'service_unavailable'
      const status = code === 'bad_request' ? 400
        : code === 'rate_limited' ? 429
          : code === 'upstream_timeout' ? 504 : 503
      const response = reply({ error: code }, status)
      if (code === 'rate_limited') response.headers.set('Retry-After', '60')
      return response
    }
  }
}
