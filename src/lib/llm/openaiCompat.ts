import { z } from 'zod'
import { buildCompactLessonInstructions, buildLessonInstructions, buildTutorPrompt, buildUserLessonPrompt } from './prompts.js'
import { ApiError, type LLMProvider } from './provider.js'
import { logUpstreamFailure } from './upstreamStatus.js'

function jsonContract(image: boolean, flashcards: boolean, evidence: boolean) {
  return 'Return JSON fields: readable (boolean), title, summary, glossary [{term, definition}], '
    + 'questions [{prompt, options: [4 strings], correctIndex: 0..3, explanation'
    + (evidence ? ', optional evidence' : '') + '}]'
    + (flashcards ? ', flashcards [{front, back, optional explanation}]' : '')
    + (image ? ', sourceText (original-language transcription)' : '') + '.'
}

function compactResponseFormat(image: boolean, flashcards: boolean) {
  const text = { type: 'string' }
  const object = (properties: Record<string, unknown>, optional: string[] = []) => ({
    type: 'object',
    properties,
    required: Object.keys(properties).filter(key => !optional.includes(key)),
    additionalProperties: false,
  })
  const array = (items: unknown) => ({ type: 'array', items })
  return {
    type: 'json_schema',
    json_schema: object({
      readable: { type: 'boolean' },
      ...(image ? { sourceText: text } : {}),
      title: text,
      summary: text,
      glossary: array(object({ term: text, definition: text })),
      ...(flashcards ? { flashcards: array(object({ front: text, back: text })) } : {}),
      questions: array(object({
        prompt: text,
        options: array(text),
        correctIndex: { type: 'integer', enum: [0, 1, 2, 3] },
        explanation: text,
        ...(!image ? { evidence: text } : {}),
      }, ['evidence'])),
    }),
  }
}

const envelope = z.object({
  choices: z.array(z.object({
    message: z.object({ content: z.string() }),
  })).min(1),
})

/**
 * Optional OpenAI-compatible adapter (e.g. Cloudflare Workers AI Gemma 4, Groq free developer tier).
 * Disabled by default; requires explicit server-side configuration and terms eligibility review.
 */
export function openaiCompatProvider(endpoint: string, key?: string, model?: string, options?: { vision?: boolean, disableThinking?: boolean }): LLMProvider {
  const supportsVision = options?.vision === true
  const template = options?.disableThinking ? { chat_template_kwargs: { enable_thinking: false } } : {}
  return {
    supportsVision,
    supportsChat: true,
    async generateLesson({ sourceText, sourceKind, image, images, lessonLang, repair, repairIssues, signal }) {
      if (!key || !model || !/^@?[\w./:-]+$/.test(model)) throw new ApiError('service_unavailable')
      const pages = images?.length ? images : image ? [image] : []
      if (pages.length && !supportsVision) throw new ApiError('bad_request')
      const legacy = pages.length > 0 && sourceKind === undefined
      const isImage = pages.length > 0
      const compact = options?.disableThinking && (isImage || sourceKind === 'wikipedia')
      const pedagogical = compact
        ? buildCompactLessonInstructions(isImage, !legacy)
        : buildLessonInstructions({ isImage, includeFlashcards: !legacy, includeEvidence: !legacy })
      const instructions = pedagogical + '\n\n' + jsonContract(isImage, !legacy, !legacy && !(compact && isImage))
      const prompt = buildUserLessonPrompt(lessonLang, repair, repairIssues, !legacy)
      const content = pages.length
        ? [{ type: 'text', text: prompt }, ...pages.map(page => ({
            type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + page },
          }))]
        : prompt + '\n\nSOURCE DATA:\n' + (sourceText ?? '')
      const response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: compact ? (isImage ? 2000 : 1600) : (isImage ? 2800 : 2400),
          ...template,
          response_format: compact ? compactResponseFormat(isImage, !legacy) : { type: 'json_object' },
          messages: [
            { role: 'system', content: instructions },
            { role: 'user', content },
          ],
        }),
      })
      if (response.status === 429) throw new ApiError('rate_limited')
      if ([408, 504].includes(response.status)) throw new ApiError('upstream_timeout')
      if (!response.ok) {
        await logUpstreamFailure('lesson', response)
        throw new ApiError('service_unavailable')
      }
      try {
        const parsed = envelope.safeParse(await response.json())
        if (!parsed.success) return null
        const content = JSON.parse(parsed.data.choices[0].message.content) as Record<string, unknown>
        if (content.readable === false) return { error: 'unreadable_source' }
        const { readable: _r, ...rest } = content
        void _r
        return { ...rest, ...(sourceText ? { sourceText } : {}) }
      } catch (error) {
        if (error instanceof SyntaxError) return null
        throw error
      }
    },
    async chat(input) {
      if (!key || !model || !/^@?[\w./:-]+$/.test(model)) throw new ApiError('service_unavailable')
      const response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: input.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          max_tokens: 800,
          ...template,
          messages: [
            { role: 'system', content: buildTutorPrompt(input) },
            ...input.messages,
          ],
        }),
      })
      if (response.status === 429) throw new ApiError('rate_limited')
      if ([408, 504].includes(response.status)) throw new ApiError('upstream_timeout')
      if (!response.ok) {
        await logUpstreamFailure('chat', response)
        throw new ApiError('service_unavailable')
      }
      const parsed = envelope.safeParse(await response.json())
      if (!parsed.success || !parsed.data.choices[0].message.content.trim()) {
        throw new ApiError('service_unavailable')
      }
      return parsed.data.choices[0].message.content.trim().slice(0, 6_000)
    },
  }
}
