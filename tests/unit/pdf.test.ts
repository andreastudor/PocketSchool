import { describe, expect, it } from 'vitest'
import { extractPdfText, MAX_PDF_BYTES, parsePageRange } from '../../src/features/generate/pdf'

describe('PDF local extractor', () => {
  it('parses page ranges safely', () => {
    expect(parsePageRange('1-3, 5', 6)).toEqual([1, 2, 3, 5])
    expect(parsePageRange('', 3)).toEqual([1, 2, 3])
    expect(parsePageRange('70', 6)).toEqual([])
  })

  it('rejects invalid headers and oversized files before launching PDF.js', async () => {
    await expect(extractPdfText(new TextEncoder().encode('not a pdf'), 'bad.pdf'))
      .rejects.toMatchObject({ code: 'invalid' })
    await expect(extractPdfText(new Uint8Array(MAX_PDF_BYTES + 1), 'huge.pdf'))
      .rejects.toMatchObject({ code: 'too_large' })
  })
})
