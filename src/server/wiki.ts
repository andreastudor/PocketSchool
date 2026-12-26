import {
  MAX_WIKI_EXTRACT,
  MIN_WIKI_WORDS,
  parseWikiInput,
  wikiArticleSchema,
  wikiErrorStatus,
  wikiHosts,
  wikiInputSchema,
  type WikiArticle,
  type WikiErrorCode,
} from '../lib/wiki.js'
import type { Language } from '../lib/schema.js'

const MAX_RESPONSE = 512 * 1024
const LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/'
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export class WikiError extends Error {
  constructor(readonly code: WikiErrorCode) { super(code) }
}

async function boundedJSON(response: Response, signal: AbortSignal): Promise<unknown> {
  if (!response.body || Number(response.headers.get('content-length')) > MAX_RESPONSE) {
    throw new WikiError('service_unavailable')
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  const cancel = () => { void reader.cancel().catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    while (true) {
      signal.throwIfAborted()
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_RESPONSE) {
        cancel()
        throw new WikiError('service_unavailable')
      }
      chunks.push(value)
    }
    signal.throwIfAborted()
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } finally {
    signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

function truncateExtract(raw: string): { extract: string, truncated: boolean } {
  const clean = raw.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (clean.length <= MAX_WIKI_EXTRACT) return { extract: clean, truncated: false }
  const slice = clean.slice(0, MAX_WIKI_EXTRACT)
  const lastBreak = Math.max(slice.lastIndexOf('\n\n'), slice.lastIndexOf('. '))
  const cut = lastBreak > MAX_WIKI_EXTRACT * 0.6 ? lastBreak + (slice[lastBreak] === '.' ? 1 : 0) : MAX_WIKI_EXTRACT
  return { extract: slice.slice(0, cut).trim(), truncated: true }
}

interface MediaWikiResponse {
  query?: {
    pages?: Array<{
      missing?: boolean
      title?: string
      extract?: string
      fullurl?: string
      pageprops?: { disambiguation?: string }
      revisions?: Array<{ revid?: number }>
    }>
  }
}

export async function fetchWikiArticle(
  rawQuery: string,
  fallbackLang: Language,
  {
    fetcher = fetch,
    signal,
  }: { fetcher?: typeof fetch, signal: AbortSignal },
): Promise<WikiArticle> {
  const normalized = parseWikiInput(rawQuery, fallbackLang)
  if (!normalized.ok) throw new WikiError(normalized.error)

  const host = wikiHosts[normalized.lang]
  const apiUrl = new URL(`https://${host}/w/api.php`)
  apiUrl.search = new URLSearchParams({
    action: 'query',
    prop: 'extracts|info|revisions|pageprops',
    explaintext: '1',
    exsectionformat: 'plain',
    inprop: 'url',
    rvprop: 'ids',
    ppprop: 'disambiguation',
    redirects: '1',
    format: 'json',
    formatversion: '2',
    titles: normalized.title,
  }).toString()

  const response = await fetcher(apiUrl.toString(), {
    signal,
    redirect: 'error',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'PocketSchool-Education/1.0 (Cosmo Hacks 2026)',
    },
  })
  if (response.status === 429) throw new WikiError('rate_limited')
  if (!response.ok) throw new WikiError('service_unavailable')
  const data = await boundedJSON(response, signal) as MediaWikiResponse
  const page = data?.query?.pages?.[0]
  if (!page || page.missing || !page.title) throw new WikiError('not_found')
  if (page.pageprops && 'disambiguation' in page.pageprops) throw new WikiError('disambiguation')
  const rawExtract = typeof page.extract === 'string' ? page.extract : ''
  const { extract, truncated } = truncateExtract(rawExtract)
  const wordCount = extract ? extract.split(/\s+/u).length : 0
  if (wordCount < MIN_WIKI_WORDS) throw new WikiError('too_short')

  const encodedTitle = encodeURIComponent(page.title.replace(/ /g, '_'))
  const sourceUrl = `https://${host}/wiki/${encodedTitle}`
  const rawRev = page.revisions?.[0]?.revid
  const revisionId = typeof rawRev === 'number' && Number.isInteger(rawRev) && rawRev > 0 ? rawRev : null
  const revisionUrl = revisionId
    ? `https://${host}/w/index.php?oldid=${revisionId}`
    : sourceUrl
  const contributorsUrl = `https://${host}/w/index.php?title=${encodedTitle}&action=history`
  return wikiArticleSchema.parse({
    lang: normalized.lang,
    title: page.title,
    extract,
    wordCount,
    truncated,
    attribution: {
      sourceUrl,
      revisionId,
      revisionUrl,
      contributorsUrl,
      licenseName: 'CC BY-SA 4.0',
      licenseUrl: LICENSE_URL,
      adaptationNotice: `Adapted from Wikipedia (${normalized.lang.toUpperCase()}) contributors under CC BY-SA 4.0.`,
    },
  })
}

export function createWikiHandler({
  enabled,
  fetcher = fetch,
  now = Date.now,
  timeoutMs = 8000,
}: {
  enabled: boolean
  fetcher?: typeof fetch
  now?: () => number
  timeoutMs?: number
}) {
  const limits = new Map<string, { count: number, until: number }>()
  return async (request: Request, ip: string) => {
    if (!enabled) return reply({ error: 'service_unavailable' }, 503)
    if (request.method !== 'GET') {
      const response = reply({ error: 'invalid_input' }, 405)
      response.headers.set('Allow', 'GET')
      return response
    }
    const url = new URL(request.url)
    if (url.search.length > 512) return reply({ error: 'invalid_input' }, 400)
    const params = [...url.searchParams]
    if (new Set(params.map(([key]) => key)).size !== params.length) return reply({ error: 'invalid_input' }, 400)
    const parsedInput = wikiInputSchema.safeParse(Object.fromEntries(params))
    if (!parsedInput.success) return reply({ error: 'invalid_input' }, 400)
    const normalized = parseWikiInput(parsedInput.data.query, parsedInput.data.lang)
    if (!normalized.ok) return reply({ error: normalized.error }, wikiErrorStatus[normalized.error])

    const time = now()
    if (limits.size >= 5000) {
      for (const [key, value] of limits) if (value.until <= time) limits.delete(key)
    }
    const prev = limits.get(ip)
    if ((prev && prev.until > time && prev.count >= 15) || (!prev && limits.size >= 5000)) {
      const response = reply({ error: 'rate_limited' }, 429)
      response.headers.set('Retry-After', '60')
      return response
    }
    limits.set(ip, prev && prev.until > time ? { ...prev, count: prev.count + 1 } : { count: 1, until: time + 60_000 })

    const timeout = AbortSignal.timeout(timeoutMs)
    const signal = AbortSignal.any([request.signal, timeout])
    try {
      const article = await fetchWikiArticle(parsedInput.data.query, parsedInput.data.lang, { fetcher, signal })
      return reply({ article })
    } catch (error) {
      if (timeout.aborted) return reply({ error: 'upstream_timeout' }, 504)
      if (error instanceof WikiError) return reply({ error: error.code }, wikiErrorStatus[error.code])
      return reply({ error: 'service_unavailable' }, 503)
    }
  }
}
