import { expect, it } from 'vitest'
import { cardsFor, reviewCard, startReview } from '../../src/features/flashcards/state'
import { demoSamples } from '../../src/features/generate/demoSamples'

it('derives glossary terms and exact quiz answers without modifying lesson data', () => {
  const {lesson} = demoSamples[0]
  const before = JSON.stringify(lesson)
  const cards = cardsFor(lesson)
  expect(cards.length).toBe(lesson.glossary.length + lesson.questions.length)
  expect(cards[0].back).toBe(lesson.glossary[0].definition)
  expect(cards.slice(lesson.glossary.length).map(card => card.back)).toEqual(lesson.questions.map(q => q.options[q.correctIndex]))
  expect(JSON.stringify(lesson)).toBe(before)
})

it('repeats only missed cards, ignores grading unrevealed cards, and finishes when all are known', () => {
  const cards = cardsFor(demoSamples[0].lesson)
  let state = startReview(cards)
  expect(reviewCard(state,'known')).toBe(state)
  for (let i=0;i<cards.length;i++) {
    state = reviewCard(state,'flip')
    state = reviewCard(state,i===1 || i===3 ? 'again' : 'known')
  }
  expect(state.remaining).toEqual([cards[1],cards[3]])
  expect(state.round).toBe(2)
  state = reviewCard(reviewCard(state,'flip'),'again')
  state = reviewCard(reviewCard(state,'flip'),'known')
  expect(state.remaining).toEqual([cards[1]])
  state = reviewCard(reviewCard(state,'flip'),'known')
  expect(state.remaining).toEqual([])
  expect(state.known).toBe(cards.length)
})
