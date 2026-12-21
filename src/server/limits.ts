import { ApiError } from '../lib/llm/provider.js'
import { maxBodySize } from '../lib/schema.js'

// Buckets are per warm function instance. Move to shared Redis/KV before scaling out.
export function createLimiter() {
  const capacity = 10
  const refillMs = 60_000
  const buckets = new Map<string, { tokens: number, time: number }>()
  return (ip: string, now = Date.now()) => {
    const previous = buckets.get(ip)
    const tokens = previous
      ? Math.min(capacity, previous.tokens + (now - previous.time) / refillMs)
      : capacity
    if (tokens < 1) throw new ApiError('rate_limited')
    if (buckets.size >= 10000) {
      for (const [key, bucket] of buckets) {
        if (now - bucket.time >= capacity * refillMs) buckets.delete(key)
      }
      if (!previous && buckets.size >= 10000) throw new ApiError('rate_limited')
    }
    buckets.set(ip, { tokens: tokens - 1, time: now })
  }
}

// Inspect the JPEG frame before handing image data to the local decoder.
export function isPreparedJpeg(value: string) {
  if (!value.startsWith('/9j/')) return false
  const bytes = Buffer.from(value, 'base64')
  const end = bytes.length - 2
  if (end < 10 || bytes.readUInt16BE(end) !== 0xffd9) return false
  let hasFrame = false
  let offset = 2
  while (offset + 4 <= end) {
    if (bytes[offset] !== 0xff) return false
    const marker = bytes[offset + 1]
    const length = bytes.readUInt16BE(offset + 2)
    if (length < 2 || offset + 2 + length > end) return false
    if (marker === 0xda) return hasFrame && length >= 8 && offset + 2 + length < end
    if (marker === 0xc0 || marker === 0xc2) {
      if (hasFrame || length < 11) return false
      const height = bytes.readUInt16BE(offset + 5)
      const width = bytes.readUInt16BE(offset + 7)
      if (!width || !height || Math.max(width, height) > 1600) return false
      hasFrame = true
    }
    offset += 2 + length
  }
  return false
}

export async function readBody(request: Request, signal: AbortSignal): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > maxBodySize) throw new ApiError('image_too_large')
  if (!request.body || request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    throw new ApiError('bad_request')
  }
  signal.throwIfAborted()
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  const cancel = () => { void reader.cancel().catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBodySize) {
        cancel()
        throw new ApiError('image_too_large')
      }
      chunks.push(value)
    }
  } finally {
    signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
  signal.throwIfAborted()
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new ApiError('bad_request')
  }
}
