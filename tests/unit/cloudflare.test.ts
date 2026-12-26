import { afterEach, describe, expect, it, vi } from 'vitest'
import { serverProvider } from '../../src/server/provider'
import { cloudflareProvider } from '../../src/lib/llm/cloudflare'

afterEach(() => vi.unstubAllGlobals())

describe('public AI provider', () => {
  const account = '1'.repeat(32)
  const model = '@cf/google/gemma-4-26b-a4b-it'
  const token = 'placeholder'
  const cloudEnv = { LLM_PROVIDER: 'cloudflare', LLM_MODEL: model, CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_AI_TOKEN: token }

  it('requires explicit public activation and valid account, and makes vision optional', () => {
    expect(serverProvider(cloudEnv)).toBeUndefined()
    expect(serverProvider({ ...cloudEnv, PUBLIC_AI_ENABLED: 'true', CLOUDFLARE_ACCOUNT_ID: 'invalid' })).toBeUndefined()
    expect(serverProvider({ ...cloudEnv, PUBLIC_AI_ENABLED: 'true' })).toMatchObject({ supportsVision: false, supportsChat: true })
    expect(serverProvider({ ...cloudEnv, PUBLIC_AI_ENABLED: 'true', CLOUDFLARE_VISION_ENABLED: 'true' })).toMatchObject({ supportsVision: true })
  })

  it('sends images to the configured vision model and preserves its transcription', async () => {
    const sourceText = 'This is an original educational passage with enough distinct details to stand in for transcribed source material.'
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      choices: [{ message: { content: JSON.stringify({ readable: true, title: 'Clouds', sourceText }) } }],
    }))
    vi.stubGlobal('fetch', fetcher)
    const provider = cloudflareProvider(account, token, model, true)
    const input = { images: ['jpeg'], lessonLang: 'en' as const, repair: false, signal: new AbortController().signal }
    await expect(provider.generateLesson(input)).resolves.toMatchObject({ title: 'Clouds', sourceText })
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, request] = fetcher.mock.calls[0]
    expect(url).toContain('/ai/v1/chat/completions')
    const body = JSON.parse(request.body)
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: false })
    expect(body.response_format.type).toBe('json_schema')
    expect(body.response_format.json_schema.required).toContain('sourceText')
    expect(body.max_tokens).toBe(2000)
    expect(body.messages[1].content[1]).toEqual({
      type: 'image_url', image_url: { url: 'data:image/jpeg;base64,jpeg' },
    })
  })

  it('uses the entire article and omits the transcription field for Wikipedia', async () => {
    const sourceText = 'An article excerpt with its original facts, sections, and qualifications.'
    const fetcher = vi.fn().mockResolvedValue(Response.json({
      choices: [{ message: { content: '{"readable":true,"title":"Source"}' } }],
    }))
    vi.stubGlobal('fetch', fetcher)
    const provider = cloudflareProvider(account, token, model, true)
    const input = { sourceText, sourceKind: 'wikipedia' as const, lessonLang: 'en' as const, repair: false, signal: new AbortController().signal }
    await expect(provider.generateLesson(input)).resolves.toMatchObject({ title: 'Source', sourceText })
    const body = JSON.parse(fetcher.mock.calls[0][1].body)
    expect(body.response_format.json_schema.required).not.toContain('sourceText')
    expect(body.messages[1].content).toContain(sourceText)
    expect(body.max_tokens).toBe(1600)
  })
})
