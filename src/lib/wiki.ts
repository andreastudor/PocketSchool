import { z } from 'zod'
import { language, type Language } from './schema.js'

export const MAX_WIKI_EXTRACT = 16_000
export const MIN_WIKI_WORDS = 80
export const wikiHosts: Record<Language, string> = {
  en: 'en.wikipedia.org',
  ro: 'ro.wikipedia.org',
  fr: 'fr.wikipedia.org',
}

export const wikiErrorStatus = {
  invalid_input: 400,
  unsupported_host: 400,
  not_found: 404,
  disambiguation: 422,
  too_short: 422,
  rate_limited: 429,
  upstream_timeout: 504,
  service_unavailable: 503,
} as const
export type WikiErrorCode = keyof typeof wikiErrorStatus

export const wikiInputSchema = z.strictObject({
  query: z.string().trim().min(1).max(300),
  lang: language,
})

export const wikiArticleSchema = z.strictObject({
  lang: language,
  title: z.string().trim().min(1).max(300),
  extract: z.string().trim().min(1).max(MAX_WIKI_EXTRACT),
  wordCount: z.number().int().min(MIN_WIKI_WORDS),
  truncated: z.boolean(),
  attribution: z.strictObject({
    sourceUrl: z.string().url(),
    revisionId: z.number().int().positive().nullable(),
    revisionUrl: z.string().url(),
    contributorsUrl: z.string().url(),
    licenseName: z.literal('CC BY-SA 4.0'),
    licenseUrl: z.literal('https://creativecommons.org/licenses/by-sa/4.0/'),
    adaptationNotice: z.string().trim().min(1).max(300),
  }),
})
export type WikiArticle = z.infer<typeof wikiArticleSchema>

export const wikiResponseSchema = z.union([
  z.strictObject({ article: wikiArticleSchema }),
  z.strictObject({ error: z.enum(Object.keys(wikiErrorStatus) as WikiErrorCode[]) }),
])

export function parseWikiInput(rawQuery: string, fallbackLang: Language):
  | { ok: true, title: string, lang: Language }
  | { ok: false, error: 'invalid_input' | 'unsupported_host' } {
  const query = rawQuery.trim()
  if (!query || query.length > 300) return { ok: false, error: 'invalid_input' }
  if (/^https?:\/\//i.test(query)) {
    let url: URL
    try { url = new URL(query) } catch { return { ok: false, error: 'invalid_input' } }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) {
      return { ok: false, error: 'unsupported_host' }
    }
    const matched = (Object.entries(wikiHosts) as [Language, string][])
      .find(([, host]) => host === url.hostname.toLowerCase())
    if (!matched) return { ok: false, error: 'unsupported_host' }
    const prefix = '/wiki/'
    if (!url.pathname.startsWith(prefix)) return { ok: false, error: 'invalid_input' }
    const rawTitle = url.pathname.slice(prefix.length)
    let title: string
    try { title = decodeURIComponent(rawTitle).replace(/_/g, ' ').trim() }
    catch { return { ok: false, error: 'invalid_input' } }
    if (!title || title.includes('/') || title.startsWith('Special:')) {
      return { ok: false, error: 'invalid_input' }
    }
    return { ok: true, title, lang: matched[0] }
  }
  const normalized = query.replace(/_/g, ' ').trim()
  if (!normalized || normalized.includes('://')) return { ok: false, error: 'invalid_input' }
  return { ok: true, title: normalized, lang: fallbackLang }
}
