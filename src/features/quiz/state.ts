import type { Lesson } from '../../lib/schema'

export type Round = { index: number, picked?: number, score: number }
export const initial: Round = { index: 0, score: 0 }

export function advance(lesson: Lesson, round: Round, action: number | 'next'): Round {
  const { index, picked, score } = round
  const question = lesson.questions[index]
  if (!question) return round
  if (action === 'next') return picked === undefined ? round : { index: index + 1, score }
  if (picked !== undefined || !question.options[action]) return round
  return { index, picked: action, score: score + Number(action === question.correctIndex) }
}
