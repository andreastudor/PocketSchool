import { z } from 'zod'
import { lessonSchema, type Lesson } from '../../lib/schema'

export const MAX_COMPRESSED = 32 * 1024
export const MAX_INFLATED = 64 * 1024
export const FORMAT_VERSION = 1

const envelopeSchema = z.strictObject({
  formatVersion: z.literal(FORMAT_VERSION),
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  lesson: lessonSchema,
})

export class CodecError extends Error {
  constructor(readonly code: 'too_large' | 'invalid' | 'unsupported' | 'checksum') {
    super(code)
  }
}

/** JSON with lexicographically sorted object keys and unchanged array order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']'
  if (typeof value !== 'object') throw new CodecError('invalid')
  const record = value as Record<string, unknown>
  return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + canonicalJson(record[key])).join(',') + '}'
}

async function checksum(lesson: Lesson): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(lesson))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
}

/** Read the output incrementally; never concatenate unbounded inflated data. */
async function readBounded(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit) {
        await reader.cancel().catch(() => undefined)
        throw new CodecError('too_large')
      }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

export async function encodeLesson(lesson: Lesson): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof CompressionStream === 'undefined' || !globalThis.crypto?.subtle) throw new CodecError('unsupported')
  const validated = lessonSchema.safeParse(lesson)
  if (!validated.success) throw new CodecError('invalid')
  const envelope = { formatVersion: FORMAT_VERSION, checksum: await checksum(validated.data), lesson: validated.data }
  const bytes = new TextEncoder().encode(canonicalJson(envelope))
  if (bytes.length > MAX_INFLATED) throw new CodecError('too_large')
  return readBounded(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')), MAX_COMPRESSED)
}

export async function decodeLesson(input: Blob | Uint8Array): Promise<Lesson> {
  if (typeof DecompressionStream === 'undefined' || !globalThis.crypto?.subtle) throw new CodecError('unsupported')
  if ((input instanceof Blob ? input.size : input.byteLength) > MAX_COMPRESSED) throw new CodecError('too_large')
  const blob = input instanceof Blob ? input : new Blob([new Uint8Array(input)])
  try {
    const header = new Uint8Array(await blob.slice(0, 3).arrayBuffer())
    if (header[0] !== 0x1f || header[1] !== 0x8b || header[2] !== 8) throw new CodecError('invalid')
    const bytes = await readBounded(blob.stream().pipeThrough(new DecompressionStream('gzip')), MAX_INFLATED)
    const raw: unknown = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes))
    const envelope = envelopeSchema.safeParse(raw)
    if (!envelope.success) throw new CodecError('invalid')
    const {lesson, checksum: expected} = envelope.data
    // Zod trims some strings. Reject differing raw content so changes cannot
    // disappear during normalization before checksum verification.
    const rawLesson = (raw as { lesson: unknown }).lesson
    if (canonicalJson(rawLesson) !== canonicalJson(lesson)) throw new CodecError('invalid')
    if (await checksum(lesson) !== expected) throw new CodecError('checksum')
    return lesson
  } catch (error) {
    if (error instanceof CodecError) throw error
    throw new CodecError('invalid')
  }
}
