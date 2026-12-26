import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { brand } from '../config/brand'
import { samples } from '../features/generate/samples'
import { allSamples, demoSamples } from '../features/generate/demoSamples'
import { Capture } from '../features/generate/Capture'
import { Reader } from '../features/quiz/Lesson'
import { Quiz } from '../features/quiz/Quiz'
import { language, languages, type Language, type Lesson } from '../lib/schema'
import { Icon } from './Icon'
import { Library } from '../features/library/Library'
import { listLessons, saveLesson } from '../lib/db'
import { Connectivity, useConnectivity } from './Connectivity'
import { Flashcards } from '../features/flashcards/Flashcards'
import { ErrorBoundary } from './ErrorBoundary'
import { setUiLanguage } from '../i18n'

declare const __LOCAL_GENERATION__: boolean
declare const __WIKIPEDIA_ENABLED__: boolean
declare const __CHAT_ENABLED__: boolean

const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const live = __LOCAL_GENERATION__ && isLoopback
const builtWikiEnabled = typeof __WIKIPEDIA_ENABLED__ !== 'undefined' ? __WIKIPEDIA_ENABLED__ : false
const localChatEnabled = typeof __CHAT_ENABLED__ !== 'undefined' ? __CHAT_ENABLED__ && isLoopback : false

const CreateStudio = lazy(() => import('../features/create/CreateStudio'))
const Tutor = lazy(() => import('../features/tutor/Tutor'))
const Wikipedia = lazy(() => import('../features/generate/Wikipedia'))

type View = 'home' | 'library' | 'create' | 'lesson' | 'tutor'
type StudyMode = 'reader' | 'quiz' | 'cards'

const SESSION_KEY = 'pocketschool-session'
function saveSession(view: View, study: StudyMode, lessonId?: string) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ view, study, lessonId }))
  } catch { /* ignore */ }
}
function loadSession(): { view: View, study: StudyMode, lessonId?: string } | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { view?: View, study?: StudyMode, lessonId?: string }
    if (!parsed.view || !['home', 'library', 'create', 'lesson', 'tutor'].includes(parsed.view)) return null
    return { view: parsed.view, study: parsed.study ?? 'reader', lessonId: parsed.lessonId }
  } catch { return null }
}

function UiLanguageSelect() {
  const { t, i18n } = useTranslation()
  const current = (language.safeParse(i18n.language).success ? i18n.language : 'en') as Language
  return <label className="ui-lang-select">
    <span className="sr-only">{t('app.uiLanguage')}</span>
    <Icon name="globe" />
    <select
      aria-label={t('app.uiLanguage')}
      value={current}
      onChange={event => setUiLanguage(language.parse(event.target.value))}
    >
      {language.options.map(code => <option key={code} value={code} lang={code}>{code.toUpperCase()}</option>)}
    </select>
  </label>
}

function Help() {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  return <>
    <button className="link" onClick={() => ref.current?.showModal()}><Icon name="help" />{t('app.howItWorks')}</button>
    <dialog ref={ref} aria-labelledby="help-title">
      <h2 id="help-title">{t('help.title')}</h2>
      {live && <p>{t('help.liveStep')}</p>}
      <p>{t('help.step1')}</p>
      <p>{t('help.step2')}</p>
      <p>{t('help.step3')}</p>
      <button className="primary" onClick={() => ref.current?.close()}>{t('app.gotIt')}</button>
    </dialog>
  </>
}

function Home({
  open,
  generated,
  openCreate,
  online,
  wikiEnabled,
}: {
  open: (lesson: Lesson) => void
  generated: (lesson: Lesson, warning?: string) => void
  openCreate: () => void
  online: boolean
  wikiEnabled: boolean
}) {
  const { t } = useTranslation()
  const [showWiki, setShowWiki] = useState(false)
  return <>
    {live && <Capture open={generated} online={online} />}
    {!live && <section className="welcome">
      <div>
        <h1>{t('home.title')}</h1>
        <p>{t('home.subtitle')}</p>
        <p className="demo-note">{t('home.demoNote')}</p>
        <div className="hero-actions">
          <button className="primary sample-cta" onClick={() => document.getElementById('sample-lessons')?.focus()}>{t('home.cta')}</button>
          <button className="review-again sample-cta" onClick={openCreate}>{t('nav.create')}</button>
        </div>
      </div>
      <img src="/study.svg" alt="" width="460" height="240" />
    </section>}
    <h2 className="section-title" id="sample-lessons" tabIndex={-1}>{t('home.samplesTitle')}</h2>
    <p className="sample-intro">{t('home.samplesIntro')}</p>
    <div className="lessons">
      {demoSamples.map(({ key, lesson }) => <button key={lesson.id} className="tile" onClick={() => open(lesson)}>
        <img src={`/samples/${key}.svg`} alt="" width="400" height="210" />
        <span className="tile-copy">
          <span className="language" lang={lesson.lang}><Icon name="globe" />{languages[lesson.lang]}</span>
          <strong lang={lesson.lang}>{lesson.title}</strong>
          <span className="meta"><Icon name="book" />{t('home.termsCount', { count: lesson.glossary.length })} <span>·</span> {t('home.questionsCount', { count: lesson.questions.length })}</span>
          <span className="arrow"><Icon name="arrow" /></span>
        </span>
      </button>)}
    </div>
    <h2 className="section-title extra-samples">{t('home.moreLanguages')}</h2>
    <div className="lessons">{samples.filter(({ lesson }) => lesson.lang !== 'en').map(({ key, lesson }) =>
      <button key={lesson.id} className="tile" onClick={() => open(lesson)}>
        <img src={`/samples/${key}.svg`} alt="" width="400" height="210" />
        <span className="tile-copy"><span className="language" lang={lesson.lang}>{languages[lesson.lang]}</span>
          <strong lang={lesson.lang}>{lesson.title}</strong><span className="meta">{t('home.questionsCount', { count: lesson.questions.length })}</span>
          <span className="arrow"><Icon name="arrow" /></span></span>
      </button>)}</div>
    {wikiEnabled && (
      <>
        <div className="wiki-toggle-row">
          <button className="review-again sample-cta" aria-expanded={showWiki} onClick={() => setShowWiki(value => !value)}>
            {t('home.wikiToggle')}
          </button>
        </div>
        {showWiki && <ErrorBoundary onReset={() => setShowWiki(false)}>
          <Suspense fallback={<p role="status">{t('home.wikiLoading')}</p>}>
            <Wikipedia online={online} />
          </Suspense>
        </ErrorBoundary>}
      </>
    )}
  </>
}

export function App() {
  const { t } = useTranslation()
  const [view, setView] = useState<View>('home')
  const [capabilities, setCapabilities] = useState({ generation: false, vision: false, chat: false, wikipedia: false })
  const wikiEnabled = builtWikiEnabled || capabilities.wikipedia
  const [lesson, setLesson] = useState<Lesson>()
  const [study, setStudy] = useState<StudyMode>('reader')
  const [warning, setWarning] = useState('')
  const [transferActive, setTransferActive] = useState(false)
  const [tutorOpts, setTutorOpts] = useState<{ activeQuiz?: boolean, selectedPrompt?: string }>({})
  const navigation = useRef(0)
  const connectivity = useConnectivity((view === 'lesson' && study !== 'reader') || transferActive)
  const sample = lesson && allSamples.find(item => JSON.stringify(item.lesson) === JSON.stringify(lesson))

  useEffect(() => {
    if (!connectivity.online || isLoopback) return
    const controller = new AbortController()
    void fetch('/api/capabilities', {
      cache: 'no-store', credentials: 'omit', signal: controller.signal,
    }).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return
      const result = await response.json()
      if (controller.signal.aborted || !result) return
      setCapabilities({
        generation: result.generation === true,
        vision: result.vision === true,
        chat: result.chat === true,
        wikipedia: result.wikipedia === true,
      })
    }).catch(() => undefined)
    return () => controller.abort()
  }, [connectivity.online])

  // Restore session across reload (never stores photos, secrets, or chat history).
  useEffect(() => {
    const restored = loadSession()
    if (!restored || restored.view === 'home') return
    if (restored.view === 'library' || restored.view === 'create' || restored.view === 'tutor') {
      setView(restored.view)
      return
    }
    if (restored.lessonId) {
      const targetId = restored.lessonId
      const localSample = allSamples.find(s => s.lesson.id === targetId)?.lesson
      void listLessons().then(saved => {
        const match = saved.find(item => item.id === targetId) ?? localSample
        if (match) {
          setLesson(match)
          setStudy(restored.study)
          setView('lesson')
        }
      }).catch(() => {
        if (localSample) {
          setLesson(localSample)
          setStudy(restored.study)
          setView('lesson')
        }
      })
    }
  }, [])

  // Keep browser Back/Forward working for major views.
  useEffect(() => {
    const onPop = () => {
      const restored = loadSession()
      if (!restored || restored.view === 'home') {
        setView('home'); setLesson(undefined); setStudy('reader')
      } else {
        setView(restored.view); setStudy(restored.study)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  function go(nextView: View, nextLesson?: Lesson, nextMode: StudyMode = 'reader', nextWarning = '') {
    navigation.current++
    setView(nextView)
    if (nextView === 'home' || nextView === 'library' || nextView === 'create') {
      setLesson(undefined)
      setStudy('reader')
      setTutorOpts({})
    } else if (nextLesson) {
      setLesson(nextLesson)
      setStudy(nextMode)
    }
    setTransferActive(false)
    setWarning(nextWarning)
    saveSession(nextView, nextMode, (nextLesson ?? lesson)?.id)
    try { history.pushState({ view: nextView }, '', location.pathname) } catch { /* ignore */ }
    window.scrollTo(0, 0)
    document.querySelector('main')?.focus()
  }

  async function openSample(next: Lesson) {
    const visit = ++navigation.current
    setWarning('')
    let saved = next
    let warn = ''
    try { saved = await saveLesson(next) }
    catch { warn = t('app.saveError') }
    if (visit === navigation.current) go('lesson', saved, 'reader', warn)
  }

  function openTutor(target?: Lesson, opts: { activeQuiz?: boolean, selectedPrompt?: string } = {}) {
    setTutorOpts(opts)
    go('tutor', target ?? lesson)
  }

  return <ErrorBoundary onReset={() => go('home')}>
    <a className="skip-link" href="#main-content">{t('app.skipToContent')}</a>
    <header><div className="wrap">
      <button className="brand" onClick={() => go('home')}><img src="/mark.svg" width="36" height="40" alt="" />{brand}</button>
      <div className="header-actions"><UiLanguageSelect /><Help /></div>
    </div></header>
    <div className="wrap app-tools">
      <nav className="app-nav" aria-label={t('nav.label')}>
        <button className="link library-nav" aria-current={view === 'create' ? 'page' : undefined} onClick={() => go('create')}>{t('nav.create')}</button>
        <button className="link library-nav" aria-current={view === 'library' ? 'page' : undefined} onClick={() => go('library')}><Icon name="book" />{t('app.myLibrary')}</button>
        <button className="link library-nav" aria-current={view === 'tutor' ? 'page' : undefined} onClick={() => openTutor(lesson)}>{t('tutor.title')}</button>
      </nav>
      <Connectivity {...connectivity} />
    </div>
    <main id="main-content" className={view === 'home' ? 'wrap' : 'narrow'} tabIndex={-1}>
      {warning && <p className="storage-message" role="alert">{warning}</p>}
      <ErrorBoundary onReset={() => go('home')}>
        {view === 'library' && (
          <Library
            open={item => go('lesson', item, 'reader')}
            openMode={(item, mode) => go('lesson', item, mode)}
            askTutor={item => openTutor(item)}
            home={() => go('home')}
            onTransferActive={setTransferActive}
          />
        )}
        {view === 'create' && (
          <Suspense fallback={<p role="status">{t('create.loading')}</p>}>
            <CreateStudio
              online={connectivity.online}
              liveAi={live || capabilities.generation}
              cloudAi={!live && capabilities.generation}
              vision={live || capabilities.vision}
              wikiEnabled={wikiEnabled}
              openLesson={(item, msg, output) => go('lesson', item, output === 'flashcards' ? 'cards' : output === 'quiz' ? 'quiz' : 'reader', msg ?? '')}
              openSamples={() => go('home')}
              onClose={() => go('home')}
            />
          </Suspense>
        )}
        {view === 'tutor' && (
          <Suspense fallback={<p role="status">{t('tutor.loading')}</p>}>
            <Tutor
              lesson={lesson}
              activeQuiz={tutorOpts.activeQuiz}
              selectedPrompt={tutorOpts.selectedPrompt}
              online={connectivity.online}
              chatAvailable={localChatEnabled || capabilities.chat}
              cloudAi={!localChatEnabled && capabilities.chat}
              onClose={() => lesson ? go('lesson', lesson, study) : go('home')}
            />
          </Suspense>
        )}
        {view === 'home' && (
          <Home wikiEnabled={wikiEnabled} open={openSample} generated={(item, msg) => go('lesson', item, 'reader', msg ?? '')} openCreate={() => go('create')} online={connectivity.online} />
        )}
        {view === 'lesson' && lesson && <>
          <button className="link back" onClick={() => study !== 'reader' ? go('lesson', lesson, 'reader') : go('home')}>
            <Icon name="arrow" />{study !== 'reader' ? t('app.backToLesson') : t('app.allLessons')}
          </button>
          {study === 'quiz' ? (
            <Quiz lesson={lesson} home={() => go('home')} askTutor={opts => openTutor(lesson, opts)} />
          ) : study === 'cards' ? (
            <Flashcards lesson={lesson} back={() => go('lesson', lesson, 'reader')} askTutor={prompt => openTutor(lesson, { selectedPrompt: prompt })} />
          ) : (
            <Reader
              lesson={lesson}
              sample={sample}
              start={() => go('lesson', lesson, 'quiz')}
              review={() => go('lesson', lesson, 'cards')}
              askTutor={() => openTutor(lesson)}
            />
          )}
        </>}
      </ErrorBoundary>
    </main>
  </ErrorBoundary>
}
