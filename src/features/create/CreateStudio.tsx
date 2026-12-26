import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { language, languages, maxImagesPerRequest, maxTextSourceLength, outputMode, type Language, type Lesson, type OutputMode } from '../../lib/schema'
import { wikiResponseSchema, type WikiArticle, type WikiErrorCode } from '../../lib/wiki'
import { preparePhoto, rotatePhoto90 } from '../generate/image'
import { messages, requestStudyMaterial, type StudyMaterialPayload } from '../generate/request'
import { extractPdfText, PdfError, type PdfExtractionResult } from '../generate/pdf'
import './create.css'

type SourceTab = 'image' | 'pdf' | 'text' | 'wikipedia' | 'sample'

interface Props {
  online: boolean
  liveAi: boolean
  cloudAi: boolean
  vision: boolean
  wikiEnabled: boolean
  openLesson: (lesson: Lesson, warning?: string, output?: OutputMode) => void
  openSamples: () => void
  onClose?: () => void
}

export default function CreateStudio({ online, liveAi, cloudAi, vision, wikiEnabled, openLesson, openSamples, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const uiLang = (language.safeParse(i18n.language).success ? i18n.language : 'en') as Language
  const [tab, setTab] = useState<SourceTab>('image')
  const [lessonLang, setLessonLang] = useState<Language>(uiLang)
  const [outputs, setOutputs] = useState<OutputMode>('pack')
  const [consent, setConsent] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const operation = useRef<AbortController>()

  // Image state
  const [photos, setPhotos] = useState<string[]>([])
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  // PDF state
  const pdfRef = useRef<HTMLInputElement>(null)
  const [pdfFile, setPdfFile] = useState<File>()
  const [pdfRange, setPdfRange] = useState('')
  const [pdfResult, setPdfResult] = useState<PdfExtractionResult>()
  const [draggingPdf, setDraggingPdf] = useState(false)

  // Text state
  const [pastedText, setPastedText] = useState('')

  // Wikipedia state
  const [wikiLang, setWikiLang] = useState<Language>(uiLang)
  const [wikiQuery, setWikiQuery] = useState('')
  const [wikiArticle, setWikiArticle] = useState<WikiArticle>()
  const [wikiError, setWikiError] = useState<WikiErrorCode | 'offline'>()
  const [wikiLoading, setWikiLoading] = useState(false)

  useEffect(() => () => operation.current?.abort(), [])

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return
    setError('')
    const room = maxImagesPerRequest - photos.length
    if (room <= 0) {
      setError(t('create.maxImages', { count: maxImagesPerRequest }))
      return
    }
    const controller = new AbortController()
    operation.current = controller
    setStatus(t('capture.preparing'))
    const added: string[] = []
    try {
      for (const file of Array.from(files).slice(0, room)) {
        added.push(await preparePhoto(file, controller.signal))
      }
      if (!controller.signal.aborted) setPhotos(prev => [...prev, ...added].slice(0, maxImagesPerRequest))
    } catch {
      if (!controller.signal.aborted) setError(t('capture.openError'))
    } finally {
      if (!controller.signal.aborted) setStatus('')
    }
  }

  async function processPdf(file: File, range = pdfRange) {
    setError('')
    setPdfFile(file)
    setPdfResult(undefined)
    operation.current?.abort()
    const controller = new AbortController()
    operation.current = controller
    setStatus(t('create.pdfProcessing'))
    try {
      const result = await extractPdfText(file, file.name, range, controller.signal, vision)
      if (!controller.signal.aborted) setPdfResult(result)
    } catch (err) {
      if (controller.signal.aborted) return
      const code = err instanceof PdfError ? err.code : 'invalid'
      setError(t(`create.pdfErrors.${code}`))
    } finally {
      if (!controller.signal.aborted) setStatus('')
    }
  }

  function handlePdfDrop(event: DragEvent) {
    event.preventDefault()
    setDraggingPdf(false)
    const file = event.dataTransfer.files?.[0]
    if (file) void processPdf(file)
  }

  async function fetchWiki() {
    if (!wikiQuery.trim() || wikiLoading) return
    if (!online) { setWikiError('offline'); return }
    setWikiLoading(true)
    setWikiError(undefined)
    setWikiArticle(undefined)
    try {
      const params = new URLSearchParams({ query: wikiQuery.trim(), lang: wikiLang })
      const response = await fetch('/api/wiki?' + params.toString(), { credentials: 'omit', redirect: 'error' })
      const parsed = wikiResponseSchema.safeParse(await response.json().catch(() => null))
      if (!parsed.success) { setWikiError('service_unavailable'); return }
      if ('error' in parsed.data) setWikiError(parsed.data.error)
      else setWikiArticle(parsed.data.article)
    } catch {
      setWikiError(navigator.onLine ? 'service_unavailable' : 'offline')
    } finally {
      setWikiLoading(false)
    }
  }

  const textWords = pastedText.trim() ? pastedText.trim().split(/\s+/u).length : 0

  function readyPayload(): StudyMaterialPayload | null {
    if (tab === 'image' && photos.length) {
      return { source: 'image', images: photos.map(p => p.slice(p.indexOf(',') + 1)), lessonLang, outputs }
    }
    if (tab === 'pdf' && pdfResult && (pdfResult.images ? vision : pdfResult.text.length >= 100)) {
      return {
        source: 'pdf',
        ...(pdfResult.images ? { images: pdfResult.images.map(image => image.split(',')[1]) } : { text: pdfResult.text }),
        fileName: pdfResult.fileName,
        pageRange: pdfResult.pageRange,
        pageCount: pdfResult.pageCount,
        lessonLang,
        outputs,
      }
    }
    if (tab === 'text' && pastedText.trim().length >= 100 && pastedText.length <= maxTextSourceLength) {
      return { source: 'text', text: pastedText.trim(), lessonLang, outputs }
    }
    if (tab === 'wikipedia' && wikiArticle) {
      return { source: 'wikipedia', query: wikiArticle.title, wikiLang: wikiArticle.lang, lessonLang, outputs }
    }
    return null
  }

  const payload = readyPayload()
  const canGenerate = Boolean(liveAi && (tab !== 'image' || vision) && online && consent && payload && !status)

  async function generate() {
    if (!canGenerate || !payload) return
    setError('')
    setStatus(t('create.generating'))
    const controller = new AbortController()
    operation.current = controller
    const timer = window.setTimeout(() => {
      controller.abort()
      setStatus('')
      setError(messages.upstream_timeout)
    }, 50_000)
    try {
      const result = await requestStudyMaterial(payload, controller.signal)
      if (controller.signal.aborted) return
      if ('error' in result) setError(messages[result.error])
      else openLesson(result.lesson, result.warning, outputs)
    } finally {
      window.clearTimeout(timer)
      if (!controller.signal.aborted) setStatus('')
    }
  }

  const tabs: { id: SourceTab, label: string }[] = [
    { id: 'image', label: t('create.tabs.image') },
    { id: 'pdf', label: t('create.tabs.pdf') },
    { id: 'text', label: t('create.tabs.text') },
    ...(wikiEnabled ? [{ id: 'wikipedia' as const, label: t('create.tabs.wikipedia') }] : []),
    { id: 'sample', label: t('create.tabs.sample') },
  ]

  return (
    <section className="panel create-studio" aria-labelledby="create-title">
      <div className="tutor-header">
        <h1 id="create-title">{t('create.title')}</h1>
        {onClose && <button className="link" onClick={onClose}>{t('app.allLessons')}</button>}
      </div>
      <p>{t('create.intro')}</p>

      {(!liveAi || (tab === 'image' && !vision)) && <p className="create-note" role="status">{t(liveAi ? 'create.visionUnavailable' : 'create.publicAiNotice')}</p>}

      <div className="create-tabs" role="group" aria-label={t('create.sourceLabel')}>
        {tabs.map(item => (
          <button
            key={item.id}
            type="button"
            className="create-tab"
            aria-pressed={tab === item.id}
            onClick={() => { setTab(item.id); setError('') }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'image' && (
        <div className="create-controls">
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e: ChangeEvent<HTMLInputElement>) => { void addPhotos(e.target.files); e.target.value = '' }} />
          <input ref={galleryRef} id="create-images" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden onChange={(e: ChangeEvent<HTMLInputElement>) => { void addPhotos(e.target.files); e.target.value = '' }} />
          <div className="create-actions">
            <button type="button" className="primary" disabled={!!status || photos.length >= maxImagesPerRequest} onClick={() => cameraRef.current?.click()}>
              {t('capture.takePhoto')}
            </button>
            <button type="button" className="review-again" disabled={!!status || photos.length >= maxImagesPerRequest} onClick={() => galleryRef.current?.click()}>
              {t('create.uploadImages')}
            </button>
          </div>
          <p className="meta">{t('create.imageLimit', { count: maxImagesPerRequest })}</p>
          {photos.length > 0 && (
            <div className="multi-preview">
              {photos.map((src, i) => (
                <div className="preview-card" key={i}>
                  <img src={src} alt={t('create.photoAlt', { index: i + 1 })} />
                  <div className="preview-card-actions">
                    <button type="button" aria-label={t('create.rotate')} onClick={() => void rotatePhoto90(src).then(r => setPhotos(p => p.map((x, idx) => idx === i ? r : x)))}>↻</button>
                    <button type="button" disabled={i === 0} aria-label={t('create.moveUp')} onClick={() => setPhotos(p => { const c = [...p]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c })}>←</button>
                    <button type="button" disabled={i === photos.length - 1} aria-label={t('create.moveDown')} onClick={() => setPhotos(p => { const c = [...p]; [c[i + 1], c[i]] = [c[i], c[i + 1]]; return c })}>→</button>
                    <button type="button" className="danger" aria-label={t('create.remove')} onClick={() => setPhotos(p => p.filter((_, idx) => idx !== i))}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'pdf' && (
        <div className="create-controls">
          <input ref={pdfRef} id="create-pdf" type="file" accept="application/pdf,.pdf" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void processPdf(f) }} />
          <div
            className={`drop-zone ${draggingPdf ? 'active' : ''}`}
            onDragOver={e => { e.preventDefault(); setDraggingPdf(true) }}
            onDragLeave={() => setDraggingPdf(false)}
            onDrop={handlePdfDrop}
          >
            <p>{t('create.pdfDrop')}</p>
            <button type="button" className="review-again" disabled={!!status} onClick={() => pdfRef.current?.click()}>
              {t('create.pdfChoose')}
            </button>
          </div>
          <label>{t('create.pdfRange')}
            <input id="create-pdf-range" type="text" value={pdfRange} placeholder="1-3" onChange={e => setPdfRange(e.target.value)} />
          </label>
          {pdfFile && pdfResult && (
            <>
              <p className="meta">
                <strong>{pdfResult.fileName}</strong> · {t('create.pdfMeta', { pages: pdfResult.pageCount, range: pdfResult.pageRange, words: pdfResult.wordCount })}
                {pdfResult.truncated && <> · {t('wiki.truncated')}</>}
              </p>
              {pdfResult.images ? <>
                <p>{t('create.pdfScanPreview')}</p>
                <div className="create-grid-2">
                  {pdfResult.images.map((image, index) => <img key={index} src={image} alt={t('create.pdfPagePreview', { number: index + 1 })} />)}
                </div>
              </> : <div className="create-preview-text">{pdfResult.text}</div>}
              <p className="create-note">{t('create.pdfNote')}</p>
            </>
          )}
          {pdfFile && !status && (
            <button type="button" className="link" onClick={() => void processPdf(pdfFile, pdfRange)}>{t('create.pdfReextract')}</button>
          )}
        </div>
      )}

      {tab === 'text' && (
        <div className="create-controls">
          <label htmlFor="create-text">{t('create.textLabel')}</label>
          <textarea
            id="create-text"
            value={pastedText}
            maxLength={maxTextSourceLength}
            placeholder={t('create.textPlaceholder')}
            onChange={e => setPastedText(e.target.value)}
          />
          <p className="meta">{t('create.wordCount', { count: textWords, max: maxTextSourceLength })}</p>
        </div>
      )}

      {tab === 'wikipedia' && (
        <div className="create-controls">
          <div className="create-grid-2">
            <label>{t('wiki.language')}
              <select value={wikiLang} onChange={e => setWikiLang(language.parse(e.target.value))}>
                {language.options.map(code => <option key={code} value={code} lang={code}>{languages[code]}</option>)}
              </select>
            </label>
            <label>{t('wiki.queryLabel')}
              <input type="text" value={wikiQuery} maxLength={300} placeholder={t('wiki.placeholder')} onChange={e => setWikiQuery(e.target.value)} />
            </label>
          </div>
          <div className="create-actions">
            <button type="button" className="review-again" disabled={!wikiQuery.trim() || wikiLoading || !online} onClick={() => void fetchWiki()}>
              {wikiLoading ? t('wiki.loading') : t('wiki.submit')}
            </button>
          </div>
          {wikiError && <p className="create-error" role="alert">{t(`wiki.errors.${wikiError}`)}</p>}
          {wikiArticle && (
            <>
              <div className="create-preview-text" lang={wikiArticle.lang}>
                <strong>{wikiArticle.title}</strong> ({t('wiki.words', { count: wikiArticle.wordCount })})
                {'\n\n'}{wikiArticle.extract}
              </div>
              <div className="create-note">
                {wikiArticle.attribution.adaptationNotice}{' '}
                <a className="link" href={wikiArticle.attribution.sourceUrl} target="_blank" rel="noopener noreferrer">{t('wiki.sourceLink')}</a> ·{' '}
                <a className="link" href={wikiArticle.attribution.revisionUrl} target="_blank" rel="noopener noreferrer">{t('wiki.revisionLink')}</a> ·{' '}
                <a className="link" href={wikiArticle.attribution.contributorsUrl} target="_blank" rel="noopener noreferrer">{t('wiki.contributorsLink')}</a> ·{' '}
                <a className="link" href={wikiArticle.attribution.licenseUrl} target="_blank" rel="noopener noreferrer">{wikiArticle.attribution.licenseName}</a>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'sample' && (
        <div className="create-controls">
          <p>{t('create.sampleBody')}</p>
          <button type="button" className="primary" onClick={openSamples}>{t('home.cta')}</button>
        </div>
      )}

      {tab !== 'sample' && (
        <>
          <div className="create-grid-2 create-controls">
            <label>{t('capture.lessonLanguage')}
              <select value={lessonLang} onChange={e => setLessonLang(language.parse(e.target.value))}>
                {language.options.map(code => <option key={code} value={code} lang={code}>{languages[code]}</option>)}
              </select>
            </label>
            <label>{t('create.outputLabel')}
              <select value={outputs} onChange={e => setOutputs(outputMode.parse(e.target.value))}>
                <option value="pack">{t('create.outputs.pack')}</option>
                <option value="lesson">{t('create.outputs.lesson')}</option>
                <option value="summary">{t('create.outputs.summary')}</option>
                <option value="flashcards">{t('create.outputs.flashcards')}</option>
                <option value="quiz">{t('create.outputs.quiz')}</option>
              </select>
            </label>
          </div>

          <label className="create-consent">
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>{t(cloudAi ? 'create.cloudConsent' : 'create.consent')}</span>
          </label>

          {status && (
            <div className="create-actions" role="status">
              <span>{status}</span>
              <button type="button" className="link" onClick={() => { operation.current?.abort(); setStatus('') }}>{t('capture.cancel')}</button>
            </div>
          )}
          {error && <p className="create-error" role="alert">{error}</p>}
          {!online && <p className="create-warn" role="status">{t('capture.offlineNote')}</p>}

          <div className="create-actions">
            <button type="button" className="primary" disabled={!canGenerate} onClick={() => void generate()}>
              {t('create.generate')}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
