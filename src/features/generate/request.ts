import { maxBodySize, responseSchema, type ErrorCode, type Language, type Lesson, type OutputMode } from '../../lib/schema'
import { findByAlias, saveLesson, storageWarning } from '../../lib/db'

export const messages: Record<ErrorCode, string> = {
  bad_request: 'This photo could not be processed. Choose another page or retake the photo.',
  image_too_large: 'This photo is too large. Crop it to one page and try again.',
  unreadable_source: 'We couldn’t read enough text. Retake the photo in good light with the page in focus.',
  rate_limited: 'Too many requests. Wait a minute before trying again, or open a sample lesson.',
  invalid_model_output: 'The AI couldn’t make a complete lesson. Try a clearer page with more text.',
  upstream_timeout: 'Generation took too long. Try again or open a sample lesson.',
  service_unavailable: 'The local AI is unavailable. Check the connection to the host computer or open a sample lesson.',
}

type Result = { lesson: Lesson, warning?: string } | { error: ErrorCode }

export type StudyMaterialPayload =
  | { source: 'image', images: string[], lessonLang: Language, outputs?: OutputMode }
  | { source: 'text', text: string, lessonLang: Language, outputs?: OutputMode }
  | ({ source: 'pdf', fileName: string, pageRange?: string, pageCount?: number, lessonLang: Language, outputs?: OutputMode }
    & ({ text: string } | { images: string[] }))
  | { source: 'wikipedia', query: string, wikiLang: Language, lessonLang: Language, outputs?: OutputMode }

async function photoAlias(image: string, lessonLang: Language): Promise<string> {
  const payload = new TextEncoder().encode(lessonLang + ':' + image)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', payload))
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
}

async function sendJsonRequest(body: string, lessonLang: Language, signal: AbortSignal, alias?: string): Promise<Result> {
  if (new TextEncoder().encode(body).length > maxBodySize) return { error: 'image_too_large' }
  try {
    signal.throwIfAborted()
    const response = await fetch('/api/lesson', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body, signal, credentials: 'omit', redirect: 'error',
    })
    if (response.status === 413) return { error: 'image_too_large' }
    if (response.status === 429) return { error: 'rate_limited' }
    if (response.status === 504) return { error: 'upstream_timeout' }
    const parsed = responseSchema.safeParse(await response.json().catch(() => null))
    if (parsed.success) {
      if ('error' in parsed.data) return parsed.data
      if (response.ok && parsed.data.lesson.lang === lessonLang) {
        signal.throwIfAborted()
        try {
          return { lesson: await saveLesson(parsed.data.lesson, alias) }
        } catch {
          return { lesson: parsed.data.lesson, warning: storageWarning }
        }
      }
    }
    return { error: response.ok ? 'invalid_model_output' : 'service_unavailable' }
  } catch {
    return { error: 'service_unavailable' }
  }
}

export async function requestLesson(preview: string, lessonLang: Language, signal: AbortSignal): Promise<Result> {
  const image = preview.slice(preview.indexOf(',') + 1)
  const body = JSON.stringify({ image, lessonLang })
  if (new TextEncoder().encode(body).length > maxBodySize) return { error: 'image_too_large' }
  let alias: string | undefined
  try {
    alias = await photoAlias(image, lessonLang)
    const saved = await findByAlias(alias)
    if (saved && !signal.aborted) return { lesson: saved }
  } catch {
    // A storage failure must not stop photo generation.
  }
  return sendJsonRequest(body, lessonLang, signal, alias)
}

export async function requestStudyMaterial(payload: StudyMaterialPayload, signal: AbortSignal): Promise<Result> {
  const body = JSON.stringify(payload)
  return sendJsonRequest(body, payload.lessonLang, signal)
}
