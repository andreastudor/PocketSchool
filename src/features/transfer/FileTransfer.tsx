import { useRef, useState, type ChangeEvent } from 'react'
import { saveLesson } from '../../lib/db'
import type { Lesson } from '../../lib/schema'
import { CodecError, decodeLesson, encodeLesson } from './codec'

function message(error: unknown) {
  if (error instanceof CodecError) {
    if (error.code === 'too_large') return 'This file exceeds the lesson size limits (32 KiB compressed, 64 KiB unpacked).'
    if (error.code === 'unsupported') return 'Your browser does not support secure gzip lesson files.'
    if (error.code === 'checksum') return 'The lesson checksum does not match. Ask for a new copy.'
    return 'This is not a valid .psl lesson file or the format is unsupported.'
  }
  return 'The lesson could not be saved or shared. Please try again.'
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
      setNotice('Lesson available in your library. If it was already saved, the original and your reports were kept.')
    } catch (problem) { setError(message(problem)) }
    finally { setBusy(false) }
  }

  return <section className="file-import" aria-label="Import a lesson">
    <div><strong>Have a lesson file?</strong><p>Open a .psl file from this device. Internet is not needed.</p></div>
    <input ref={picker} id="import-lesson" type="file" accept=".psl,application/gzip,application/octet-stream" hidden onChange={importFile} />
    <button className="primary" disabled={busy || loading} onClick={() => picker.current?.click()}>{busy ? 'Importing…' : 'Import lesson'}</button>
    {notice && <p className="file-notice" role="status">{notice}</p>}
    {error && <p className="storage-message" role="alert">{error}</p>}
  </section>
}

export function LessonFiles({ lesson }: { lesson: Lesson }) {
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
    } catch (problem) { setError(message(problem)) }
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
      } catch (problem) { setError(message(problem) + ' You can download the file instead.') }
      finally { setBusy(false) }
      return
    }
    setBusy(true)
    try {
      await navigator.share({ files:[readyToShare], title:lesson.title })
      setReadyToShare(undefined)
    } catch (problem) {
      if (!(problem instanceof DOMException && problem.name === 'AbortError')) {
        setError('Sharing was unavailable. You can download the file instead.')
      }
    } finally { setBusy(false) }
  }

  return <div className="file-actions">
    <button className="link" disabled={busy} aria-label={'Download ' + lesson.title + ' as .psl'} onClick={download}>Download .psl</button>
    {shareSupported && <button className="link" disabled={busy} onClick={share}>{readyToShare ? 'Open share sheet' : 'Share file'}</button>}
    {error && <p role="alert" className="storage-message">{error}</p>}
  </div>
}
