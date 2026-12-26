import { describe, expect, it, vi } from 'vitest'
import { createChatHandler } from '../../src/server/chat'
import { openaiCompatProvider } from '../../src/lib/llm/openaiCompat'

describe('AI Tutor /api/chat handler', () => {
  it('fails closed with 503 when disabled and 405 on GET', async () => {
    const disabled = createChatHandler()
    expect((await disabled(new Request('http://localhost/api/chat', { method: 'POST' }), '1.1.1.1')).status).toBe(503)
    expect((await disabled(new Request('http://localhost/api/chat', { method: 'GET' }), '1.1.1.1')).status).toBe(405)
  })

  it('validates body and calls provider chat with activeQuiz context', async () => {
    const chat = vi.fn().mockResolvedValue('Think about what warms the puddle.')
    const handler = createChatHandler({ supportsChat: true, generateLesson: vi.fn(), chat })
    const bad = await handler(new Request('http://localhost/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [], lang: 'en' }),
    }), '1.1.1.1')
    expect(bad.status).toBe(400)

    const ok = await handler(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang: 'en',
        messages: [{ role: 'user', content: 'Give me a hint' }],
        context: { title: 'The water cycle', summary: 'Water moves.', glossary: [], activeQuiz: true },
      }),
    }), '1.1.1.1')
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ reply: 'Think about what warms the puddle.' })
    expect(chat).toHaveBeenCalledTimes(1)
  })

  it('openaiCompatProvider rejects images and returns reply for chat', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      choices: [{ message: { content: 'Evaporation turns liquid into vapor.' } }],
    }))
    vi.stubGlobal('fetch', fetcher)
    const provider = openaiCompatProvider('https://api.groq.com/openai/v1/chat/completions', 'sk-test', 'llama-test')
    expect(provider.supportsVision).toBe(false)
    await expect(provider.generateLesson({ image: 'abcd', lessonLang: 'en', repair: false, signal: new AbortController().signal }))
      .rejects.toMatchObject({ code: 'bad_request' })
    const reply = await provider.chat!({ messages: [{ role: 'user', content: 'Hi' }], lang: 'en', signal: new AbortController().signal })
    expect(reply).toContain('Evaporation')
    vi.unstubAllGlobals()
  })
})
