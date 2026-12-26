import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Lesson } from '../../lib/schema'
import { recordFlashcardsComplete } from '../../lib/progress'
import { cardsFor, reviewCard, shuffleCards, startReview } from './state'

export function Flashcards({ lesson, back, askTutor }: { lesson: Lesson, back: () => void, askTutor?: (prompt?: string) => void }) {
  const { t } = useTranslation()
  const [review, setReview] = useState(() => startReview(cardsFor(lesson)))
  const recorded = useRef(false)
  const card = review.remaining[0]
  const flip = useRef<HTMLButtonElement>(null)
  const finished = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (card) {
      recorded.current = false
      flip.current?.focus({ preventScroll: true })
    } else {
      finished.current?.focus({ preventScroll: true })
      if (!recorded.current) {
        recorded.current = true
        recordFlashcardsComplete(lesson.id)
      }
    }
  }, [card?.id, review.round, card, lesson.id])

  const progressPercent = review.total ? Math.round((review.known / review.total) * 100) : 0
  const cardNumber = Math.min(review.total, review.known + 1)

  if (!card) return <section className="panel result">
    <h1 ref={finished} tabIndex={-1}>{t('flashcards.completeTitle')}</h1>
    <p lang={lesson.lang}>{lesson.title}</p>
    <strong>{review.known} / {review.total}</strong>
    <p>{t('flashcards.allKnown')}</p>
    <button className="primary" onClick={() => setReview(startReview(cardsFor(lesson)))}>{t('flashcards.reviewAllAgain')}</button>
    {askTutor && <button className="review-again flash-entry" onClick={() => askTutor()}>{t('tutor.askButton')}</button>}
    <button className="link" onClick={back}>{t('app.backToLesson')}</button>
  </section>

  return <section className="panel flashcards">
    <div className="tutor-header">
      <h1>{t('flashcards.title')}</h1>
      <div className="tutor-actions">
        <button className="link" onClick={() => setReview(prev => ({ ...prev, remaining: shuffleCards(prev.remaining), revealed: false }))}>
          {t('flashcards.shuffle')}
        </button>
        <button className="link" onClick={() => setReview(startReview(cardsFor(lesson)))}>
          {t('flashcards.restart')}
        </button>
      </div>
    </div>
    <p lang={lesson.lang}>{lesson.title}</p>
    <div className="progress" aria-hidden="true">
      <span className="active" style={{ flex: `0 0 ${progressPercent}%` }} />
      <span style={{ flex: 1 }} />
    </div>
    <p role="status" className="meta">
      {t('flashcards.cardOf', { current: cardNumber, total: review.total })} · {t('flashcards.status', { round: review.round, known: review.known, total: review.total, left: review.remaining.length })}
    </p>
    <button ref={flip} className="flip-card" onClick={() => setReview(prev => reviewCard(prev, 'flip'))}
      aria-pressed={review.revealed} aria-label={review.revealed ? t('flashcards.showQuestion') : t('flashcards.revealAnswer')}>
      <span className="card-side">{review.revealed ? t('flashcards.answerSide') : t('flashcards.questionSide')}</span>
      <span className="card-content" lang={lesson.lang}>{review.revealed ? card.back : card.front}</span>
      {review.revealed && card.explanation && <span className="card-explanation" lang={lesson.lang}>{card.explanation}</span>}
      <span className="card-hint">{review.revealed ? t('flashcards.tapQuestion') : t('flashcards.tapAnswer')}</span>
    </button>
    <div className="sr-only" aria-live="polite" lang={lesson.lang}>{review.revealed ? card.back + (card.explanation ? ' ' + card.explanation : '') : card.front}</div>
    <div className="review-actions">
      <button className="review-again" disabled={!review.revealed} onClick={() => setReview(prev => reviewCard(prev, 'again'))}>{t('flashcards.reviewAgain')}</button>
      <button className="primary" disabled={!review.revealed} onClick={() => setReview(prev => reviewCard(prev, 'known'))}>{t('flashcards.knewIt')}</button>
    </div>
    {askTutor && <button className="link" onClick={() => askTutor(card.front)}>{t('tutor.askCard')}</button>}
    <p className="meta">{t('flashcards.repeatNote')}</p>
  </section>
}
