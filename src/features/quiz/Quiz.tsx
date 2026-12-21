import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../app/Icon'
import type { Lesson } from '../../lib/schema'
import { advance, initial } from './state'
import { getFlags, setFlag } from '../../lib/db'
import { FuturePreview } from '../future/FuturePreview'

export function Quiz({ lesson, home }: { lesson: Lesson, home: () => void }) {
  const [round, setRound] = useState(initial)
  const [flags, setFlags] = useState<string[]>([])
  const [flagError, setFlagError] = useState('')
  const [flagBusy, setFlagBusy] = useState(false)
  useEffect(() => {
    let active = true
    getFlags(lesson.id).then(value => { if (active) setFlags(value) }).catch(() => {
      if (active) setFlagError('Saved reports could not be loaded.')
    })
    return () => { active = false }
  }, [lesson.id])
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
    <h1 tabIndex={-1} ref={heading}>Quiz complete</h1>
    <p lang={lesson.lang}>{lesson.title}</p>
    <strong>{score} / {count}</strong>
    <p>{score === count ? 'Every answer correct!' : 'Review the lesson or give it another try.'}</p>
    <button className="primary" onClick={() => setRound(initial)}>Try again</button>
    <button className="link" onClick={home}>All lessons</button>
    {import.meta.env.VITE_GRADBUDDY_ENABLED === 'true' && <FuturePreview lesson={lesson} />}
  </section>

  const correct = picked === question.correctIndex
  const locked = picked !== undefined
  return <section className="panel quiz">
    <div className="meta"><span lang={lesson.lang}>{lesson.title}</span> · Question {index + 1} of {count}</div>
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
      <strong>{correct ? 'Correct!' : <>Correct answer · <span lang={lesson.lang}>{question.options[question.correctIndex]}</span></>}</strong>
      <p lang={lesson.lang}>{question.explanation}</p>
    </div>}</div>
    {locked && <button className="primary" onClick={() => setRound(prev => advance(lesson, prev, 'next'))}>
      {index + 1 === count ? 'See score' : 'Next question'} <Icon name="arrow" />
    </button>}
    <button className="link report-question" disabled={flagBusy} aria-pressed={flags.includes(question.id)} onClick={async () => {
      const flagged = !flags.includes(question.id)
      setFlagBusy(true)
      setFlagError('')
      try {
        await setFlag(lesson.id, question.id, flagged)
        setFlags(prev => flagged ? [...prev, question.id] : prev.filter(id => id !== question.id))
      } catch { setFlagError('Could not save your report on this device.') }
      finally { setFlagBusy(false) }
    }}>{flags.includes(question.id) ? 'Question reported · Undo' : 'Report this question'}</button>
    {flagError && <p role="alert">{flagError}</p>}
  </section>
}
