import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Icon } from '../../app/Icon'
import { deleteLesson, listLessons, requestPersistence } from '../../lib/db'
import { languages, type Lesson } from '../../lib/schema'
import { ImportLesson, LessonFiles } from '../transfer/FileTransfer'

const SendQr=lazy(()=>import('../transfer/QrTransfer').then(m=>({default:m.SendQr})))
const ScanQr=lazy(()=>import('../transfer/QrTransfer').then(m=>({default:m.ScanQr})))
export function Library({ open, home, onTransferActive }: { open: (lesson: Lesson) => void, home: () => void, onTransferActive?: (active:boolean)=>void }) {
  const [lessons, setLessons] = useState<Lesson[]>()
  const [error, setError] = useState('')
  const [storage, setStorage] = useState('')
  const [selected, setSelected] = useState<Lesson>()
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const qrDialog=useRef<HTMLDialogElement>(null)
  const [qr,setQr]=useState<Lesson|'scan'>()
  useEffect(()=>{
    if(qr){onTransferActive?.(true);qrDialog.current?.showModal()}
    return ()=>onTransferActive?.(false)
  },[qr,onTransferActive])
  function closeQr(){qrDialog.current?.close();setQr(undefined)}
  useEffect(() => {
    let active = true
    listLessons().then(items => { if (active) setLessons(items) }).catch(() => {
      if (active) setError('Your saved lessons could not be opened. Try again after reloading.')
    })
    return () => { active = false }
  }, [])

  async function remove() {
    if (!selected || busy) return
    setBusy(true)
    setError('')
    try {
      await deleteLesson(selected.id)
      setLessons(items => items?.filter(item => item.id !== selected.id))
      dialog.current?.close()
    } catch {
      setError('Could not delete the lesson. Your saved lesson is still available.')
      dialog.current?.close()
    } finally { setBusy(false) }
  }

  return <section className="library">
    <h1>My library</h1>
    <p>Lessons saved on this device are available without internet.</p>
    {error && <p className="storage-message" role="alert">{error}</p>}
    {lessons === undefined && !error && <p role="status">Opening your library…</p>}
    <ImportLesson loading={lessons === undefined && !error} imported={item => setLessons(current => {
      const existing = current ?? []
      return existing.some(lesson => lesson.id === item.id) ? existing : [item,...existing]
    })} />
    <button className="link" onClick={()=>setQr('scan')}>Scan QR code</button>
    {lessons?.length === 0 && <div className="panel library-empty">
      <Icon name="book" /><h2>No saved lessons yet</h2>
      <p>Open a sample lesson to save it to your library.</p>
      <button className="primary" onClick={home}>Explore lessons</button>
    </div>}
    {lessons?.length ? <ul className="library-list">
      {lessons.map(lesson => <li key={lesson.id}>
        <div className="library-row">
        <button className="saved-lesson" onClick={() => open(lesson)}>
          <span className="saved-icon"><Icon name="book" /></span>
          <span><strong lang={lesson.lang}>{lesson.title}</strong><span className="meta">{languages[lesson.lang]} · 5 questions</span></span>
          <Icon name="arrow" />
        </button>
        <button className="delete-lesson" aria-label={'Delete ' + lesson.title} onClick={() => {
          setSelected(lesson)
          dialog.current?.showModal()
        }}>Delete</button>
        </div>
        <LessonFiles lesson={lesson} />
        <button className="link" onClick={()=>setQr(lesson)}>Show QR code</button>
      </li>)}
    </ul> : null}
    <button className="link" onClick={async () => {
      try {
        setStorage(await requestPersistence()
          ? 'Your browser granted persistent storage.'
          : 'Persistent storage was not granted. Lessons are still available but the browser may clear them.')
      } catch { setStorage('Persistent storage is unavailable. Your browser may clear saved lessons.') }
    }}>Protect saved lessons</button>
    {storage && <p className="storage-message" role="status">{storage}</p>}
    <dialog ref={dialog} aria-labelledby="delete-title" onCancel={event => { if (busy) event.preventDefault() }}>
      <h2 id="delete-title">Delete saved lesson?</h2>
      <p><span lang={selected?.lang}>{selected?.title}</span> and its local reports will be removed from this device.</p>
      <button className="primary" disabled={busy} onClick={remove}>Delete lesson</button>
      <button className="link" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
    </dialog>
    <dialog ref={qrDialog} aria-label="Lesson QR transfer" onCancel={closeQr}>
      {qr && <Suspense fallback={<p role="status">Loading QR tools…</p>}>
        {qr==='scan'?<ScanQr close={closeQr} imported={item=>setLessons(current=>(current??[]).some(l=>l.id===item.id)?current:[item,...(current??[])])} open={item=>{closeQr();open(item)}}/>:<SendQr lesson={qr} close={closeQr}/>}
      </Suspense>}
    </dialog>
  </section>
}
