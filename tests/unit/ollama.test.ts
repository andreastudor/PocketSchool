import { afterEach, describe, expect, it, vi } from 'vitest'
import { ollamaModel, ollamaProvider } from '../../src/lib/llm/ollama.js'

const input = {
  image: 'mock-image',
  lessonLang: 'ro' as const,
  signal: new AbortController().signal,
  repair: false,
}

afterEach(() => vi.unstubAllGlobals())

describe('Ollama adapter', () => {
  it('uses the explicit instruct model on the fixed local address', async () => {
    const result = { error: 'unreadable_source' }
    const upstream = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      done: true, done_reason: 'stop', message: { content: JSON.stringify({ readable: false, sourceText: '', title: '', summary: '', glossary: [], questions: [] }) },
    }))
    vi.stubGlobal('fetch', upstream)
    expect(await ollamaProvider().generateLesson(input)).toEqual(result)
    const [url, options] = upstream.mock.calls[0]
    expect(url).toBe('http://127.0.0.1:11434/api/chat')
    expect(options).toMatchObject({ redirect: 'error', signal: input.signal })
    expect(JSON.parse(String(options?.body))).toMatchObject({
      model: ollamaModel,
      stream: false,
      messages: [
        { role: 'system' },
        { role: 'user', images: [input.image], content: expect.stringContaining('Română') },
      ],
    })
  })

  it('discards truncated or malformed results so the handler can repair', async () => {
    const upstream = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({
        done: true, done_reason: 'length', message: { content: '{}' },
      }))
      .mockResolvedValueOnce(Response.json({
        done: true, done_reason: 'stop', message: { content: '{' },
      }))
    vi.stubGlobal('fetch', upstream)
    const provider = ollamaProvider()
    expect(await provider.generateLesson(input)).toBeNull()
    expect(await provider.generateLesson({ ...input, repair: true, repairIssues: ['summary (custom)'] })).toBeNull()
    expect(JSON.parse(String(upstream.mock.calls[1][1]?.body)).messages[1].content)
      .toContain('Repair')
    expect(JSON.parse(String(upstream.mock.calls[1][1]?.body)).messages[1].content)
      .toContain('Invalid fields: summary (custom)')
  })
})
