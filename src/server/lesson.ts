import { z } from 'zod'
import { ApiError, type LLMProvider } from '../lib/llm/provider.js'
import {
  errorStatus,
  generationSchema,
  language,
  lessonSchema,
  lessonV2Schema,
  maxImagesPerRequest,
  maxTextSourceLength,
  outputMode,
  type LessonSourceV2,
} from '../lib/schema.js'
import { lessonId } from './identity.js'
import { createLimiter, isPreparedJpeg, readBody } from './limits.js'
import { fetchWikiArticle, WikiError } from './wiki.js'

const legacyImageInput = z.strictObject({
  image: z.base64().refine(isPreparedJpeg),
  lessonLang: language,
})

const v2ImageInput = z.strictObject({
  source: z.literal('image'),
  images: z.array(z.base64().refine(isPreparedJpeg)).min(1).max(maxImagesPerRequest),
  lessonLang: language,
  outputs: outputMode.optional(),
})

const v2TextInput = z.strictObject({
  source: z.literal('text'),
  text: z.string().trim().min(100).max(maxTextSourceLength),
  lessonLang: language,
  outputs: outputMode.optional(),
})

const v2PdfInput = z.strictObject({
  source: z.literal('pdf'),
  text: z.string().trim().min(100).max(maxTextSourceLength).optional(),
  images: z.array(z.base64().refine(isPreparedJpeg)).min(1).max(maxImagesPerRequest).optional(),
  fileName: z.string().trim().min(1).max(180),
  pageRange: z.string().trim().min(1).max(60).optional(),
  pageCount: z.number().int().min(1).max(500).optional(),
  lessonLang: language,
  outputs: outputMode.optional(),
}).refine(input => Boolean(input.text) !== Boolean(input.images))

const v2WikiInput = z.strictObject({
  source: z.literal('wikipedia'),
  query: z.string().trim().min(1).max(300),
  wikiLang: language,
  lessonLang: language,
  outputs: outputMode.optional(),
})

const inputSchema = z.union([
  legacyImageInput,
  v2ImageInput,
  v2TextInput,
  v2PdfInput,
  v2WikiInput,
])

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
}

const knownFields = new Set([
  'sourceText', 'title', 'summary', 'glossary', 'term', 'definition', 'questions',
  'prompt', 'options', 'correctIndex', 'explanation', 'flashcards', 'front', 'back',
])

function repairHints(issues: readonly z.core.$ZodIssue[]): string[] {
  const flattened = issues.flatMap(issue => issue.code === 'invalid_union'
    ? repairHints(issue.errors.at(-1) ?? [])
    : [issue.path.map(part => typeof part === 'number' ? String(part)
      : typeof part === 'string' && knownFields.has(part) ? part : 'field')
      .join('.') + ' (' + issue.code + ')'])
  return [...new Set(flattened)].slice(0, 8)
}

export function createLessonHandler(provider?: LLMProvider, wikiFetcher: typeof fetch = fetch, wikipediaEnabled = true) {
  const limit = createLimiter()
  return async function handle(request: Request, ip: string) {
    if (request.method !== 'POST') {
      const response = reply({ error: 'bad_request' }, 405)
      response.headers.set('Allow', 'POST')
      return response
    }
    if (!provider) return reply({ error: 'service_unavailable' }, 503)
    const timeout = AbortSignal.timeout(provider.lessonTimeoutMs ?? 25_000)
    const signal = AbortSignal.any([timeout, request.signal])
    try {
      limit(ip)
      const parsed = inputSchema.safeParse(await readBody(request, signal))
      if (!parsed.success) throw new ApiError('bad_request')
      const input = parsed.data
      const lessonLang = input.lessonLang

      // Resolve source authoritatively on the server.
      let isLegacy = false
      let images: readonly string[] | undefined
      let sourceText: string | undefined
      let sourceKind: 'image' | 'pdf' | 'text' | 'wikipedia' = 'image'
      let sourceMeta: LessonSourceV2 = { kind: 'image' }
      let outputs = 'pack' as const
      if ('outputs' in input && input.outputs) outputs = input.outputs as 'pack'

      if ('image' in input) {
        isLegacy = true
        images = [input.image]
        sourceKind = 'image'
        sourceMeta = { kind: 'image', pageCount: 1 }
      } else if (input.source === 'image') {
        images = input.images
        sourceKind = 'image'
        sourceMeta = { kind: 'image', pageCount: input.images.length }
      } else if (input.source === 'text') {
        sourceText = input.text
        sourceKind = 'text'
        sourceMeta = { kind: 'text' }
      } else if (input.source === 'pdf') {
        sourceText = input.text
        images = input.images
        sourceKind = 'pdf'
        sourceMeta = {
          kind: 'pdf',
          fileName: input.fileName,
          ...(input.pageRange ? { pageRange: input.pageRange } : {}),
          ...(input.pageCount ? { pageCount: input.pageCount } : {}),
        }
      } else if (input.source === 'wikipedia') {
        if (!wikipediaEnabled) throw new ApiError('service_unavailable')
        try {
          const wiki = await fetchWikiArticle(input.query, input.wikiLang, { fetcher: wikiFetcher, signal })
          sourceText = wiki.extract
          sourceKind = 'wikipedia'
          sourceMeta = {
            kind: 'wikipedia',
            title: wiki.title,
            lang: wiki.lang,
            ...wiki.attribution,
          }
        } catch (err) {
          if (err instanceof WikiError) {
            if (err.code === 'too_short' || err.code === 'disambiguation') throw new ApiError('unreadable_source')
            if (err.code === 'rate_limited') throw new ApiError('rate_limited')
            throw new ApiError('bad_request')
          }
          throw new ApiError('service_unavailable')
        }
      }

      if (images?.length && provider.supportsVision === false) throw new ApiError('bad_request')

      let repairIssues: string[] | undefined
      for (const repair of [false, true]) {
        signal.throwIfAborted()
        const raw = await provider.generateLesson(isLegacy
          ? { image: images![0], lessonLang, repair, signal, ...(repair ? { repairIssues } : {}) }
          : {
              ...(images ? { image: images[0], images } : {}),
              ...(sourceText ? { sourceText } : {}),
              sourceKind,
              lessonLang,
              outputs,
              repair,
              signal,
              ...(repair ? { repairIssues } : {}),
            })
        signal.throwIfAborted()
        const result = generationSchema.safeParse(raw)
        if (!result.success) {
          repairIssues = repairHints(result.error.issues)
          continue
        }
        if ('error' in result.data) throw new ApiError(result.data.error)
        const { sourceText: genText, questions, flashcards, ...content } = result.data
        const authoritativeSource = sourceText ?? genText
        const id = lessonId(authoritativeSource, lessonLang)
        const baseQuestions = questions.map((item, index) => ({ ...item, id: 'q' + (index + 1) }))

        if (isLegacy) {
          const validated = lessonSchema.safeParse({
            ...content,
            schemaVersion: 1,
            id,
            lang: lessonLang,
            source: { kind: 'image' },
            createdAt: new Date().toISOString(),
            questions: baseQuestions,
          })
          if (validated.success) return reply({ lesson: validated.data })
          repairIssues = repairHints(validated.error.issues)
        } else {
          const validated = lessonV2Schema.safeParse({
            ...content,
            schemaVersion: 2,
            id,
            lang: lessonLang,
            source: sourceMeta,
            createdAt: new Date().toISOString(),
            questions: baseQuestions,
            ...(flashcards?.length
              ? {
                  flashcards: flashcards.map((card, index) => ({
                    id: 'fc' + (index + 1),
                    front: card.front,
                    back: card.back,
                    ...(card.explanation ? { explanation: card.explanation } : {}),
                  })),
                }
              : {}),
          })
          if (validated.success) return reply({ lesson: validated.data })
          repairIssues = repairHints(validated.error.issues)
        }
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
