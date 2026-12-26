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
  type OutputMode,
} from '../lib/schema.js'
import { lessonId } from './identity.js'
import { createLimiter, isPreparedJpeg, readBody } from './limits.js'
import {
  alignWikipediaFlashcardQuestion,
  alignWikipediaDurationQuestion,
  balanceCorrectIndices,
  checkStudyPackQuality,
  countWords,
  detailedRepairHints,
  MIN_SOURCE_WORDS,
  separateRainAndSnow,
  stripInternalEvidence,
} from './quality.js'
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

export function createLessonHandler(provider?: LLMProvider, wikiFetcher: typeof fetch = fetch, wikipediaEnabled = true, diagnostics = false) {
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
    const timings: string[] = []
    const measure = (stage: string, start: number) => {
      if (diagnostics) timings.push(`${stage};dur=${Math.round(performance.now() - start)}`)
    }
    const finish = (response: Response) => {
      if (timings.length) response.headers.set('Server-Timing', timings.join(', '))
      return response
    }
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
      let outputs: OutputMode = 'pack'
      if ('outputs' in input && input.outputs) outputs = input.outputs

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
        const start = performance.now()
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
        } finally { measure('wiki', start) }
      }

      if (images?.length && provider.supportsVision === false) throw new ApiError('bad_request')
      // Reject obviously sparse text sources deterministically before spending an AI call or risking hallucination.
      if (sourceText && !images?.length && countWords(sourceText) < MIN_SOURCE_WORDS) {
        throw new ApiError('unreadable_source')
      }

      let repairIssues: string[] | undefined
      for (const repair of [false, true]) {
        signal.throwIfAborted()
        const start = performance.now()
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
            }).finally(() => measure(repair ? 'repair' : 'first', start))
        signal.throwIfAborted()
        const result = generationSchema.safeParse(raw)
        if (!result.success) {
          repairIssues = detailedRepairHints(result.error.issues, raw)
          if (diagnostics) console.info('Study pack schema rejected', { repair, sourceKind, issues: repairIssues })
          continue
        }
        if ('error' in result.data) throw new ApiError(result.data.error)
        const { sourceText: genText, questions: generatedQuestions, flashcards: generatedCards, ...content } = result.data
        const authoritativeSource = sourceText ?? genText
        const questions = sourceKind === 'wikipedia'
          ? generatedQuestions.map(alignWikipediaDurationQuestion)
          : generatedQuestions
        if (images?.length && lessonLang === 'ro') {
          content.summary = separateRainAndSnow(content.summary, authoritativeSource)
        }
        const flashcards = sourceKind === 'wikipedia'
          ? generatedCards?.map(card => alignWikipediaFlashcardQuestion(card, authoritativeSource))
          : generatedCards
        const quality = checkStudyPackQuality(
          { ...content, flashcards, questions },
          authoritativeSource,
          { isImage: Boolean(images?.length) },
        )
        if (quality.hardIssues.length || (!repair && quality.softIssues.length)) {
          repairIssues = [...quality.hardIssues, ...quality.softIssues].slice(0, 8)
          if (diagnostics) console.info('Study pack quality rejected', { repair, sourceKind, issues: repairIssues })
          continue
        }
        const publicQuestions = balanceCorrectIndices(stripInternalEvidence({ questions }).questions)
          .map((item, index) => ({ ...item, id: 'q' + (index + 1) }))
        const id = lessonId(authoritativeSource, lessonLang)

        if (isLegacy) {
          const validated = lessonSchema.safeParse({
            ...content,
            schemaVersion: 1,
            id,
            lang: lessonLang,
            source: { kind: 'image' },
            createdAt: new Date().toISOString(),
            questions: publicQuestions,
          })
          if (validated.success) return finish(reply({ lesson: validated.data }))
          repairIssues = detailedRepairHints(validated.error.issues, raw)
        } else {
          const validated = lessonV2Schema.safeParse({
            ...content,
            schemaVersion: 2,
            id,
            lang: lessonLang,
            source: sourceMeta,
            createdAt: new Date().toISOString(),
            questions: publicQuestions,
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
          if (validated.success) return finish(reply({ lesson: validated.data }))
          repairIssues = detailedRepairHints(validated.error.issues)
        }
      }
      throw new ApiError('invalid_model_output')
    } catch (error) {
      const code = signal.aborted ? 'upstream_timeout'
        : error instanceof ApiError ? error.code : 'service_unavailable'
      const response = reply({ error: code }, errorStatus[code])
      if (code === 'rate_limited') response.headers.set('Retry-After', '60')
      return finish(response)
    }
  }
}
