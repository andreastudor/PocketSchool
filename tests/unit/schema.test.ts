import { describe, expect, it } from 'vitest'
import { generationSchema, lessonSchema, type Lesson } from '../../src/lib/schema.js'
import { lessonId } from '../../src/server/identity.js'

const words = (count: number) => Array(count).fill('water').join(' ')
const terms = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ term: 'Term ' + i, definition: 'Definition' }))
const questions = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    prompt: 'Question ' + i,
    options: ['Rain', 'Water vapor', 'Ice', 'Snow'] as [string, string, string, string],
    correctIndex: 0 as const,
    explanation: 'A reason grounded in the page.',
  }))

const content = { title: 'Water', summary: words(100), glossary: terms(5) }
const output = { ...content, sourceText: 'Water changes state.', questions: questions(5) }
const lesson: Lesson = {
  ...content,
  schemaVersion: 1,
  id: 'a'.repeat(64),
  lang: 'en',
  source: { kind: 'image' },
  createdAt: '2026-12-20T20:00:00.000Z',
  questions: output.questions.map((question, i) => ({ ...question, id: 'q' + (i + 1) })),
}

describe('Lesson v1', () => {
  it('accepts supported languages and trims text', () => {
    for (const lang of ['en', 'fr', 'ro']) {
      expect(lessonSchema.parse({ ...lesson, lang, title: ' Water  ' })).toEqual({ ...lesson, lang })
    }
  })

  it.each([
    { schemaVersion: 2 }, { id: 'a'.repeat(63) }, { id: 'g'.repeat(64) },
    { createdAt: '2026-02-30T12:00:00Z' }, { lang: 'de' }, { source: { kind: 'url' } },
    { title: '   ' }, { title: 'a'.repeat(101) }, { summary: words(79) }, { summary: words(151) },
    { glossary: terms(2) }, { glossary: terms(9) }, { sourceText: 'private' },
    { glossary: [{ term: ' ', definition: 'Definition' }, ...terms(3)] },
    { glossary: [{ term: 'Water', definition: ' ' }, ...terms(3)] },
  ])('rejects invalid lesson field %#', (fields) => {
    expect(lessonSchema.safeParse({ ...lesson, ...fields }).success).toBe(false)
  })

  it.each([[80, 3], [150, 8]])('accepts %i words and %i terms', (wordCount, termCount) => {
    expect(lessonSchema.safeParse({
      ...lesson, title: 'a'.repeat(100), summary: words(wordCount), glossary: terms(termCount),
    }).success).toBe(true)
  })

  it.each([4, 6])('rejects %i questions', count => {
    expect(generationSchema.safeParse({ ...output, questions: questions(count) }).success).toBe(false)
    const items = questions(count).map((question, i) => ({ ...question, id: String(i) }))
    expect(lessonSchema.safeParse({ ...lesson, questions: items }).success).toBe(false)
  })

  const withFirstQuestion = (fields: object) => ({
    ...lesson, questions: [{ ...lesson.questions[0], ...fields }, ...lesson.questions.slice(1)],
  })

  it.each([0, 1, 2, 3])('accepts option index %i', correctIndex => {
    expect(lessonSchema.safeParse(withFirstQuestion({ correctIndex })).success).toBe(true)
  })

  it.each([
    { id: ' ' }, { id: ' q2 ' }, { prompt: '' }, { prompt: ' QUESTION   1 ' },
    { options: ['A', 'B', 'C'] }, { options: ['A', 'B', 'C', 'D', 'E'] },
    { options: ['A', 'B', 'C', ' '] }, { options: ['Apă', 'B', 'C', ' APA\u0306 '] },
    { correctIndex: -1 }, { correctIndex: 4 }, { correctIndex: 1.5 },
    { explanation: '  ' }, { flagged: true },
  ])('rejects invalid question field %#', fields => {
    expect(lessonSchema.safeParse(withFirstQuestion(fields)).success).toBe(false)
  })
})

describe('Model output', () => {
  it('accepts grounded content or an explicit unreadable result', () => {
    expect(generationSchema.parse(output)).toEqual(output)
    expect(generationSchema.safeParse({ error: 'unreadable_source' }).success).toBe(true)
    expect(generationSchema.safeParse({ ...output, error: 'unreadable_source' }).success).toBe(false)
    expect(generationSchema.safeParse({ ...output, sourceText: '  ' }).success).toBe(false)
  })

  it.each([
    { id: lesson.id }, { createdAt: lesson.createdAt }, { lang: 'fr' },
    { source: lesson.source }, { schemaVersion: 1 },
  ])('rejects model-supplied metadata %#', fields => {
    expect(generationSchema.safeParse({ ...output, ...fields }).success).toBe(false)
  })

  it.each([{ id: 'q1' }, { flagged: true }])('rejects model-supplied question metadata %#', fields => {
    const items = [{ ...output.questions[0], ...fields }, ...output.questions.slice(1)]
    expect(generationSchema.safeParse({ ...output, questions: items }).success).toBe(false)
  })
})

describe('Lesson identity', () => {
  it('hashes NFC text, collapsed whitespace, LF and target language', () => {
    const expected = '394b8f8e30032d54b4f7c5256a3b3f134e9267ad6e0d692a65155017041d63f4'
    expect(lessonId('Apă și ploaie', 'ro')).toBe(expected)
    expect(lessonId('  Apa\u0306\r\nși\t  ploaie  ', 'ro')).toBe(expected)
    expect(lessonId('Apă și ploaie', 'fr')).not.toBe(expected)
    expect(lessonId('Apă și gheață', 'ro')).not.toBe(expected)
  })
})
