import { describe, expect, it, vi } from 'vitest'
import publicApi from '../../api/lesson.js'
import { samples } from '../../src/features/generate/samples.js'
import { ApiError, type LLMProvider } from '../../src/lib/llm/provider.js'
import { maxBodySize, responseSchema } from '../../src/lib/schema.js'
import { createLessonHandler } from '../../src/server/lesson.js'
import { createLimiter, isPreparedJpeg } from '../../src/server/limits.js'
import { developmentProvider, isPrivateRequest } from '../../src/server/provider.js'

// A 1x1 black JPEG. No camera data or network requests in unit tests.
const image = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKAP/2Q=='
const url = 'http://localhost:5173/api/lesson'
const body = JSON.stringify({ image, lessonLang: 'ro' })
const ip = '127.0.0.1'
const env = { VITE_DEMO_MODE: 'live', LLM_PROVIDER: 'ollama', LLM_MODEL: 'qwen3-vl:4b-instruct' }
const { sourceText, lesson } = samples[0]
const { title, glossary, summary, questions } = lesson
const output = {
  sourceText, title, glossary, summary,
  questions: questions.map(({ prompt, options, correctIndex, explanation }) =>
    ({ prompt, options, correctIndex, explanation })),
}

function post(payload: BodyInit = body, headers: Record<string, string> = {}) {
  return new Request(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: payload,
  })
}

function setup() {
  const generateLesson = vi.fn<LLMProvider['generateLesson']>().mockResolvedValue(output)
  const handle = createLessonHandler({ generateLesson })
  return { generateLesson, send: (request = post()) => handle(request, ip) }
}

async function checkError(response: Response, status: number, error: string) {
  expect(response.status).toBe(status)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(responseSchema.parse(await response.json())).toEqual({ error })
}

describe('Provider gate', () => {
  it('disables public generation without touching the request body', async () => {
    const request = post('malformed')
    await checkError(await publicApi.fetch(request), 503, 'service_unavailable')
    expect(request.bodyUsed).toBe(false)
    await checkError(await createLessonHandler()(request, ip), 503, 'service_unavailable')
    expect(request.bodyUsed).toBe(false)
  })

  it('only enables explicitly configured local development', () => {
    expect(developmentProvider('development', env)).toBeDefined()
    expect(developmentProvider('production', env)).toBeUndefined()
    expect(developmentProvider('development', {})).toBeUndefined()
    for (const mismatch of [{ VITE_DEMO_MODE: 'samples' }, { LLM_MODEL: 'other' }, { LLM_MODEL: 'qwen3-vl:4b' },
      { LLM_PROVIDER: 'disabled' }, { LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'test' }]) {
      expect(developmentProvider('development', { ...env, ...mismatch })).toBeUndefined()
    }
  })

  it('requires a loopback connection, local host and matching origin', () => {
    const headers = { host: 'localhost:5173', origin: 'http://localhost:5173' }
    expect(isPrivateRequest(ip, headers)).toBe(true)
    expect(isPrivateRequest('::1', { host: '[::1]:5173', origin: 'http://[::1]:5173' })).toBe(true)
    expect(isPrivateRequest('192.0.2.1', headers)).toBe(false)
    expect(isPrivateRequest(ip, { host: headers.host })).toBe(false)
    expect(isPrivateRequest(ip, { ...headers, origin: 'http://localhost:5174' })).toBe(false)
    expect(isPrivateRequest(ip, { ...headers, origin: 'https://localhost:5173' })).toBe(false)
    expect(isPrivateRequest(ip, { ...headers, 'sec-fetch-site': 'cross-site' })).toBe(false)
    expect(isPrivateRequest(ip, { host: 'localhost.test', origin: 'http://localhost.test' })).toBe(false)
  })
})

describe('Lesson API', () => {
  it('returns a validated lesson with server metadata and no source text', async () => {
    const { send, generateLesson } = setup()
    const response = await send()
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(responseSchema.parse(await response.json())).toEqual({
      lesson: { ...lesson, createdAt: expect.any(String) },
    })
    expect(generateLesson).toHaveBeenCalledExactlyOnceWith({
      image, lessonLang: 'ro', signal: expect.any(AbortSignal), repair: false,
    })
  })

  it('requires JSON POST and exactly one supported source', async () => {
    const { send, generateLesson } = setup()
    const wrongMethod = await send(new Request(url))
    await checkError(wrongMethod, 405, 'bad_request')
    expect(wrongMethod.headers.get('Allow')).toBe('POST')
    for (const request of [
      post('{'), post(body, { 'Content-Type': 'text/plain' }),
      post(JSON.stringify({ lessonLang: 'ro', image: '!' })),
      post(JSON.stringify({ lessonLang: 'ro', image: '/9j/AAAAAAAAAAAA/9k=' })),
      post(JSON.stringify({ lessonLang: 'xx', image })),
      post(JSON.stringify({ lessonLang: 'ro', image, wikipedia: { title: 'Water', lang: 'en' } })),
    ]) await checkError(await send(request), 400, 'bad_request')
    expect(generateLesson).not.toHaveBeenCalled()
  })

  it('bounds JPEG dimensions and rejects broken segment lengths', () => {
    const bytes = Buffer.from(image, 'base64')
    const frame = bytes.indexOf(Buffer.from([0xff, 0xc0]))
    bytes.writeUInt16BE(1600, frame + 5)
    expect(isPreparedJpeg(bytes.toString('base64'))).toBe(true)
    bytes.writeUInt16BE(1601, frame + 5)
    expect(isPreparedJpeg(bytes.toString('base64'))).toBe(false)
    bytes.writeUInt16BE(1, frame + 5)
    bytes.writeUInt16BE(0, frame + 2)
    expect(isPreparedJpeg(bytes.toString('base64'))).toBe(false)
  })

  it('rejects both declared and streamed oversize requests', async () => {
    const { send, generateLesson } = setup()
    const declared = post(body, { 'Content-Length': String(maxBodySize + 1) })
    await checkError(await send(declared), 413, 'image_too_large')
    expect(declared.bodyUsed).toBe(false)
    await checkError(await send(post(new Uint8Array(maxBodySize + 1))), 413, 'image_too_large')
    expect(generateLesson).not.toHaveBeenCalled()
  })

  it('repairs invalid output once under the original timeout', async () => {
    const { send, generateLesson } = setup()
    generateLesson.mockResolvedValueOnce({ ...output, questions: [] })
    expect((await send()).status).toBe(200)
    expect(generateLesson.mock.calls.map(([input]) => input.repair)).toEqual([false, true])
    expect(generateLesson.mock.calls[1][0].repairIssues).toContain('questions (too_small)')
    expect(generateLesson.mock.calls[0][0].signal).toBe(generateLesson.mock.calls[1][0].signal)
  })

  it('passes safe field-level hints without copying source or invalid values', async () => {
    const { send, generateLesson } = setup()
    generateLesson.mockResolvedValueOnce({ ...output, summary: 'secret source words' })
    expect((await send()).status).toBe(200)
    const hints = generateLesson.mock.calls[1][0].repairIssues
    expect(hints).toEqual(['summary (word_count: 3, need 80-150)'])
    expect(hints?.join(' ')).not.toMatch(/secret|source|words/i)
  })

  it('rejects invalid repairs and never accepts supplied metadata', async () => {
    const { send, generateLesson } = setup()
    generateLesson.mockResolvedValue({ ...output, id: lesson.id })
    await checkError(await send(), 502, 'invalid_model_output')
    expect(generateLesson).toHaveBeenCalledTimes(2)
  })

  it('returns actionable errors without repairing unreadable or throttled requests', async () => {
    const { send, generateLesson } = setup()
    generateLesson.mockResolvedValueOnce({ error: 'unreadable_source' })
    await checkError(await send(), 422, 'unreadable_source')
    generateLesson.mockRejectedValueOnce(new ApiError('rate_limited'))
    await checkError(await send(), 429, 'rate_limited')
    generateLesson.mockRejectedValueOnce(new Error('private upstream details'))
    await checkError(await send(), 503, 'service_unavailable')
    expect(generateLesson).toHaveBeenCalledTimes(3)
  })

  it('terminates generation after 25 seconds without a repair', async () => {
    const { send, generateLesson } = setup()
    const timer = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal)
    try {
      generateLesson.mockImplementationOnce(async ({ signal }) => {
        timer.abort()
        signal.throwIfAborted()
      })
      await checkError(await send(), 504, 'upstream_timeout')
      expect(timeout).toHaveBeenCalledWith(25_000)
      expect(generateLesson).toHaveBeenCalledTimes(1)
    } finally {
      timeout.mockRestore()
    }
  })

  it('limits requests before reading the next body', async () => {
    const { send } = setup()
    for (let i = 0; i < 10; i++) expect((await send(post('{'))).status).toBe(400)
    const request = post()
    const response = await send(request)
    await checkError(response, 429, 'rate_limited')
    expect(response.headers.get('Retry-After')).toBe('60')
    expect(request.bodyUsed).toBe(false)
  })

  it('isolates IP buckets and restores one token per minute', () => {
    const limit = createLimiter()
    for (let i = 0; i < 10; i++) limit(ip, 0)
    expect(() => limit(ip, 59_999)).toThrow('rate_limited')
    limit('::1', 59_999)
    limit(ip, 60_000)
    expect(() => limit(ip, 60_001)).toThrow('rate_limited')
  })
})
