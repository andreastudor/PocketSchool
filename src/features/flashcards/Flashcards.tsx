import { useEffect, useRef, useState } from 'react'
import type { Lesson } from '../../lib/schema'
import { cardsFor, reviewCard, startReview } from './state'

export function Flashcards({ lesson, back }: { lesson: Lesson, back: () => void }) {
  const [review, setReview] = useState(() => startReview(cardsFor(lesson)))
  const card = review.remaining[0]
  const flip = useRef<HTMLButtonElement>(null)
  const finished = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (card) flip.current?.focus({preventScroll:true})
    else finished.current?.focus({preventScroll:true})
  }, [card?.id, review.round, card])

  if (!card) return <section className="panel result">
    <h1 ref={finished} tabIndex={-1}>Review complete</h1>
    <p lang={lesson.lang}>{lesson.title}</p>
    <strong>{review.known} / {review.total}</strong>
    <p>Every card is now marked as known.</p>
    <button className="primary" onClick={() => setReview(startReview(cardsFor(lesson)))}>Review all cards again</button>
    <button className="link" onClick={back}>Back to lesson</button>
  </section>

  return <section className="panel flashcards">
    <h1>Flashcards</h1>
    <p lang={lesson.lang}>{lesson.title}</p>
    <p role="status" className="meta">Round {review.round} · {review.known} of {review.total} known · {review.remaining.length} left this round</p>
    <button ref={flip} className="flip-card" onClick={() => setReview(prev => reviewCard(prev,'flip'))}
      aria-pressed={review.revealed} aria-label={review.revealed ? 'Show question' : 'Reveal answer'}>
      <span className="card-side">{review.revealed ? 'Answer' : 'Question'}</span>
      <span className="card-content" lang={lesson.lang}>{review.revealed ? card.back : card.front}</span>
      {review.revealed && card.explanation && <span className="card-explanation" lang={lesson.lang}>{card.explanation}</span>}
      <span className="card-hint">{review.revealed ? 'Tap to see the question' : 'Tap to reveal the answer'}</span>
    </button>
    <div className="sr-only" aria-live="polite" lang={lesson.lang}>{review.revealed ? card.back + (card.explanation ? ' ' + card.explanation : '') : card.front}</div>
    <div className="review-actions">
      <button className="review-again" disabled={!review.revealed} onClick={() => setReview(prev => reviewCard(prev,'again'))}>Review again</button>
      <button className="primary" disabled={!review.revealed} onClick={() => setReview(prev => reviewCard(prev,'known'))}>I knew it</button>
    </div>
    <p className="meta">Cards marked for review repeat after this round.</p>
  </section>
}
