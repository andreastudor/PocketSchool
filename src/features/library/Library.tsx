import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../../app/Icon'
import { deleteLesson, listLessons, requestPersistence } from '../../lib/db'
import { languages, type Lesson } from '../../lib/schema'
import { ImportLesson, LessonFiles } from '../transfer/FileTransfer'

const SendQr=lazy(()=>import('../transfer/QrTransfer').then(m=>({default:m.SendQr})))
const ScanQr=lazy(()=>import('../transfer/QrTransfer').then(m=>({default:m.ScanQr})))
export function Library({ open, home, onTransferActive }: { open: (lesson: Lesson) => void, home: () => void, onTransferActive?: (active:boolean)=>void }) {
  const { t } = useTranslation()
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
      if (active) setError(t('library.openError'))
    })
    return () => { active = false }
  }, [t])

  async function remove() {
    if (!selected || busy) return
    setBusy(true)
    setError('')
    try {
      await deleteLesson(selected.id)
      setLessons(items => items?.filter(item => item.id !== selected.id))
      dialog.current?.close()
    } catch {
      setError(t('library.deleteError'))
      dialog.current?.close()
    } finally { setBusy(false) }
  }

  return <section className="library">
    <h1>{t('library.title')}</h1>
    <p>{t('library.subtitle')}</p>
    {error && <p className="storage-message" role="alert">{error}</p>}
    {lessons === undefined && !error && <p role="status">{t('library.opening')}</p>}
    <ImportLesson loading={lessons === undefined && !error} imported={item => setLessons(current => {
      const existing = current ?? []
      return existing.some(lesson => lesson.id === item.id) ? existing : [item,...existing]
    })} />
    <button className="link" onClick={()=>setQr('scan')}>{t('library.scanQr')}</button>
    {lessons?.length === 0 && <div className="panel library-empty">
      <Icon name="book" /><h2>{t('library.emptyTitle')}</h2>
      <p>{t('library.emptyBody')}</p>
      <button className="primary" onClick={home}>{t('library.exploreLessons')}</button>
    </div>}
    {lessons?.length ? <ul className="library-list">
      {lessons.map(lesson => <li key={lesson.id}>
        <div className="library-row">
        <button className="saved-lesson" onClick={() => open(lesson)}>
          <span className="saved-icon"><Icon name="book" /></span>
          <span><strong lang={lesson.lang}>{lesson.title}</strong><span className="meta">{languages[lesson.lang]} · {t('home.questionsCount', { count: lesson.questions.length })}</span></span>
          <Icon name="arrow" />
        </button>
        <button className="delete-lesson" aria-label={t('library.deleteAria', { title: lesson.title })} onClick={() => {
          setSelected(lesson)
          dialog.current?.showModal()
        }}>{t('library.delete')}</button>
        </div>
        <LessonFiles lesson={lesson} />
        <button className="link" onClick={()=>setQr(lesson)}>{t('library.showQr')}</button>
      </li>)}
    </ul> : null}
    <button className="link" onClick={async () => {
      try {
        setStorage(await requestPersistence()
          ? t('library.persistGranted')
          : t('library.persistDenied'))
      } catch { setStorage(t('library.persistUnavailable')) }
    }}>{t('library.protect')}</button>
    {storage && <p className="storage-message" role="status">{storage}</p>}
    <dialog ref={dialog} aria-labelledby="delete-title" onCancel={event => { if (busy) event.preventDefault() }}>
      <h2 id="delete-title">{t('library.deleteDialogTitle')}</h2>
      <p>{t('library.deleteDialogBody', { title: selected?.title ?? '' })}</p>
      <button className="primary" disabled={busy} onClick={remove}>{t('library.deleteConfirm')}</button>
      <button className="link" disabled={busy} onClick={() => dialog.current?.close()}>{t('library.cancel')}</button>
    </dialog>
    <dialog ref={qrDialog} aria-label={t('library.qrDialogLabel')} onCancel={closeQr}>
      {qr && <Suspense fallback={<p role="status">{t('library.loadingQr')}</p>}>
        {qr==='scan'?<ScanQr close={closeQr} imported={item=>setLessons(current=>(current??[]).some(l=>l.id===item.id)?current:[item,...(current??[])])} open={item=>{closeQr();open(item)}}/>:<SendQr lesson={qr} close={closeQr}/>}
      </Suspense>}
    </dialog>
  </section>
}
