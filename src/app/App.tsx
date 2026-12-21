import { lazy, Suspense, useRef, useState } from 'react'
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
import { saveLesson } from '../lib/db'
import { Connectivity, useConnectivity } from './Connectivity'
import { Flashcards } from '../features/flashcards/Flashcards'
import { setUiLanguage } from '../i18n'

declare const __LOCAL_GENERATION__: boolean

const live = __LOCAL_GENERATION__ && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const Wikipedia = lazy(() => import('../features/generate/Wikipedia'))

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

function Home({ open, generated, online }: { open: (lesson: Lesson) => void, generated: (lesson: Lesson, warning?: string) => void, online: boolean }) {
  const { t } = useTranslation()
  const [showWiki, setShowWiki] = useState(false)
  return <>
    {live && <Capture open={generated} online={online} />}
    {!live && <section className="welcome">
      <div>
        <h1>{t('home.title')}</h1>
        <p>{t('home.subtitle')}</p>
        <p className="demo-note">{t('home.demoNote')}</p>
        <button className="primary sample-cta" onClick={() => document.getElementById('sample-lessons')?.focus()}>{t('home.cta')}</button>
      </div>
      <img src="/study.svg" alt="" width="460" height="240" />
    </section>}
    {live && <button className="link" onClick={() => document.getElementById('sample-lessons')?.focus()}>{t('home.cta')}</button>}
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
    <div className="lessons">{samples.filter(({lesson}) => lesson.lang !== 'en').map(({key,lesson}) =>
      <button key={lesson.id} className="tile" onClick={() => open(lesson)}>
        <img src={`/samples/${key}.svg`} alt="" width="400" height="210" />
        <span className="tile-copy"><span className="language" lang={lesson.lang}>{languages[lesson.lang]}</span>
          <strong lang={lesson.lang}>{lesson.title}</strong><span className="meta">{t('home.questionsCount', { count: lesson.questions.length })}</span>
          <span className="arrow"><Icon name="arrow" /></span></span>
      </button>)}</div>
    <div className="wiki-toggle-row">
      <button className="review-again sample-cta" aria-expanded={showWiki} onClick={() => setShowWiki(value => !value)}>
        {t('home.wikiToggle')}
      </button>
    </div>
    {showWiki && <Suspense fallback={<p role="status">{t('home.wikiLoading')}</p>}>
      <Wikipedia online={online} />
    </Suspense>}
  </>
}

export function App() {
  const { t } = useTranslation()
  const [lesson, setLesson] = useState<Lesson>()
  const [study, setStudy] = useState<'reader'|'quiz'|'cards'>('reader')
  const [library, setLibrary] = useState(false)
  const [warning, setWarning] = useState('')
  const [transferActive, setTransferActive] = useState(false)
  const navigation = useRef(0)
  const connectivity = useConnectivity(study !== 'reader' || transferActive)
  const sample = lesson && allSamples.find(item => JSON.stringify(item.lesson) === JSON.stringify(lesson))
  function navigate(next?: Lesson, mode: 'reader'|'quiz'|'cards' = 'reader') {
    navigation.current++
    setLesson(next)
    setStudy(mode)
    setLibrary(false)
    setTransferActive(false)
    if (!next) setWarning('')
    window.scrollTo(0, 0)
    document.querySelector('main')?.focus()
  }
  async function openSample(next: Lesson) {
    const visit = ++navigation.current
    setWarning('')
    let saved = next
    try { saved = await saveLesson(next) }
    catch {
      if (visit === navigation.current) setWarning(t('app.saveError'))
    }
    if (visit === navigation.current) navigate(saved)
  }
  function showLibrary() {
    navigate()
    setLibrary(true)
  }
  return <>
    <a className="skip-link" href="#main-content">{t('app.skipToContent')}</a>
    <header><div className="wrap">
      <button className="brand" onClick={() => navigate()}><img src="/mark.svg" width="36" height="40" alt="" />{brand}</button>
      <div className="header-actions"><UiLanguageSelect /><Help /></div>
    </div></header>
    <div className="wrap app-tools"><button className="link library-nav" onClick={showLibrary}><Icon name="book" />{t('app.myLibrary')}</button><Connectivity {...connectivity} /></div>
    <main id="main-content" className={lesson || library ? 'narrow' : 'wrap'} tabIndex={-1}>
      {warning && <p className="storage-message" role="alert">{warning}</p>}
      {library ? <Library open={item => navigate(item)} home={() => navigate()} onTransferActive={setTransferActive} /> :
      !lesson ? <Home open={openSample} generated={(item, message) => { setWarning(message ?? ''); navigate(item) }} online={connectivity.online} /> : <>
        <button className="link back" onClick={() => navigate(study !== 'reader' ? lesson : undefined)}>
          <Icon name="arrow" />{study !== 'reader' ? t('app.backToLesson') : t('app.allLessons')}
        </button>
        {study === 'quiz' ? <Quiz lesson={lesson} home={() => navigate()} /> :
          study === 'cards' ? <Flashcards lesson={lesson} back={() => navigate(lesson)} /> :
          <Reader lesson={lesson} sample={sample} start={() => navigate(lesson, 'quiz')} review={() => navigate(lesson, 'cards')} />}
      </>}
    </main>
  </>
}
