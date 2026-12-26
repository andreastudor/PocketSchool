import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { chatResponseSchema, MAX_CHAT_MESSAGES, type ChatContext, type ChatMessage } from '../../lib/chat'
import { language, languages, type Language, type Lesson } from '../../lib/schema'
import './tutor.css'

interface Props {
  lesson?: Lesson
  activeQuiz?: boolean
  selectedPrompt?: string
  online: boolean
  chatAvailable: boolean
  cloudAi: boolean
  onClose?: () => void
}

function buildContext(lesson: Lesson | undefined, activeQuiz?: boolean, selectedPrompt?: string): ChatContext | undefined {
  if (!lesson) return undefined
  return {
    title: lesson.title,
    summary: lesson.summary,
    glossary: lesson.glossary.slice(0, 8),
    ...(activeQuiz ? { activeQuiz: true } : {}),
    ...(selectedPrompt ? { selectedPrompt: selectedPrompt.slice(0, 500) } : {}),
    sourceKind: lesson.source.kind,
  }
}

export default function Tutor({ lesson, activeQuiz, selectedPrompt, online, chatAvailable, cloudAi, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const uiLang = (language.safeParse(i18n.language).success ? i18n.language : 'en') as Language
  const [replyLang, setReplyLang] = useState<Language>(lesson?.lang ?? uiLang)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [lastFailed, setLastFailed] = useState<ChatMessage[]>()
  const controllerRef = useRef<AbortController>()
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => () => controllerRef.current?.abort(), [])
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages.length, loading])

  const quickActions = activeQuiz
    ? [
        t('tutor.quickHint'),
        t('tutor.quickSimple'),
        t('tutor.quickStepByStep'),
      ]
    : [
        t('tutor.quickSimple'),
        t('tutor.quickExample'),
        t('tutor.quickQuizMe'),
        t('tutor.quickWrong'),
        t('tutor.quickStepByStep'),
        t('tutor.quickSummarize'),
      ]

  const canSendLive = online && chatAvailable

  async function send(history: ChatMessage[]) {
    if (!canSendLive || loading) return
    const bounded = history.slice(-MAX_CHAT_MESSAGES)
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setLoading(true)
    setError('')
    setLastFailed(undefined)
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
        body: JSON.stringify({
          messages: bounded,
          lang: replyLang,
          context: buildContext(lesson, activeQuiz, selectedPrompt),
        }),
      })
      const parsed = chatResponseSchema.safeParse(await response.json().catch(() => null))
      if (controller.signal.aborted) return
      if (!parsed.success || 'error' in parsed.data) {
        const code = parsed.success && 'error' in parsed.data ? parsed.data.error : 'service_unavailable'
        setError(t(`tutor.errors.${code}`))
        setLastFailed(bounded)
        return
      }
      setMessages([...bounded, { role: 'assistant', content: parsed.data.reply }])
    } catch {
      if (!controller.signal.aborted) {
        setError(t('tutor.errors.service_unavailable'))
        setLastFailed(bounded)
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function submitText(text: string) {
    const clean = text.trim()
    if (!clean || loading) return
    const next: ChatMessage[] = [...messages, { role: 'user', content: clean }]
    setMessages(next)
    setDraft('')
    void send(next)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    submitText(draft)
  }

  return (
    <section className="panel tutor-panel" aria-label={t('tutor.title')}>
      <div className="tutor-header">
        <h2>{t('tutor.title')}</h2>
        <div className="tutor-actions">
          <label className="ui-lang-select">
            <span className="sr-only">{t('tutor.replyLanguage')}</span>
            <select aria-label={t('tutor.replyLanguage')} value={replyLang} onChange={e => setReplyLang(language.parse(e.target.value))}>
              {language.options.map(code => <option key={code} value={code} lang={code}>{languages[code]}</option>)}
            </select>
          </label>
          {messages.length > 0 && <button className="link" onClick={() => { controllerRef.current?.abort(); setMessages([]); setError(''); setLastFailed(undefined) }}>{t('tutor.clear')}</button>}
          {onClose && <button className="link" onClick={() => { controllerRef.current?.abort(); onClose() }}>{t('tutor.close')}</button>}
        </div>
      </div>

      {lesson && (
        <div className="tutor-context">
          <strong>{t('tutor.activeContext')}:</strong> <span lang={lesson.lang}>{lesson.title}</span>
          {activeQuiz && <> · <span>{t('tutor.hintMode')}</span></>}
        </div>
      )}

      <p className="meta">{t('tutor.privacyNotice')}</p>
      {canSendLive && cloudAi && <p className="meta">{t('tutor.cloudNotice')}</p>}

      {!canSendLive && (
        <div className="tutor-fallback" role="status">
          <strong>{online ? t('tutor.unavailableTitle') : t('tutor.offlineTitle')}</strong>
          <p>{online ? t('tutor.unavailableBody') : t('tutor.offlineBody')}</p>
          {lesson && lesson.glossary.length > 0 && (
            <>
              <p><strong>{t('tutor.localGlossary')}</strong></p>
              <ul lang={lesson.lang}>
                {lesson.glossary.map((entry, idx) => <li key={idx}><strong>{entry.term}:</strong> {entry.definition}</li>)}
              </ul>
            </>
          )}
        </div>
      )}

      {canSendLive && (
        <div className="tutor-quick">
          {quickActions.map(action => (
            <button key={action} type="button" className="tutor-chip" disabled={loading} onClick={() => submitText(action)}>
              {action}
            </button>
          ))}
        </div>
      )}

      {messages.length > 0 && (
        <div ref={listRef} className="tutor-messages" role="log" aria-live="polite">
          {messages.map((msg, i) => (
            <div key={i} className={`tutor-msg tutor-msg-${msg.role}`} lang={msg.role === 'assistant' ? replyLang : undefined}>
              {msg.content}
            </div>
          ))}
          {loading && <div className="tutor-msg tutor-msg-assistant" role="status">{t('tutor.thinking')}</div>}
        </div>
      )}

      {error && (
        <div role="alert" className="storage-message">
          {error}{' '}
          {lastFailed && <button className="link" onClick={() => void send(lastFailed)}>{t('tutor.retry')}</button>}
        </div>
      )}

      {canSendLive && (
        <form className="tutor-form" onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="tutor-input">{t('tutor.inputLabel')}</label>
          <textarea
            id="tutor-input"
            value={draft}
            maxLength={2000}
            disabled={loading}
            placeholder={t('tutor.placeholder')}
            onChange={e => setDraft(e.target.value)}
          />
          <div className="tutor-actions">
            {loading
              ? <button type="button" className="review-again" onClick={() => { controllerRef.current?.abort(); setLoading(false) }}>{t('tutor.stop')}</button>
              : <button type="submit" className="primary" disabled={!draft.trim()}>{t('tutor.send')}</button>}
          </div>
        </form>
      )}
    </section>
  )
}
