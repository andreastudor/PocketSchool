import { expect, it } from 'vitest'
import { samples } from '../../src/features/generate/samples'
import { advance, initial } from '../../src/features/quiz/state'

const { lesson } = samples[0]
it('locks the first pick and prevents skipping', () => {
  expect(advance(lesson, initial, 'next')).toBe(initial)
  const good = lesson.questions[0].correctIndex
  const once = advance(lesson, initial, good)
  expect(advance(lesson, once, good)).toBe(once)
  expect(advance(lesson, once, (good+1)%4)).toBe(once)
  expect(once.score).toBe(1)
})
it('counts only correct answers without mutating restart state', () => {
  let round = initial
  lesson.questions.forEach(({correctIndex}, i) => {
    round = advance(lesson, round, (correctIndex + i % 2) % 4)
    round = advance(lesson, round, 'next')
  })
  expect(round).toEqual({index: 5, score: 3})
  expect(initial).toEqual({index: 0, score: 0})
})
