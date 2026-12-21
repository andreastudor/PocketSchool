import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { language, languages, type Language } from '../../lib/schema'
import { wikiResponseSchema, type WikiArticle, type WikiErrorCode } from '../../lib/wiki'
import './wiki.css'

export default function Wikipedia({ online }: { online: boolean }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [lang, setLang] = useState<Language>('en')
  const [article, setArticle] = useState<WikiArticle>()
  const [error, setError] = useState<WikiErrorCode | 'offline'>()
  const [loading, setLoading] = useState(false)
  const controllerRef = useRef<AbortController>()

  useEffect(() => () => controllerRef.current?.abort(), [])

  async function lookup(event: FormEvent) {
    event.preventDefault()
    if (!query.trim() || loading) return
    if (!online) {
      setError('offline')
      return
    }
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setLoading(true)
    setError(undefined)
    setArticle(undefined)
    try {
      const params = new URLSearchParams({ query: query.trim(), lang })
      const response = await fetch('/api/wiki?' + params.toString(), {
        method: 'GET',
        signal: controller.signal,
        credentials: 'omit',
        redirect: 'error',
      })
      const parsed = wikiResponseSchema.safeParse(await response.json().catch(() => null))
      if (controller.signal.aborted) return
      if (!parsed.success) {
        setError('service_unavailable')
        return
      }
      if ('error' in parsed.data) setError(parsed.data.error)
      else setArticle(parsed.data.article)
    } catch {
      if (!controller.signal.aborted) setError(navigator.onLine ? 'service_unavailable' : 'offline')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return <section className="panel wiki-panel" aria-labelledby="wiki-title">
    <h2 id="wiki-title">{t('wiki.title')}</h2>
    <p>{t('wiki.intro')}</p>
    <form className="wiki-form" onSubmit={event => void lookup(event)}>
      <label htmlFor="wiki-lang">{t('wiki.language')}</label>
      <select id="wiki-lang" value={lang} disabled={loading} onChange={event => setLang(language.parse(event.target.value))}>
        {language.options.map(code => <option key={code} value={code} lang={code}>{languages[code]}</option>)}
      </select>
      <label htmlFor="wiki-query">{t('wiki.queryLabel')}</label>
      <input
        id="wiki-query"
        type="text"
        value={query}
        maxLength={300}
        disabled={loading}
        placeholder={t('wiki.placeholder')}
        onChange={event => setQuery(event.target.value)}
      />
      {!online && <p role="status">{t('wiki.offlineNotice')}</p>}
      <button className="primary" type="submit" disabled={!query.trim() || loading || !online}>
        {loading ? t('wiki.loading') : t('wiki.submit')}
      </button>
    </form>
    {error && <p role="alert" className="wiki-error">{t(`wiki.errors.${error}`)}</p>}
    {article && <article className="wiki-result">
      <div className="meta">
        <span lang={article.lang}>{languages[article.lang]}</span> · {t('wiki.words', { count: article.wordCount })}
        {article.truncated && <> · {t('wiki.truncated')}</>}
      </div>
      <h3 lang={article.lang}>{article.title}</h3>
      <p className="wiki-extract" lang={article.lang}>{article.extract}</p>
      <div className="wiki-attribution">
        <p><strong>{t('wiki.attributionHeading')}</strong></p>
        <p>{article.attribution.adaptationNotice}</p>
        <ul>
          <li><a className="link" href={article.attribution.sourceUrl} target="_blank" rel="noopener noreferrer">{t('wiki.sourceLink')}</a></li>
          <li><a className="link" href={article.attribution.revisionUrl} target="_blank" rel="noopener noreferrer">{t('wiki.revisionLink')}{article.attribution.revisionId ? ` (#${article.attribution.revisionId})` : ''}</a></li>
          <li><a className="link" href={article.attribution.contributorsUrl} target="_blank" rel="noopener noreferrer">{t('wiki.contributorsLink')}</a></li>
          <li><a className="link" href={article.attribution.licenseUrl} target="_blank" rel="noopener noreferrer">{article.attribution.licenseName}</a></li>
        </ul>
      </div>
      <p className="wiki-limit-note">{t('wiki.schemaLimit')}</p>
    </article>}
  </section>
}
