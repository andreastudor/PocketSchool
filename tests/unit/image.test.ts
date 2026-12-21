import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fittedSize } from '../../src/features/generate/image'
import { requestLesson } from '../../src/features/generate/request'
import { samples } from '../../src/features/generate/samples'
import { maxBodySize } from '../../src/lib/schema'

const db = vi.hoisted(() => ({
  findByAlias: vi.fn(),
  saveLesson: vi.fn(),
  storageWarning: 'This lesson is available now, but could not be saved on this device.',
}))
vi.mock('../../src/lib/db', () => db)

beforeEach(() => {
  db.findByAlias.mockReset().mockResolvedValue(undefined)
  db.saveLesson.mockReset().mockImplementation(async lesson => lesson)
})
afterEach(() => vi.unstubAllGlobals())

it.each([
  [4032, 3024, 1600, 1200],
  [2400, 3600, 1067, 1600],
  [1024, 768, 1024, 768],
  [1600, 1600, 1600, 1600],
] as const)('fits %i × %i without upscaling', (w, h, width, height) => {
  expect(fittedSize(w, h)).toEqual({ width, height })
})

const signal = new AbortController().signal
const prefix = 'data:image/jpeg;base64,'

it('rejects an oversized serialized request before sending a photo', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const preview = prefix + 'A'.repeat(maxBodySize - 4)
  expect(await requestLesson(preview, 'ro', signal)).toEqual({ error: 'image_too_large' })
  expect(fetch).not.toHaveBeenCalled()
})

it('sends only the encoded image and selected language and validates the lesson', async () => {
  const { lesson } = samples[0]
  const fetch = vi.fn().mockResolvedValue(Response.json({ lesson }))
  vi.stubGlobal('fetch', fetch)
  expect(await requestLesson(prefix + 'abcd', 'ro', signal)).toEqual({ lesson })
  expect(fetch).toHaveBeenCalledWith('/api/lesson', expect.objectContaining({
    method: 'POST', signal, body: JSON.stringify({ image: 'abcd', lessonLang: 'ro' }),
  }))
  expect(db.saveLesson).toHaveBeenCalledWith(lesson, expect.stringMatching(/^[a-f0-9]{64}$/))
})

it('reuses a saved lesson matched by alias without calling the API', async () => {
  const { lesson } = samples[0]
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  db.findByAlias.mockResolvedValue(lesson)
  expect(await requestLesson(prefix + 'abcd', 'ro', signal)).toEqual({ lesson })
  expect(fetch).not.toHaveBeenCalled()
  expect(db.saveLesson).not.toHaveBeenCalled()
})

it('returns the validated lesson with a warning when local storage fails', async () => {
  const { lesson } = samples[0]
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ lesson })))
  db.saveLesson.mockRejectedValue(new Error('QuotaExceededError'))
  expect(await requestLesson(prefix + 'abcd', 'ro', signal)).toEqual({
    lesson, warning: db.storageWarning,
  })
})

it.each([
  [413, 'Too large', 'image_too_large'],
  [429, 'Please wait', 'rate_limited'],
  [504, 'Gateway timeout', 'upstream_timeout'],
  [422, '{"error":"unreadable_source"}', 'unreadable_source'],
  [200, '{"lesson":{}}', 'invalid_model_output'],
  [200, JSON.stringify({ lesson: samples[1].lesson }), 'invalid_model_output'],
  [503, 'Unavailable', 'service_unavailable'],
])('handles HTTP %i with validated errors', async (status, body, error) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: Number(status) })))
  expect(await requestLesson(prefix + 'abcd', 'ro', signal)).toEqual({ error })
})
