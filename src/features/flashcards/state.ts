import type { Lesson } from '../../lib/schema'

export type Card = { id: string, front: string, back: string, explanation?: string }
export function cardsFor(lesson: Lesson): Card[] {
  if (lesson.schemaVersion === 2 && lesson.flashcards?.length) {
    return lesson.flashcards.map(card => ({
      id: card.id, front: card.front, back: card.back,
      ...(card.explanation ? { explanation: card.explanation } : {}),
    }))
  }
  return [
    ...lesson.glossary.map((item, index) => ({ id: 'term-' + index, front: item.term, back: item.definition })),
    ...lesson.questions.map(question => ({
      id: 'question-' + question.id, front: question.prompt, back: question.options[question.correctIndex], explanation: question.explanation,
    })),
  ]
}

export function shuffleCards<T>(items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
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
