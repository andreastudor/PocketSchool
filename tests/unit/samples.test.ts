import { expect, it } from 'vitest'
import { samples } from '../../src/features/generate/samples.js'
import { lessonSchema } from '../../src/lib/schema.js'
import { lessonId } from '../../src/server/identity.js'
import { demoSamples } from '../../src/features/generate/demoSamples'

it('provides three distinct original English demo lessons', () => {
  expect(demoSamples).toHaveLength(3)
  expect(new Set(demoSamples.map(s => s.lesson.id)).size).toBe(3)
  for (const {lesson,sourceText} of demoSamples) {
    expect(lesson.lang).toBe('en')
    expect(lessonSchema.parse(lesson)).toEqual(lesson)
    expect(lesson.id).toBe(lessonId(sourceText, 'en'))
  }
})

it('covers each demo page in its original language and order', () => {
  expect(samples.map(({ key, lesson }) => [key, lesson.lang])).toEqual([
    ['water', 'ro'], ['plants', 'en'], ['volcano', 'fr'],
  ])
})

it.each(samples)('matches the $key lesson to its printable page', ({ lesson, sourceText }) => {
  const words = sourceText.trim().split(/\s+/u).length
  expect(words).toBeGreaterThanOrEqual(130)
  expect(words).toBeLessThanOrEqual(180)
  expect(lesson.id).toBe(lessonId(sourceText, lesson.lang))
  expect(lessonSchema.parse(lesson)).toEqual(lesson)
  expect(Buffer.byteLength(JSON.stringify(lesson))).toBeLessThan(20_000)
})

it('preserves the reviewed answer keys when choices are reordered', () => {
  const answers = samples.map(({ lesson }) =>
    lesson.questions.map(({ options, correctIndex }) => options[correctIndex]))
  expect(answers).toEqual([
    ['Soarele', 'Vapori invizibili', 'Picături mici de apă', 'Ploaie și ninsoare', 'În râuri, lacuri și mări'],
    ['Roots → stem → leaf', 'Through the stomata', 'Absorbs light', 'Oxygen', 'Starch'],
    ['La cheminée', 'Le cratère', 'La lave', 'En refroidissant', 'De fragments de roche et de verre volcanique'],
  ])
})
