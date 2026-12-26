import { maxTextSourceLength } from '../../lib/schema'

export const MAX_PDF_BYTES = 10 * 1024 * 1024
export const MAX_PDF_PAGES = 50
const MAX_DECOMPRESSED_STREAM = 512 * 1024

export type PdfErrorCode = 'too_large' | 'invalid' | 'encrypted' | 'scanned' | 'unsupported'

export class PdfError extends Error {
  constructor(readonly code: PdfErrorCode) { super(code) }
}

export interface PdfExtractionResult {
  fileName: string
  pageCount: number
  pageRange: string
  text: string
  wordCount: number
  truncated: boolean
}

function decodePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\([()\\])/g, '$1')
    .replace(/\\([0-7]{1,3})/g, (_, oct: string) => String.fromCharCode(parseInt(oct, 8)))
}

function decodePdfHex(hex: string): string {
  const clean = hex.replace(/\s+/g, '')
  if (clean.length < 2) return ''
  const bytes: number[] = []
  for (let i = 0; i + 1 < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16))
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = ''
    for (let i = 2; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1])
    return out
  }
  return new TextDecoder('latin1').decode(new Uint8Array(bytes))
}

function extractOperators(streamText: string): string[] {
  const parts: string[] = []
  const btRegex = /BT([\s\S]*?)ET/g
  let block: RegExpExecArray | null
  while ((block = btRegex.exec(streamText)) !== null) {
    const body = block[1]
    const tokens = /\(([^\\()]|\\.)*\)\s*Tj|\[([\s\S]*?)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj/g
    let m: RegExpExecArray | null
    while ((m = tokens.exec(body)) !== null) {
      if (m[0].endsWith('TJ') && m[2] !== undefined) {
        const inner = /\(([^\\()]|\\.)*\)|<([0-9A-Fa-f\s]+)>/g
        let s: RegExpExecArray | null
        let line = ''
        while ((s = inner.exec(m[2])) !== null) {
          line += s[2] ? decodePdfHex(s[2]) : decodePdfLiteral(s[0].slice(1, -1))
        }
        if (line.trim()) parts.push(line)
      } else if (m[3] !== undefined) {
        const t = decodePdfHex(m[3])
        if (t.trim()) parts.push(t)
      } else {
        const lit = m[0].slice(1, m[0].lastIndexOf(')'))
        const t = decodePdfLiteral(lit)
        if (t.trim()) parts.push(t)
      }
    }
  }
  return parts
}

async function tryInflate(raw: Uint8Array): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') return null
  try {
    const stream = new Blob([new Uint8Array(raw)]).stream().pipeThrough(new DecompressionStream('deflate'))
    const reader = stream.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > MAX_DECOMPRESSED_STREAM) {
          await reader.cancel().catch(() => undefined)
          return null
        }
        chunks.push(value)
      }
    } finally { reader.releaseLock() }
    const out = new Uint8Array(total)
    let off = 0
    for (const c of chunks) { out.set(c, off); off += c.byteLength }
    return new TextDecoder('latin1').decode(out)
  } catch { return null }
}

export function parsePageRange(rangeInput: string, totalPages: number): number[] {
  const clean = rangeInput.trim()
  if (!clean) return Array.from({ length: Math.min(totalPages, MAX_PDF_PAGES) }, (_, i) => i + 1)
  const pages = new Set<number>()
  for (const part of clean.split(',')) {
    const trimmed = part.trim()
    const match = trimmed.match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!match) continue
    const start = Number(match[1])
    const end = match[2] ? Number(match[2]) : start
    if (start < 1 || end < start) continue
    for (let p = start; p <= Math.min(end, totalPages, MAX_PDF_PAGES); p++) pages.add(p)
  }
  return [...pages].sort((a, b) => a - b)
}

/**
 * Lightweight browser-side digital PDF text extractor (zero extra dependencies).
 * Detects invalid, oversized, encrypted, and scanned PDFs honestly.
 * For full layout rendering, complex CMap fonts, and page thumbnails, install approved pdfjs-dist.
 */
export async function extractPdfText(file: File | Uint8Array, fileName = 'document.pdf', pageRange = ''): Promise<PdfExtractionResult> {
  const size = file instanceof File ? file.size : file.byteLength
  if (size > MAX_PDF_BYTES) throw new PdfError('too_large')
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : file
  if (bytes.byteLength < 8) throw new PdfError('invalid')
  const header = new TextDecoder('latin1').decode(bytes.subarray(0, 8))
  if (!header.startsWith('%PDF-')) throw new PdfError('invalid')

  const latin = new TextDecoder('latin1').decode(bytes)
  if (/\/Encrypt\b/.test(latin)) throw new PdfError('encrypted')

  const pageMatches = latin.match(/\/Type\s*\/Page\b(?!s)/g)
  const pageCount = Math.max(1, pageMatches?.length ?? 1)
  if (pageCount > MAX_PDF_PAGES) throw new PdfError('too_large')

  const selected = parsePageRange(pageRange, pageCount)
  const effectiveRange = pageRange.trim() || `1-${pageCount}`

  // Extract content streams with bounded decompression.
  const collected: string[] = []
  let cursor = 0
  let streamIndex = 0
  while (cursor < latin.length) {
    const startIdx = latin.indexOf('stream', cursor)
    if (startIdx === -1) break
    const dictStart = Math.max(0, startIdx - 512)
    const dict = latin.slice(dictStart, startIdx)
    let dataStart = startIdx + 6
    if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2
    else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1
    const endIdx = latin.indexOf('endstream', dataStart)
    if (endIdx === -1) break
    let dataEnd = endIdx
    while (dataEnd > dataStart && (latin[dataEnd - 1] === '\n' || latin[dataEnd - 1] === '\r')) dataEnd--
    cursor = endIdx + 9

    // Skip image/font metadata streams unless plain content.
    if (/\/Subtype\s*\/Image\b/.test(dict)) continue
    streamIndex++
    if (selected.length && streamIndex > Math.max(...selected) * 4) break

    const content = /\/FlateDecode\b/.test(dict)
      ? await tryInflate(bytes.subarray(dataStart, dataEnd))
      : latin.slice(dataStart, dataEnd)
    if (content && content.includes('BT') && content.includes('ET')) {
      const pieces = extractOperators(content)
      if (pieces.length) collected.push(pieces.join(' '))
    }
    if (collected.join('\n').length > maxTextSourceLength * 1.2) break
  }

  const joined = collected.join('\n\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  const words = joined ? joined.split(/\s+/u).length : 0
  if (words < 20) throw new PdfError('scanned')

  const truncated = joined.length > maxTextSourceLength
  const text = truncated ? joined.slice(0, maxTextSourceLength).trim() : joined
  return {
    fileName: fileName.slice(0, 180),
    pageCount,
    pageRange: effectiveRange.slice(0, 60),
    text,
    wordCount: text.split(/\s+/u).length,
    truncated,
  }
}
