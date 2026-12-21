import { createHash } from 'node:crypto'
import type { Language } from '../lib/schema.js'

export function lessonId(sourceText: string, lessonLang: Language): string {
  const normalized = sourceText.normalize('NFC').replace(/\s+/gu, ' ').trim()
  return createHash('sha256').update(normalized + '\n' + lessonLang).digest('hex')
}
