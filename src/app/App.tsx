import { useRef, useState } from 'react'
import { brand } from '../config/brand'
import { samples } from '../features/generate/samples'
import { allSamples, demoSamples } from '../features/generate/demoSamples'
import { Capture } from '../features/generate/Capture'
import { Reader } from '../features/quiz/Lesson'
import { Quiz } from '../features/quiz/Quiz'
import { languages, type Lesson } from '../lib/schema'
import { Icon } from './Icon'
import { Library } from '../features/library/Library'
import { saveLesson } from '../lib/db'
import { Connectivity, useConnectivity } from './Connectivity'
import { Flashcards } from '../features/flashcards/Flashcards'

declare const __LOCAL_GENERATION__: boolean

const live = __LOCAL_GENERATION__ && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)

function Help() {
  const ref = useRef<HTMLDialogElement>(null)
  return <>
    <button className="link" onClick={() => ref.current?.showModal()}><Icon name="help" />How it works</button>
    <dialog ref={ref} aria-labelledby="help-title">
      <h2 id="help-title">How it works</h2>
      {live && <p>Choose a photo and a lesson language for local generation. Check the AI’s answers against the page before studying.</p>}
      <p>Pick a sample in your preferred language. Each lesson was written in advance. No photo or sign-in is needed.</p>
      <p>Read the summary and glossary. You can also open the source page to compare them.</p>
      <p>Choose one answer per question. You’ll see why it’s right or wrong before you move on. Try again as often as you like.</p>
      <button className="primary" onClick={() => ref.current?.close()}>Got it</button>
    </dialog>
  </>
}

function Home({ open, generated, online }: { open: (lesson: Lesson) => void, generated: (lesson: Lesson, warning?: string) => void, online: boolean }) {
  return <>
    {live && <Capture open={generated} online={online} />}
    {!live && <section className="welcome">
      <div>
        <h1>Ready to learn?</h1>
        <p>Explore a topic, review the key terms, and test yourself with five quick questions.</p>
        <p className="demo-note">Live AI generation is unavailable in this demo. You can study prepared lessons without an account or API key.</p>
        <button className="primary sample-cta" onClick={() => document.getElementById('sample-lessons')?.focus()}>Try a sample lesson</button>
      </div>
      <img src="/study.svg" alt="" width="460" height="240" />
    </section>}
    {live && <button className="link" onClick={() => document.getElementById('sample-lessons')?.focus()}>Try a sample lesson</button>}
    <h2 className="section-title" id="sample-lessons" tabIndex={-1}>Sample lessons</h2>
    <p className="sample-intro">Prepared samples in English, written for this app. Each opens and works offline.</p>
    <div className="lessons">
      {demoSamples.map(({ key, lesson }) => <button key={lesson.id} className="tile" onClick={() => open(lesson)}>
        <img src={`/samples/${key}.svg`} alt="" width="400" height="210" />
        <span className="tile-copy">
          <span className="language" lang={lesson.lang}><Icon name="globe" />{languages[lesson.lang]}</span>
          <strong lang={lesson.lang}>{lesson.title}</strong>
          <span className="meta"><Icon name="book" />{lesson.glossary.length} terms <span>·</span> 5 questions</span>
          <span className="arrow"><Icon name="arrow" /></span>
        </span>
      </button>)}
    </div>
    <h2 className="section-title extra-samples">More languages</h2>
    <div className="lessons">{samples.filter(({lesson}) => lesson.lang !== 'en').map(({key,lesson}) =>
      <button key={lesson.id} className="tile" onClick={() => open(lesson)}>
        <img src={`/samples/${key}.svg`} alt="" width="400" height="210" />
        <span className="tile-copy"><span className="language" lang={lesson.lang}>{languages[lesson.lang]}</span>
          <strong lang={lesson.lang}>{lesson.title}</strong><span className="meta">5 questions</span>
          <span className="arrow"><Icon name="arrow" /></span></span>
      </button>)}</div>
  </>
}

export function App() {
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
      if (visit === navigation.current) setWarning('This lesson could not be saved. You can still study it now.')
    }
    if (visit === navigation.current) navigate(saved)
  }
  function showLibrary() {
    navigate()
    setLibrary(true)
  }
  return <>
    <header><div className="wrap">
      <button className="brand" onClick={() => navigate()}><img src="/mark.svg" width="36" height="40" alt="" />{brand}</button>
      <div className="header-actions"><Help /></div>
    </div></header>
    <div className="wrap app-tools"><button className="link library-nav" onClick={showLibrary}><Icon name="book" />My library</button><Connectivity {...connectivity} /></div>
    <main className={lesson || library ? 'narrow' : 'wrap'} tabIndex={-1}>
      {warning && <p className="storage-message" role="alert">{warning}</p>}
      {library ? <Library open={item => navigate(item)} home={() => navigate()} onTransferActive={setTransferActive} /> :
      !lesson ? <Home open={openSample} generated={(item, message) => { setWarning(message ?? ''); navigate(item) }} online={connectivity.online} /> : <>
        <button className="link back" onClick={() => navigate(study !== 'reader' ? lesson : undefined)}>
          <Icon name="arrow" />{study !== 'reader' ? 'Back to lesson' : 'All lessons'}
        </button>
        {study === 'quiz' ? <Quiz lesson={lesson} home={() => navigate()} /> :
          study === 'cards' ? <Flashcards lesson={lesson} back={() => navigate(lesson)} /> :
          <Reader lesson={lesson} sample={sample} start={() => navigate(lesson, 'quiz')} review={() => navigate(lesson, 'cards')} />}
      </>}
    </main>
  </>
}
