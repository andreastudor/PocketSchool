import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { language, languages, type Language, type Lesson } from '../../lib/schema'
import { preparePhoto } from './image'
import { messages, requestLesson } from './request'
import './capture.css'

export function Capture({ open, online }: { open: (lesson: Lesson, warning?: string) => void, online: boolean }) {
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const operation = useRef<AbortController>()
  const [preview, setPreview] = useState('')
  const [lang, setLang] = useState<Language>('en')
  const [consent, setConsent] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  useEffect(() => () => operation.current?.abort(), [])

  function removePhoto() {
    setPreview('')
    setConsent(false)
    setError('')
  }

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || status) return
    removePhoto()
    setStatus('Preparing your photo…')
    const controller = new AbortController()
    operation.current = controller
    try {
      const photo = await preparePhoto(file, controller.signal)
      if (!controller.signal.aborted) setPreview(photo)
    } catch {
      if (!controller.signal.aborted) setError('Couldn’t open this photo. Try a JPEG or PNG file.')
    } finally {
      if (!controller.signal.aborted) setStatus('')
    }
  }

  async function generate() {
    if (!preview || !consent || status || !online) return
    setError('')
    setStatus('Reading your page and creating five questions…')
    const controller = new AbortController()
    operation.current = controller
    const timer = window.setTimeout(() => {
      controller.abort()
      setError(messages.upstream_timeout)
      setStatus('')
    }, 35_000)
    controller.signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
    const result = await requestLesson(preview, lang, controller.signal)
    window.clearTimeout(timer)
    if (controller.signal.aborted) return
    setStatus('')
    if ('error' in result) setError(messages[result.error])
    else open(result.lesson, result.warning)
  }

  const feedback = <>
    <div role="status">{status}</div>
    {status && <button className="link" onClick={() => {
      operation.current?.abort()
      setStatus('')
    }}>Cancel</button>}
    {error && <p role="alert">{error}</p>}
  </>

  return <section className="panel capture" aria-labelledby="capture-title">
    <div>
      <h1 id="capture-title">Create a lesson from a photo</h1>
      <p>Frame one page in good light. Leave out faces, names and personal details.</p>
      <input id="camera-photo" type="file" accept="image/*" capture="environment" hidden ref={camera} onChange={selectPhoto} />
      <input id="file-photo" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden ref={picker} onChange={selectPhoto} />
      <div className="capture-actions">
        <button className={preview ? 'secondary' : 'primary'} onClick={() => camera.current?.click()} disabled={!!status}>
          {preview ? 'Retake photo' : 'Take photo'}
        </button>
        <button className="secondary" onClick={() => picker.current?.click()} disabled={!!status}>
          {preview ? 'Replace photo' : 'Choose photo'}
        </button>
      </div>
      {preview && <button className="link" disabled={!!status} onClick={removePhoto}>Remove photo</button>}
      {!preview && feedback}
    </div>
    {preview && <>
      <img src={preview} alt="Page preview" />
      <div>
        <label>Lesson language
          <select value={lang} disabled={!!status} onChange={event => setLang(language.parse(event.target.value))}>
            {language.options.map(key => <option key={key} value={key} lang={key}>{languages[key]}</option>)}
          </select>
        </label>
        <p>When you generate a lesson, AI processes this photo on this computer. The app doesn’t save the photo.</p>
        <label className="consent">
          <input type="checkbox" checked={consent} disabled={!!status} onChange={event => setConsent(event.target.checked)} />
          I agree to local AI processing of this photo.
        </label>
        {feedback}
        {!online && <p>Generation needs a connection. Your saved lessons remain available offline.</p>}
        <button className="primary" disabled={!consent || !!status || !online} onClick={generate}>Generate lesson</button>
      </div>
    </>}
  </section>
}
