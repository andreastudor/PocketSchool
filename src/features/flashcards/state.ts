import type { Lesson } from '../../lib/schema'

export type Card = { id: string, front: string, back: string, explanation?: string }
export function cardsFor(lesson: Lesson): Card[] {
  return [
    ...lesson.glossary.map((item, index) => ({ id: 'term-' + index, front: item.term, back: item.definition })),
    ...lesson.questions.map(question => ({
      id: 'question-' + question.id, front: question.prompt, back: question.options[question.correctIndex], explanation: question.explanation,
    })),
  ]
}

export type Review = { remaining: Card[], missed: Card[], round: number, total: number, known: number, revealed: boolean }
export function startReview(cards: Card[]): Review {
  return { remaining: cards, missed: [], round: 1, total: cards.length, known: 0, revealed: false }
}

export function reviewCard(state: Review, action: 'flip' | 'known' | 'again'): Review {
  const [current, ...remaining] = state.remaining
  if (!current) return state
  if (action === 'flip') return { ...state, revealed: !state.revealed }
  if (!state.revealed) return state
  const missed = action === 'again' ? [...state.missed, current] : state.missed
  const known = state.known + Number(action === 'known')
  if (!remaining.length && missed.length) return {
    ...state, remaining: missed, missed: [], round: state.round + 1, known, revealed: false,
  }
  return { ...state, remaining, missed, known, revealed: false }
}
