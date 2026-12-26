import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../../app/Icon'
import type { Lesson } from '../../lib/schema'
import { advance, initial } from './state'
import { getFlags, setFlag } from '../../lib/db'
import { recordQuizProgress } from '../../lib/progress'
import { FuturePreview } from '../future/FuturePreview'

export function Quiz({ lesson, home, askTutor }: {
  lesson: Lesson
  home: () => void
  askTutor?: (opts: { activeQuiz: boolean, selectedPrompt?: string }) => void
}) {
  const { t } = useTranslation()
  const [subset, setSubset] = useState<Lesson['questions']>(lesson.questions)
  const [round, setRound] = useState(initial)
  const [missed, setMissed] = useState<string[]>([])
  const [flags, setFlags] = useState<string[]>([])
  const [flagError, setFlagError] = useState('')
  const [flagBusy, setFlagBusy] = useState(false)
  const recorded = useRef(false)

  useEffect(() => {
    let active = true
    getFlags(lesson.id).then(value => { if (active) setFlags(value) }).catch(() => {
      if (active) setFlagError(t('quiz.loadReportsError'))
    })
    return () => { active = false }
  }, [lesson.id, t])

  const activeLesson = { ...lesson, questions: subset }
  const { index, picked, score } = round
  const question = subset[index]
  const count = subset.length
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [index])

  useEffect(() => {
    if (!question && subset.length === lesson.questions.length && !recorded.current) {
      recorded.current = true
      recordQuizProgress(lesson.id, score, count)
    }
  }, [question, subset.length, lesson.questions.length, lesson.id, score, count])

  function restart(nextQuestions: Lesson['questions']) {
    recorded.current = false
    setSubset(nextQuestions)
    setMissed([])
    setRound(initial)
  }

  if (!question) {
    const missedQuestions = lesson.questions.filter(q => missed.includes(q.id))
    return <section className="panel result">
      <img src="/study.svg" width="230" alt="" />
      <h1 tabIndex={-1} ref={heading}>{t('quiz.completeTitle')}</h1>
      <p lang={lesson.lang}>{lesson.title}</p>
      <strong>{score} / {count}</strong>
      <p>{score === count ? t('quiz.perfect') : t('quiz.reviewPrompt')}</p>
      {missedQuestions.length > 0 && (
        <div className="missed-review">
          <h2>{t('quiz.reviewMissedTitle')}</h2>
          <ul lang={lesson.lang}>
            {missedQuestions.map(q => (
              <li key={q.id}>
                <strong>{q.prompt}</strong>
                <p>{t('quiz.correctAnswer')}: {q.options[q.correctIndex]}</p>
                <p>{q.explanation}</p>
              </li>
            ))}
          </ul>
          <button className="review-again flash-entry" onClick={() => restart(missedQuestions)}>
            {t('quiz.retryMissed', { count: missedQuestions.length })}
          </button>
        </div>
      )}
      <button className="primary" onClick={() => restart(lesson.questions)}>{t('quiz.tryAgain')}</button>
      {askTutor && <button className="review-again flash-entry" onClick={() => askTutor({ activeQuiz: false })}>{t('tutor.askButton')}</button>}
      <button className="link" onClick={home}>{t('app.allLessons')}</button>
      {import.meta.env.VITE_GRADBUDDY_ENABLED === 'true' && <FuturePreview lesson={lesson} />}
    </section>
  }

  const correct = picked === question.correctIndex
  const locked = picked !== undefined

  function pickOption(i: number) {
    if (locked) return
    if (i !== question.correctIndex) {
      setMissed(prev => prev.includes(question.id) ? prev : [...prev, question.id])
    }
    setRound(prev => advance(activeLesson, prev, i))
  }

  return <section className="panel quiz">
    <div className="meta"><span lang={lesson.lang}>{lesson.title}</span> · {t('quiz.questionProgress', { current: index + 1, total: count })}</div>
    <div className="progress" aria-hidden="true">{subset.map((q, i) =>
      <span className={i <= index ? 'active' : ''} key={q.id} />)}</div>
    <h1 tabIndex={-1} ref={heading} lang={lesson.lang}>{question.prompt}</h1>
    {question.options.map((option, i) => {
      const match = locked && i === question.correctIndex
      const wrong = !match && i === picked
      return <button key={i} className={`option ${match ? 'right' : wrong ? 'wrong' : ''}`}
        disabled={locked} onClick={() => pickOption(i)}>
        <b>{String.fromCharCode(65 + i)}</b><span lang={lesson.lang}>{option}</span>
        {(match || wrong) && <Icon name={match ? 'check' : 'cross'} />}
      </button>
    })}
    <div role="status">{locked && <div className="feedback">
      <strong>{correct ? t('quiz.correct') : <>{t('quiz.correctAnswer')} · <span lang={lesson.lang}>{question.options[question.correctIndex]}</span></>}</strong>
      <p lang={lesson.lang}>{question.explanation}</p>
    </div>}</div>
    {locked && <button className="primary" onClick={() => setRound(prev => advance(activeLesson, prev, 'next'))}>
      {index + 1 === count ? t('quiz.seeScore') : t('quiz.nextQuestion')} <Icon name="arrow" />
    </button>}
    <div className="tutor-actions">
      <button className="link report-question" disabled={flagBusy} aria-pressed={flags.includes(question.id)} onClick={async () => {
        const flagged = !flags.includes(question.id)
        setFlagBusy(true)
        setFlagError('')
        try {
          await setFlag(lesson.id, question.id, flagged)
          setFlags(prev => flagged ? [...prev, question.id] : prev.filter(id => id !== question.id))
        } catch { setFlagError(t('quiz.saveReportError')) }
        finally { setFlagBusy(false) }
      }}>{flags.includes(question.id) ? t('quiz.questionReported') : t('quiz.reportQuestion')}</button>
      {askTutor && <button className="link" onClick={() => askTutor({ activeQuiz: !locked, selectedPrompt: question.prompt })}>{t('tutor.askHint')}</button>}
    </div>
    {flagError && <p role="alert">{flagError}</p>}
  </section>
}
