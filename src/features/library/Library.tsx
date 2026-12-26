import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '../../app/Icon'
import { deleteLesson, listLessons, requestPersistence } from '../../lib/db'
import { deleteProgress, getAllProgress } from '../../lib/progress'
import { languages, type Lesson } from '../../lib/schema'
import { ImportLesson, LessonFiles } from '../transfer/FileTransfer'

const SendQr = lazy(() => import('../transfer/QrTransfer').then(m => ({ default: m.SendQr })))
const ScanQr = lazy(() => import('../transfer/QrTransfer').then(m => ({ default: m.ScanQr })))

type SourceFilter = 'all' | 'image' | 'pdf' | 'text' | 'wikipedia' | 'sample'
type SortMode = 'newest' | 'oldest' | 'title'

export function Library({
  open,
  openMode,
  askTutor,
  home,
  onTransferActive,
}: {
  open: (lesson: Lesson) => void
  openMode?: (lesson: Lesson, mode: 'reader' | 'quiz' | 'cards') => void
  askTutor?: (lesson: Lesson) => void
  home: () => void
  onTransferActive?: (active: boolean) => void
}) {
  const { t } = useTranslation()
  const [lessons, setLessons] = useState<Lesson[]>()
  const [error, setError] = useState('')
  const [storage, setStorage] = useState('')
  const [selected, setSelected] = useState<Lesson>()
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')
  const [sort, setSort] = useState<SortMode>('newest')
  const dialog = useRef<HTMLDialogElement>(null)
  const qrDialog = useRef<HTMLDialogElement>(null)
  const [qr, setQr] = useState<Lesson | 'scan'>()
  const progressMap = useMemo(() => getAllProgress(), [lessons])

  useEffect(() => {
    if (qr) { onTransferActive?.(true); qrDialog.current?.showModal() }
    return () => onTransferActive?.(false)
  }, [qr, onTransferActive])
  function closeQr() { qrDialog.current?.close(); setQr(undefined) }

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
      deleteProgress(selected.id)
      setLessons(items => items?.filter(item => item.id !== selected.id))
      dialog.current?.close()
    } catch {
      setError(t('library.deleteError'))
      dialog.current?.close()
    } finally { setBusy(false) }
  }

  const visible = useMemo(() => {
    if (!lessons) return []
    const q = search.trim().toLowerCase()
    return lessons
      .filter(l => (sourceFilter === 'all' || l.source.kind === sourceFilter))
      .filter(l => !q || l.title.toLowerCase().includes(q) || l.glossary.some(g => g.term.toLowerCase().includes(q)))
      .sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title)
        : sort === 'oldest' ? a.createdAt.localeCompare(b.createdAt)
          : b.createdAt.localeCompare(a.createdAt))
  }, [lessons, search, sourceFilter, sort])

  return <section className="library">
    <h1>{t('library.title')}</h1>
    <p>{t('library.subtitle')}</p>
    {error && <p className="storage-message" role="alert">{error}</p>}
    {lessons === undefined && !error && <p role="status">{t('library.opening')}</p>}
    <ImportLesson loading={lessons === undefined && !error} imported={item => setLessons(current => {
      const existing = current ?? []
      return existing.some(lesson => lesson.id === item.id) ? existing : [item, ...existing]
    })} />
    <button className="link" onClick={() => setQr('scan')}>{t('library.scanQr')}</button>

    {lessons && lessons.length > 0 && (
      <div className="library-filters" role="search">
        <label className="sr-only" htmlFor="library-search">{t('library.searchLabel')}</label>
        <input id="library-search" type="search" value={search} placeholder={t('library.searchPlaceholder')} onChange={e => setSearch(e.target.value)} />
        <select aria-label={t('library.filterSource')} value={sourceFilter} onChange={e => setSourceFilter(e.target.value as SourceFilter)}>
          <option value="all">{t('library.sources.all')}</option>
          <option value="image">{t('library.sources.image')}</option>
          <option value="pdf">{t('library.sources.pdf')}</option>
          <option value="text">{t('library.sources.text')}</option>
          <option value="wikipedia">{t('library.sources.wikipedia')}</option>
          <option value="sample">{t('library.sources.sample')}</option>
        </select>
        <select aria-label={t('library.sortLabel')} value={sort} onChange={e => setSort(e.target.value as SortMode)}>
          <option value="newest">{t('library.sortNewest')}</option>
          <option value="oldest">{t('library.sortOldest')}</option>
          <option value="title">{t('library.sortTitle')}</option>
        </select>
      </div>
    )}

    {lessons?.length === 0 && <div className="panel library-empty">
      <Icon name="book" /><h2>{t('library.emptyTitle')}</h2>
      <p>{t('library.emptyBody')}</p>
      <button className="primary" onClick={home}>{t('library.exploreLessons')}</button>
    </div>}

    {lessons && lessons.length > 0 && visible.length === 0 && (
      <p className="meta">{t('library.noMatches')}</p>
    )}

    {visible.length ? <ul className="library-list">
      {visible.map(lesson => {
        const prog = progressMap[lesson.id]
        const date = lesson.createdAt.slice(0, 10)
        return <li key={lesson.id}>
          <div className="library-row">
            <button className="saved-lesson" onClick={() => open(lesson)}>
              <span className="saved-icon"><Icon name="book" /></span>
              <span>
                <strong lang={lesson.lang}>{lesson.title}</strong>
                <span className="meta">
                  {languages[lesson.lang]} · {t(`library.sources.${lesson.source.kind}`)} · {date}
                  {prog && <> · {t('library.bestScore', { score: prog.bestScore, total: prog.total })}</>}
                </span>
              </span>
              <Icon name="arrow" />
            </button>
            <button className="delete-lesson" aria-label={t('library.deleteAria', { title: lesson.title })} onClick={() => {
              setSelected(lesson)
              dialog.current?.showModal()
            }}>{t('library.delete')}</button>
          </div>
          <div className="library-quick">
            {openMode && <button className="link" onClick={() => openMode(lesson, 'cards')}>{t('reader.studyFlashcards')}</button>}
            {openMode && <button className="link" onClick={() => openMode(lesson, 'quiz')}>{t('reader.startQuiz')}</button>}
            {askTutor && <button className="link" onClick={() => askTutor(lesson)}>{t('tutor.askButton')}</button>}
            <LessonFiles lesson={lesson} />
            <button className="link" onClick={() => setQr(lesson)}>{t('library.showQr')}</button>
          </div>
        </li>
      })}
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
        {qr === 'scan'
          ? <ScanQr close={closeQr} imported={item => setLessons(current => (current ?? []).some(l => l.id === item.id) ? current : [item, ...(current ?? [])])} open={item => { closeQr(); open(item) }} />
          : <SendQr lesson={qr} close={closeQr} />}
      </Suspense>}
    </dialog>
  </section>
}
