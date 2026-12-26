import { z } from 'zod'

export const maxBodySize = 4 * 1024 * 1024
export const maxTextSourceLength = 16_000
export const maxImagesPerRequest = 4
export const languages = { en: 'English', ro: 'Română', fr: 'Français' }
export const language = z.enum(['en', 'ro', 'fr'])
export type Language = z.infer<typeof language>

export const outputMode = z.enum(['pack', 'lesson', 'summary', 'flashcards', 'quiz'])
export type OutputMode = z.infer<typeof outputMode>

const text = z.string().trim().min(1)
const option = text.max(400)
const comparisonKey = (value: string) => value.normalize('NFC').replace(/\s+/gu, ' ').toLowerCase()
const question = z.strictObject({
  prompt: text.max(500),
  options: z.tuple([option, option, option, option]).refine(
    values => new Set(values.map(comparisonKey)).size === 4,
    'Use four distinct options',
  ),
  correctIndex: z.literal([0, 1, 2, 3]),
  explanation: text.max(900),
})
// Internal-only evidence snippet allowed from the model and stripped before saving/returning public Lesson v1/v2 or .psl.
const generatedQuestion = question.extend({
  evidence: text.max(300).optional(),
})
const content = {
  title: text.max(100),
  summary: text.max(3000).refine(value => {
    const count = value.split(/\s+/u).length
    return count >= 80 && count <= 150
  }, 'Write 80 to 150 words'),
  glossary: z.array(z.strictObject({ term: text.max(120), definition: text.max(600) })).min(3).max(8),
}
const questions = <T extends z.ZodType<{ prompt: string }>>(item: T) =>
  z.array(item).length(5).refine(items =>
    new Set(items.map(item => comparisonKey(item.prompt))).size === 5, 'Use distinct questions')

export const flashcardSchema = z.strictObject({
  id: text.max(40),
  front: text.max(300),
  back: text.max(600),
  explanation: text.max(900).optional(),
})
export type Flashcard = z.infer<typeof flashcardSchema>

export const lessonSourceV2Schema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('image'), pageCount: z.number().int().min(1).max(maxImagesPerRequest).optional() }),
  z.strictObject({
    kind: z.literal('pdf'),
    fileName: text.max(180),
    pageRange: text.max(60).optional(),
    pageCount: z.number().int().min(1).max(500).optional(),
  }),
  z.strictObject({ kind: z.literal('text') }),
  z.strictObject({ kind: z.literal('sample'), key: text.max(40).optional() }),
  z.strictObject({
    kind: z.literal('wikipedia'),
    title: text.max(300),
    lang: language,
    sourceUrl: z.string().url().refine(v => /^https:\/\/(?:en|ro|fr)\.wikipedia\.org\/wiki\//.test(v), 'Allowlisted Wikipedia URL required'),
    revisionId: z.number().int().positive().nullable(),
    revisionUrl: z.string().url().refine(v => /^https:\/\/(?:en|ro|fr)\.wikipedia\.org\//.test(v), 'Allowlisted Wikipedia revision URL required'),
    contributorsUrl: z.string().url().refine(v => /^https:\/\/(?:en|ro|fr)\.wikipedia\.org\//.test(v), 'Allowlisted Wikipedia history URL required'),
    licenseName: z.literal('CC BY-SA 4.0'),
    licenseUrl: z.literal('https://creativecommons.org/licenses/by-sa/4.0/'),
    adaptationNotice: text.max(300),
  }),
])
export type LessonSourceV2 = z.infer<typeof lessonSourceV2Schema>

// Only source-grounded content comes from the model. The server owns identifiers and metadata.
export const generationSchema = z.union([
  z.strictObject({ error: z.literal('unreadable_source') }),
  z.strictObject({
    ...content,
    sourceText: text.max(maxTextSourceLength),
    questions: questions(generatedQuestion),
    flashcards: z.array(z.strictObject({
      front: text.max(300),
      back: text.max(600),
      explanation: text.max(900).optional(),
    })).min(3).max(16).optional(),
  }),
])

// Lesson v1 remains strictly unchanged for backward compatibility.
export const lessonSchema = z.strictObject({
  ...content,
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-f0-9]{64}$/),
  lang: language,
  source: z.strictObject({ kind: z.literal('image') }),
  createdAt: z.iso.datetime(),
  questions: questions(question.extend({ id: text })).refine(
    items => new Set(items.map(item => item.id)).size === 5, 'Use unique question IDs',
  ),
})
export type LessonV1 = z.infer<typeof lessonSchema>

// Additive Lesson v2 supports PDF, text, Wikipedia (with CC BY-SA 4.0 attribution), sample, and custom flashcards.
export const lessonV2Schema = z.strictObject({
  ...content,
  schemaVersion: z.literal(2),
  id: z.string().regex(/^[a-f0-9]{64}$/),
  lang: language,
  source: lessonSourceV2Schema,
  createdAt: z.iso.datetime(),
  questions: questions(question.extend({ id: text })).refine(
    items => new Set(items.map(item => item.id)).size === 5, 'Use unique question IDs',
  ),
  flashcards: z.array(flashcardSchema).min(3).max(16).optional(),
})
export type LessonV2 = z.infer<typeof lessonV2Schema>

export const anyLessonSchema = z.discriminatedUnion('schemaVersion', [lessonSchema, lessonV2Schema])
export type Lesson = z.infer<typeof anyLessonSchema>

export const errorStatus = {
  bad_request: 400,
  image_too_large: 413,
  unreadable_source: 422,
  rate_limited: 429,
  invalid_model_output: 502,
  upstream_timeout: 504,
  service_unavailable: 503,
} as const
export type ErrorCode = keyof typeof errorStatus
export const responseSchema = z.union([
  z.strictObject({ lesson: anyLessonSchema }),
  z.strictObject({ error: z.enum(Object.keys(errorStatus) as ErrorCode[]) }),
])
