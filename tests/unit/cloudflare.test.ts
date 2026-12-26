import { afterEach, describe, expect, it, vi } from 'vitest'
import { serverProvider } from '../../src/server/provider'
import { cloudflareProvider } from '../../src/lib/llm/cloudflare'

afterEach(() => vi.unstubAllGlobals())

describe('public AI provider', () => {
  const account = '1'.repeat(32)
  const model = '@cf/meta/llama-3.1-8b-instruct'
  const token = 'placeholder'
  const cloudEnv = { LLM_PROVIDER: 'cloudflare', LLM_MODEL: model, CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_AI_TOKEN: token }

  it('requires explicit public activation and valid account, and makes vision optional', () => {
    expect(serverProvider(cloudEnv)).toBeUndefined()
    expect(serverProvider({ ...cloudEnv, PUBLIC_AI_ENABLED: 'true', CLOUDFLARE_ACCOUNT_ID: 'invalid' })).toBeUndefined()
    expect(serverProvider({ ...cloudEnv, PUBLIC_AI_ENABLED: 'true' })).toMatchObject({ supportsVision: false, supportsChat: true })
    expect(serverProvider({ ...cloudEnv, PUBLIC_AI_ENABLED: 'true', CLOUDFLARE_VISION_ENABLED: 'true' })).toMatchObject({ supportsVision: true })
  })

  it('converts an image to authoritative text and reuses the transcription on repair', async () => {
    const sourceText = 'This is an original educational passage about a cloud, with enough distinct details to stand in for transcribed source material.'
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ result: { answer: sourceText } }))
      .mockImplementation(async () => Response.json({ choices: [{ message: { content: '{"readable":true,"title":"Clouds"}' } }] }))
    vi.stubGlobal('fetch', fetcher)
    const provider = cloudflareProvider(account, token, model, true)
    const input = { images: ['jpeg'], lessonLang: 'en' as const, repair: false, signal: new AbortController().signal }
    await expect(provider.generateLesson(input)).resolves.toMatchObject({ title: 'Clouds', sourceText })
    await provider.generateLesson({ ...input, repair: true })
    expect(fetcher).toHaveBeenCalledTimes(3)
    const [url, first] = fetcher.mock.calls[0]
    expect(url).toContain('/ai/run/@cf/moondream/')
    expect(JSON.parse(first.body)).toMatchObject({ image: 'data:image/jpeg;base64,jpeg', reasoning: false })
    const [, second] = fetcher.mock.calls[1]
    expect(second.body).toContain(sourceText)
    expect(second.body).not.toContain('base64')
  })
})
