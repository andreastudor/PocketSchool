import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../../app/Icon'
import type { Lesson } from '../../lib/schema'
import { advance, initial } from './state'
import { getFlags, setFlag } from '../../lib/db'
import { FuturePreview } from '../future/FuturePreview'

export function Quiz({ lesson, home }: { lesson: Lesson, home: () => void }) {
  const { t } = useTranslation()
  const [round, setRound] = useState(initial)
  const [flags, setFlags] = useState<string[]>([])
  const [flagError, setFlagError] = useState('')
  const [flagBusy, setFlagBusy] = useState(false)
  useEffect(() => {
    let active = true
    getFlags(lesson.id).then(value => { if (active) setFlags(value) }).catch(() => {
      if (active) setFlagError(t('quiz.loadReportsError'))
    })
    return () => { active = false }
  }, [lesson.id, t])
  const { index, picked, score } = round
  const question = lesson.questions[index]
  const count = lesson.questions.length
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [index])

  if (!question) return <section className="panel result">
    <img src="/study.svg" width="230" alt="" />
    <h1 tabIndex={-1} ref={heading}>{t('quiz.completeTitle')}</h1>
    <p lang={lesson.lang}>{lesson.title}</p>
    <strong>{score} / {count}</strong>
    <p>{score === count ? t('quiz.perfect') : t('quiz.reviewPrompt')}</p>
    <button className="primary" onClick={() => setRound(initial)}>{t('quiz.tryAgain')}</button>
    <button className="link" onClick={home}>{t('app.allLessons')}</button>
    {import.meta.env.VITE_GRADBUDDY_ENABLED === 'true' && <FuturePreview lesson={lesson} />}
  </section>

  const correct = picked === question.correctIndex
  const locked = picked !== undefined
  return <section className="panel quiz">
    <div className="meta"><span lang={lesson.lang}>{lesson.title}</span> · {t('quiz.questionProgress', { current: index + 1, total: count })}</div>
    <div className="progress" aria-hidden="true">{lesson.questions.map((q, i) =>
      <span className={i <= index ? 'active' : ''} key={q.id} />)}</div>
    <h1 tabIndex={-1} ref={heading} lang={lesson.lang}>{question.prompt}</h1>
    {question.options.map((option, i) => {
      const match = locked && i === question.correctIndex
      const wrong = !match && i === picked
      return <button key={i} className={`option ${match ? 'right' : wrong ? 'wrong' : ''}`}
        disabled={locked} onClick={() => setRound(prev => advance(lesson, prev, i))}>
        <b>{String.fromCharCode(65 + i)}</b><span lang={lesson.lang}>{option}</span>
        {(match || wrong) && <Icon name={match ? 'check' : 'cross'} />}
      </button>
    })}
    <div role="status">{locked && <div className="feedback">
      <strong>{correct ? t('quiz.correct') : <>{t('quiz.correctAnswer')} · <span lang={lesson.lang}>{question.options[question.correctIndex]}</span></>}</strong>
      <p lang={lesson.lang}>{question.explanation}</p>
    </div>}</div>
    {locked && <button className="primary" onClick={() => setRound(prev => advance(lesson, prev, 'next'))}>
      {index + 1 === count ? t('quiz.seeScore') : t('quiz.nextQuestion')} <Icon name="arrow" />
    </button>}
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
    {flagError && <p role="alert">{flagError}</p>}
  </section>
}
