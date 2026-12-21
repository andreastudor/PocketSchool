import { describe, expect, it, vi } from 'vitest'
import { MAX_WIKI_EXTRACT, parseWikiInput } from '../../src/lib/wiki'
import { createWikiHandler } from '../../src/server/wiki'

const longText = Array.from({ length: 110 }, (_, i) => `word${i}`).join(' ')

describe('parseWikiInput', () => {
  it('accepts plain titles using the selected fallback language', () => {
    expect(parseWikiInput('Photosynthesis', 'en')).toEqual({ ok: true, title: 'Photosynthesis', lang: 'en' })
    expect(parseWikiInput('Circuitul_apei', 'ro')).toEqual({ ok: true, title: 'Circuitul apei', lang: 'ro' })
  })

  it('normalizes allowlisted Wikipedia URLs and extracts language from host', () => {
    expect(parseWikiInput('https://fr.wikipedia.org/wiki/Volcan', 'en'))
      .toEqual({ ok: true, title: 'Volcan', lang: 'fr' })
    expect(parseWikiInput('https://ro.wikipedia.org/wiki/Circuitul_apei', 'en'))
      .toEqual({ ok: true, title: 'Circuitul apei', lang: 'ro' })
  })

  it.each([
    'https://de.wikipedia.org/wiki/Vulkan',
    'https://evil.example/wiki/Volcan',
    'http://en.wikipedia.org/wiki/Volcano',
    'https://user:pass@en.wikipedia.org/wiki/Volcano',
    'https://en.wikipedia.org:8443/wiki/Volcano',
  ])('rejects disallowed URL %s', url => {
    expect(parseWikiInput(url, 'en')).toEqual({ ok: false, error: 'unsupported_host' })
  })

  it.each([
    '',
    '   ',
    'https://en.wikipedia.org/w/api.php',
    'https://en.wikipedia.org/wiki/Special:Search',
    'https://en.wikipedia.org/wiki/A/B',
  ])('rejects invalid input %s', value => {
    expect(parseWikiInput(value, 'en')).toEqual({ ok: false, error: 'invalid_input' })
  })
})

describe('createWikiHandler', () => {
  it('fails closed with 503 when disabled and 405 on wrong method', async () => {
    const disabled = createWikiHandler({ enabled: false })
    expect((await disabled(new Request('http://localhost/api/wiki?query=Water&lang=en'), '1.1.1.1')).status).toBe(503)

    const enabled = createWikiHandler({ enabled: true })
    const post = await enabled(new Request('http://localhost/api/wiki?query=Water&lang=en', { method: 'POST' }), '1.1.1.1')
    expect(post.status).toBe(405)
    expect(post.headers.get('Allow')).toBe('GET')
  })

  it('rejects foreign hosts, duplicate params, disambiguation, missing, and short articles', async () => {
    const handler = createWikiHandler({
      enabled: true,
      fetcher: vi.fn(async (input) => {
        const url = new URL(String(input))
        const title = url.searchParams.get('titles')
        if (title === 'Missing') return Response.json({ query: { pages: [{ missing: true, title }] } })
        if (title === 'Disambig') {
          return Response.json({ query: { pages: [{ title, extract: longText, pageprops: { disambiguation: '' } }] } })
        }
        return Response.json({ query: { pages: [{ title, extract: 'Too short extract.' }] } })
      }),
    })
    expect((await handler(new Request('http://localhost/api/wiki?query=https://de.wikipedia.org/wiki/A&lang=en'), '1.1.1.1')).status).toBe(400)
    expect((await handler(new Request('http://localhost/api/wiki?query=A&query=B&lang=en'), '1.1.1.1')).status).toBe(400)
    expect((await handler(new Request('http://localhost/api/wiki?query=Missing&lang=en'), '1.1.1.1')).status).toBe(404)
    expect((await handler(new Request('http://localhost/api/wiki?query=Disambig&lang=en'), '1.1.1.1')).status).toBe(422)
    expect((await handler(new Request('http://localhost/api/wiki?query=Short&lang=en'), '1.1.1.1')).status).toBe(422)
  })

  it('returns bounded extract and full CC BY-SA 4.0 attribution', async () => {
    const huge = ('Photosynthesis converts light energy into chemical energy. ').repeat(400)
    const fetcher = vi.fn(async () => Response.json({
      query: {
        pages: [{
          title: 'Photosynthesis',
          extract: huge,
          revisions: [{ revid: 12345678 }],
        }],
      },
    }))
    const handler = createWikiHandler({ enabled: true, fetcher })
    const res = await handler(new Request('http://localhost/api/wiki?query=Photosynthesis&lang=en'), '1.1.1.1')
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    const data = await res.json() as { article: { title: string, extract: string, truncated: boolean, attribution: { sourceUrl: string, revisionUrl: string, contributorsUrl: string, licenseName: string } } }
    expect(data.article.title).toBe('Photosynthesis')
    expect(data.article.extract.length).toBeLessThanOrEqual(MAX_WIKI_EXTRACT)
    expect(data.article.truncated).toBe(true)
    expect(data.article.attribution.sourceUrl).toBe('https://en.wikipedia.org/wiki/Photosynthesis')
    expect(data.article.attribution.revisionUrl).toBe('https://en.wikipedia.org/w/index.php?oldid=12345678')
    expect(data.article.attribution.contributorsUrl).toBe('https://en.wikipedia.org/w/index.php?title=Photosynthesis&action=history')
    expect(data.article.attribution.licenseName).toBe('CC BY-SA 4.0')
    expect(fetcher).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/en\.wikipedia\.org\/w\/api\.php\?/),
      expect.objectContaining({ redirect: 'error' }),
    )
  })

  it('enforces per-IP rate limiting and upstream timeout', async () => {
    let time = 1000
    const handler = createWikiHandler({
      enabled: true,
      now: () => time,
      fetcher: async () => Response.json({ query: { pages: [{ title: 'Water', extract: longText }] } }),
    })
    for (let i = 0; i < 15; i++) {
      expect((await handler(new Request('http://localhost/api/wiki?query=Water&lang=en'), '2.2.2.2')).status).toBe(200)
    }
    const throttled = await handler(new Request('http://localhost/api/wiki?query=Water&lang=en'), '2.2.2.2')
    expect(throttled.status).toBe(429)
    expect(throttled.headers.get('Retry-After')).toBe('60')
    time += 61_000
    expect((await handler(new Request('http://localhost/api/wiki?query=Water&lang=en'), '2.2.2.2')).status).toBe(200)

    const slow = createWikiHandler({
      enabled: true,
      timeoutMs: 20,
      fetcher: async (_url, init) => await new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
      }),
    })
    expect((await slow(new Request('http://localhost/api/wiki?query=Water&lang=en'), '3.3.3.3')).status).toBe(504)
  })
})
