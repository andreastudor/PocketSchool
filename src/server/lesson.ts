import { z } from 'zod'
import { ApiError, type LLMProvider } from '../lib/llm/provider.js'
import { errorStatus, generationSchema, language, lessonSchema } from '../lib/schema.js'
import { lessonId } from './identity.js'
import { createLimiter, isPreparedJpeg, readBody } from './limits.js'

const inputSchema = z.strictObject({
  image: z.base64().refine(isPreparedJpeg),
  lessonLang: language,
})

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
}

const knownFields = new Set([
  'sourceText', 'title', 'summary', 'glossary', 'term', 'definition', 'questions',
  'prompt', 'options', 'correctIndex', 'explanation',
])

function repairHints(issues: readonly z.core.$ZodIssue[]): string[] {
  // Only schema field names and Zod's issue codes enter another model call.
  // Error messages and received values could contain source content.
  const flattened = issues.flatMap(issue => issue.code === 'invalid_union'
    ? repairHints(issue.errors.at(-1) ?? [])
    : [issue.path.map(part => typeof part === 'number' ? String(part)
      : typeof part === 'string' && knownFields.has(part) ? part : 'field')
      .join('.') + ' (' + issue.code + ')'])
  return [...new Set(flattened)].slice(0, 8)
}

export function createLessonHandler(provider?: LLMProvider) {
  const limit = createLimiter()
  return async function handle(request: Request, ip: string) {
    if (request.method !== 'POST') {
      const response = reply({ error: 'bad_request' }, 405)
      response.headers.set('Allow', 'POST')
      return response
    }
    if (!provider) return reply({ error: 'service_unavailable' }, 503)
    const timeout = AbortSignal.timeout(25_000)
    const signal = AbortSignal.any([timeout, request.signal])
    try {
      limit(ip)
      const input = inputSchema.safeParse(await readBody(request, signal))
      if (!input.success) throw new ApiError('bad_request')
      const { lessonLang } = input.data
      let repairIssues: string[] | undefined

      for (const repair of [false, true]) {
        signal.throwIfAborted()
        const raw = await provider.generateLesson({ ...input.data, repair, signal,
          ...(repair ? { repairIssues } : {}),
        })
        signal.throwIfAborted()
        const result = generationSchema.safeParse(raw)
        if (!result.success) {
          repairIssues = repairHints(result.error.issues)
          continue
        }
        if ('error' in result.data) throw new ApiError(result.data.error)
        const { sourceText, questions, ...content } = result.data
        const validated = lessonSchema.safeParse({
          ...content,
          schemaVersion: 1,
          id: lessonId(sourceText, lessonLang),
          lang: lessonLang,
          source: { kind: 'image' },
          createdAt: new Date().toISOString(),
          questions: questions.map((item, index) => ({ ...item, id: 'q' + (index + 1) })),
        })
        if (validated.success) return reply({ lesson: validated.data })
        repairIssues = repairHints(validated.error.issues)
      }
      throw new ApiError('invalid_model_output')
    } catch (error) {
      const code = signal.aborted ? 'upstream_timeout'
        : error instanceof ApiError ? error.code : 'service_unavailable'
      const response = reply({ error: code }, errorStatus[code])
      if (code === 'rate_limited') response.headers.set('Retry-After', '60')
      return response
    }
  }
}
