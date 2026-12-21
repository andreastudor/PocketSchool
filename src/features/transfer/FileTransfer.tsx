import { useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { saveLesson } from '../../lib/db'
import type { Lesson } from '../../lib/schema'
import { CodecError, decodeLesson, encodeLesson } from './codec'

function messageKey(error: unknown) {
  if (error instanceof CodecError) {
    if (error.code === 'too_large') return 'transfer.tooLarge'
    if (error.code === 'unsupported') return 'transfer.unsupported'
    if (error.code === 'checksum') return 'transfer.checksum'
    return 'transfer.invalid'
  }
  return 'transfer.saveFailed'
}

function filename(lesson: Lesson) {
  const name = lesson.title.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g,'').slice(0,60)
  return (name || 'lesson') + '-' + lesson.id.slice(0,8) + '.psl'
}

async function lessonFile(lesson: Lesson) {
  return new File([await encodeLesson(lesson)], filename(lesson), {type:'application/gzip'})
}

function canShareFile(file: File) {
  try { return typeof navigator.share === 'function' && navigator.canShare?.({files:[file]}) === true }
  catch { return false }
}

export function ImportLesson({ imported, loading }: { imported: (lesson: Lesson) => void, loading: boolean }) {
  const { t } = useTranslation()
  const picker = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || busy || loading) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      // Validation, bounded decoding and integrity check all finish before IndexedDB is opened.
      const lesson = await decodeLesson(file)
      const saved = await saveLesson(lesson)
      imported(saved)
      setNotice(t('transfer.importedNotice'))
    } catch (problem) { setError(t(messageKey(problem))) }
    finally { setBusy(false) }
  }

  return <section className="file-import" aria-label={t('transfer.importRegion')}>
    <div><strong>{t('transfer.haveFile')}</strong><p>{t('transfer.importIntro')}</p></div>
    <input ref={picker} id="import-lesson" type="file" accept=".psl,application/gzip,application/octet-stream" hidden onChange={importFile} />
    <button className="primary" disabled={busy || loading} onClick={() => picker.current?.click()}>{busy ? t('transfer.importing') : t('transfer.importLesson')}</button>
    {notice && <p className="file-notice" role="status">{notice}</p>}
    {error && <p className="storage-message" role="alert">{error}</p>}
  </section>
}

export function LessonFiles({ lesson }: { lesson: Lesson }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [readyToShare, setReadyToShare] = useState<File>()
  const shareSupported = canShareFile(new File([''], 'lesson.psl', {type:'application/gzip'}))

  async function download() {
    setBusy(true)
    setError('')
    try {
      const file = await lessonFile(lesson)
      const url = URL.createObjectURL(file)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = file.name
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (problem) { setError(t(messageKey(problem))) }
    finally { setBusy(false) }
  }

  async function share() {
    setError('')
    if (!readyToShare) {
      setBusy(true)
      try {
        const file = await lessonFile(lesson)
        if (!canShareFile(file)) throw new CodecError('unsupported')
        // A separate tap invokes the native sheet directly with user activation.
        setReadyToShare(file)
      } catch (problem) { setError(t(messageKey(problem))) }
      finally { setBusy(false) }
      return
    }
    setBusy(true)
    try {
      await navigator.share({ files:[readyToShare], title:lesson.title })
      setReadyToShare(undefined)
    } catch (problem) {
      if (!(problem instanceof DOMException && problem.name === 'AbortError')) {
        setError(t('transfer.shareUnavailable'))
      }
    } finally { setBusy(false) }
  }

  return <div className="file-actions">
    <button className="link" disabled={busy} aria-label={t('transfer.downloadLabel', { title: lesson.title })} onClick={download}>{t('transfer.download')}</button>
    {shareSupported && <button className="link" disabled={busy} onClick={share}>{readyToShare ? t('transfer.openShareSheet') : t('transfer.shareFile')}</button>}
    {error && <p role="alert" className="storage-message">{error}</p>}
  </div>
}
