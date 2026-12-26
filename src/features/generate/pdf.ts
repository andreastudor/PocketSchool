import { GlobalWorkerOptions, getDocument, PasswordException } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { maxImagesPerRequest, maxTextSourceLength } from '../../lib/schema'

GlobalWorkerOptions.workerSrc = workerUrl

export const MAX_PDF_BYTES = 10 * 1024 * 1024
export const MAX_PDF_PAGES = 50
const PDF_TIMEOUT_MS = 20_000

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
  images?: string[]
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
export async function extractPdfText(file: File | Uint8Array, fileName = 'document.pdf', pageRange = '', signal?: AbortSignal, renderScan = false): Promise<PdfExtractionResult> {
  const size = file instanceof File ? file.size : file.byteLength
  if (size > MAX_PDF_BYTES) throw new PdfError('too_large')
  const data = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : file.slice()
  if (!new TextDecoder().decode(data.subarray(0, 5)).startsWith('%PDF-')) throw new PdfError('invalid')
  signal?.throwIfAborted()

  const loading = getDocument({ data, useWasm: false, stopAtErrors: true })
  let closing: Promise<void> | undefined
  function close() {
    return closing ??= loading.destroy().catch(() => undefined)
  }
  const abort = () => { void close() }
  const timeout = setTimeout(abort, PDF_TIMEOUT_MS)
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const document = await loading.promise
    if (document.numPages > MAX_PDF_PAGES) throw new PdfError('too_large')
    const selected = parsePageRange(pageRange, document.numPages)
    if (!selected.length) throw new PdfError('invalid')
    let text = ''
    let truncated = false
    for (const number of selected) {
      const page = await document.getPage(number)
      const reader = page.streamTextContent().getReader()
      try {
        while (!truncated) {
          const chunk = await reader.read()
          if (chunk.done) break
          for (const item of chunk.value.items) {
            if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ')
            if (text.length > maxTextSourceLength) {
              truncated = true
              break
            }
          }
        }
      } finally {
        if (truncated) await reader.cancel().catch(() => undefined)
        reader.releaseLock()
        page.cleanup()
      }
      if (truncated) break
      text += '\n\n'
    }
    text = text.slice(0, maxTextSourceLength).trim()
    const wordCount = text ? text.split(/\s+/u).length : 0
    let images: string[] | undefined
    if (wordCount < 20) {
      if (!renderScan || selected.length > maxImagesPerRequest) throw new PdfError('scanned')
      images = []
      for (const number of selected) {
        const page = await document.getPage(number)
        const original = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: 1500 / Math.max(original.width, original.height) })
        const canvas = window.document.createElement('canvas')
        canvas.width = Math.max(1, Math.ceil(viewport.width))
        canvas.height = Math.max(1, Math.ceil(viewport.height))
        try {
          await page.render({ canvas, viewport }).promise
          signal?.throwIfAborted()
          const image = canvas.toDataURL('image/jpeg', 0.8)
          if (!image.startsWith('data:image/jpeg;base64,')) throw new PdfError('unsupported')
          images.push(image)
        } finally {
          canvas.width = 0
          canvas.height = 0
          page.cleanup()
        }
      }
    }
    return {
      fileName: fileName.slice(0, 180),
      pageCount: document.numPages,
      pageRange: pageRange.trim().slice(0, 60) || ('1-' + document.numPages),
      text,
      wordCount,
      truncated,
      ...(images ? { images } : {}),
    }
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof PdfError) throw error
    if (error instanceof PasswordException) throw new PdfError('encrypted')
    throw new PdfError(closing ? 'unsupported' : 'invalid')
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abort)
    await close()
  }
}