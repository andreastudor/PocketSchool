import { z } from 'zod'
import { buildLessonInstructions, buildTutorPrompt, buildUserLessonPrompt } from './prompts.js'
import { ApiError, type LLMProvider } from './provider.js'

export const ollamaModel = 'qwen3-vl:4b-instruct'

const text = { type: 'string' }
function record(properties: Record<string, unknown>) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false }
}
function list(items: unknown, minItems: number, maxItems = minItems) {
  return { type: 'array', minItems, maxItems, items }
}

const legacyQuestion = record({
  prompt: text, options: list(text, 4), correctIndex: { type: 'integer', enum: [0, 1, 2, 3] },
  explanation: text,
})
const packQuestion = record({
  prompt: text, options: list(text, 4), correctIndex: { type: 'integer', enum: [0, 1, 2, 3] },
  explanation: text, evidence: text,
})

// Constrain decoding locally. Zod and deterministic quality checks verify the actual result.
const legacyFormat = record({
  sourceText: text,
  readable: { type: 'boolean' },
  title: text,
  summary: text,
  glossary: list(record({ term: text, definition: text }), 0, 8),
  questions: list(legacyQuestion, 0, 5),
})

const imageFormat = record({
  sourceText: text,
  readable: { type: 'boolean' },
  title: text,
  summary: text,
  glossary: list(record({ term: text, definition: text }), 0, 8),
  flashcards: list(record({ front: text, back: text, explanation: text }), 0, 12),
  questions: list(packQuestion, 0, 5),
})

const textFormat = record({
  readable: { type: 'boolean' },
  title: text,
  summary: text,
  glossary: list(record({ term: text, definition: text }), 0, 8),
  flashcards: list(record({ front: text, back: text, explanation: text }), 0, 12),
  questions: list(packQuestion, 0, 5),
})

const envelope = z.object({
  done: z.literal(true),
  done_reason: z.literal('stop'),
  message: z.object({ content: z.string() }),
})

const readableContent = z.object({ readable: z.boolean() }).passthrough()

export function ollamaProvider(): LLMProvider {
  return {
    supportsVision: true,
    supportsChat: true,
    lessonTimeoutMs: 40_000,
    async generateLesson({ image, images, sourceText, sourceKind, lessonLang, repair, repairIssues, signal }) {
      const imgs = images?.length ? images : image ? [image] : []
      const legacy = imgs.length > 0 && sourceKind === undefined
      const instructions = buildLessonInstructions({
        isImage: imgs.length > 0,
        includeFlashcards: !legacy,
        includeEvidence: !legacy,
      })
      const promptText = buildUserLessonPrompt(lessonLang, repair, repairIssues, !legacy)
      const userMessage = imgs.length
        ? {
            role: 'user' as const,
            images: [...imgs],
            content: promptText,
          }
        : {
            role: 'user' as const,
            content: promptText + '\n\nSOURCE DATA:\n' + (sourceText ?? ''),
          }
      const response = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel, stream: false, keep_alive: '10m',
          format: legacy ? legacyFormat : imgs.length ? imageFormat : textFormat,
          options: { temperature: 0.2, num_ctx: 8192, num_predict: 2400 },
          messages: [
            { role: 'system', content: instructions },
            userMessage,
          ],
        }),
      })
      if (response.status === 429) throw new ApiError('rate_limited')
      if ([408, 504].includes(response.status)) throw new ApiError('upstream_timeout')
      if (!response.ok) throw new ApiError('service_unavailable')
      try {
        const parsed = envelope.safeParse(await response.json())
        if (!parsed.success) return null
        const content = readableContent.safeParse(JSON.parse(parsed.data.message.content))
        if (!content.success) return null
        const { readable, ...lesson } = content.data
        if (!readable) return { error: 'unreadable_source' }
        // For text/PDF/Wikipedia sources, attach the authoritative source text without making the model echo it back.
        if (!imgs.length && sourceText) {
          return { ...lesson, sourceText }
        }
        return lesson
      } catch (error) {
        if (error instanceof SyntaxError) return null
        throw error
      }
    },
    async chat(input) {
      const response = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        redirect: 'error',
        signal: input.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel,
          stream: false,
          options: { temperature: 0.4, num_ctx: 6144, num_predict: 900 },
          messages: [
            { role: 'system', content: buildTutorPrompt(input) },
            ...input.messages,
          ],
        }),
      })
      if (response.status === 429) throw new ApiError('rate_limited')
      if ([408, 504].includes(response.status)) throw new ApiError('upstream_timeout')
      if (!response.ok) throw new ApiError('service_unavailable')
      const parsed = envelope.safeParse(await response.json())
      if (!parsed.success || !parsed.data.message.content.trim()) throw new ApiError('service_unavailable')
      return parsed.data.message.content.trim().slice(0, 6_000)
    },
  }
}
