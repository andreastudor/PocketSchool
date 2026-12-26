import { describe, expect, it } from 'vitest'
import { extractPdfText, MAX_PDF_BYTES, parsePageRange, PdfError } from '../../src/features/generate/pdf'

function makeDigitalPdf(pages: string[]): Uint8Array {
  const objects = pages.map(text => {
    const body = `BT /F1 12 Tf 72 720 Td (${text.replace(/[()\\]/g, '')}) Tj ET`
    return `<< /Length ${body.length} >>\nstream\n${body}\nendstream`
  })
  const pageMarkers = pages.map((_, i) => `${i + 1} 0 obj\n<< /Type /Page /Contents ${i + 100} 0 R >>\nendobj`).join('\n')
  const streams = objects.map((obj, i) => `${i + 100} 0 obj\n${obj}\nendobj`).join('\n')
  const content = `%PDF-1.4\n${pageMarkers}\n${streams}\n%%EOF`
  return new TextEncoder().encode(content)
}

const sampleParagraph = 'Photosynthesis is the process by which green plants convert sunlight, water, and carbon dioxide into glucose and oxygen inside chloroplasts containing chlorophyll.'

describe('PDF local extractor', () => {
  it('parses page ranges safely', () => {
    expect(parsePageRange('1-3, 5', 6)).toEqual([1, 2, 3, 5])
    expect(parsePageRange('', 3)).toEqual([1, 2, 3])
  })

  it('extracts text from a normal digital PDF and multipage PDF', async () => {
    const single = await extractPdfText(makeDigitalPdf([sampleParagraph]), 'plants.pdf')
    expect(single.fileName).toBe('plants.pdf')
    expect(single.pageCount).toBe(1)
    expect(single.text).toContain('Photosynthesis')

    const multi = await extractPdfText(makeDigitalPdf([sampleParagraph, 'Volcanoes carry molten magma upward through vents to erupt as lava and volcanic ash.']), 'unit.pdf', '1-2')
    expect(multi.pageCount).toBe(2)
    expect(multi.wordCount).toBeGreaterThan(20)
  })

  it('detects scanned, encrypted, invalid, and oversized PDFs', async () => {
    await expect(extractPdfText(new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF'), 'scan.pdf'))
      .rejects.toMatchObject({ code: 'scanned' })
    await expect(extractPdfText(new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF'), 'locked.pdf'))
      .rejects.toMatchObject({ code: 'encrypted' })
    await expect(extractPdfText(new TextEncoder().encode('not a pdf'), 'bad.pdf'))
      .rejects.toBeInstanceOf(PdfError)
    const huge = new Uint8Array(MAX_PDF_BYTES + 1)
    await expect(extractPdfText(huge, 'huge.pdf')).rejects.toMatchObject({ code: 'too_large' })
  })
})
