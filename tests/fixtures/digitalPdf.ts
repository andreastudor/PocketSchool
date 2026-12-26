export function digitalPdf(pages: string[]): string {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map((_, i) => (4 + i * 2) + ' 0 R').join(' ') + '] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  for (const [i, text] of pages.entries()) {
    const body = 'BT /F1 8 Tf 36 720 Td (' + text.replace(/[()\\]/g, '') + ') Tj ET'
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + (5 + i * 2) + ' 0 R >>')
    objects.push('<< /Length ' + Buffer.byteLength(body) + ' >>\nstream\n' + body + '\nendstream')
  }
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (const [i, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf))
    pdf += (i + 1) + ' 0 obj\n' + object + '\nendobj\n'
  }
  const start = Buffer.byteLength(pdf)
  const entries = offsets.slice(1).map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')
  return pdf + 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n' + entries
    + 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF'
}
