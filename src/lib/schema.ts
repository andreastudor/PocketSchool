import { z } from 'zod'

export const maxBodySize = 4 * 1024 * 1024
export const languages = { en: 'English', ro: 'Română', fr: 'Français' }
export const language = z.enum(['en', 'ro', 'fr'])
export type Language = z.infer<typeof language>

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

// Only source-grounded content comes from the model. The server owns identifiers and metadata.
export const generationSchema = z.union([
  z.strictObject({ error: z.literal('unreadable_source') }),
  z.strictObject({
    ...content,
    sourceText: text.max(16000),
    questions: questions(question),
  }),
])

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
export type Lesson = z.infer<typeof lessonSchema>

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
  z.strictObject({ lesson: lessonSchema }),
  z.strictObject({ error: z.enum(Object.keys(errorStatus) as ErrorCode[]) }),
])
