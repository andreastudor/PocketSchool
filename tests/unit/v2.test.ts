import { describe, expect, it } from 'vitest'
import { decodeLesson, encodeLesson } from '../../src/features/transfer/codec'
import { demoSamples } from '../../src/features/generate/demoSamples'
import { anyLessonSchema, type LessonV2 } from '../../src/lib/schema'

const base = demoSamples[0].lesson

const wikiV2: LessonV2 = {
  ...base,
  schemaVersion: 2,
  id: 'a'.repeat(64),
  source: {
    kind: 'wikipedia',
    title: 'Circuitul apei',
    lang: 'ro',
    sourceUrl: 'https://ro.wikipedia.org/wiki/Circuitul_apei',
    revisionId: 16200123,
    revisionUrl: 'https://ro.wikipedia.org/w/index.php?oldid=16200123',
    contributorsUrl: 'https://ro.wikipedia.org/w/index.php?title=Circuitul_apei&action=history',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    adaptationNotice: 'Adapted from Wikipedia (RO) contributors under CC BY-SA 4.0.',
  },
  flashcards: [
    { id: 'fc1', front: 'What is evaporation?', back: 'Liquid turning to vapor.' },
    { id: 'fc2', front: 'What is condensation?', back: 'Vapor turning to droplets.' },
    { id: 'fc3', front: 'What is precipitation?', back: 'Rain or snow falling from clouds.' },
  ],
}

describe('Lesson v1/v2 & .psl v1/v2 backward compatibility', () => {
  it('round-trips Lesson v1 cleanly with formatVersion 1', async () => {
    const encoded = await encodeLesson(base)
    expect(await decodeLesson(encoded)).toEqual(base)
  })

  it('round-trips Lesson v2 Wikipedia attribution and flashcards intact', async () => {
    const encoded = await encodeLesson(wikiV2)
    const decoded = await decodeLesson(encoded)
    expect(decoded).toEqual(wikiV2)
    expect(decoded.schemaVersion).toBe(2)
    if (decoded.schemaVersion === 2 && decoded.source.kind === 'wikipedia') {
      expect(decoded.source.revisionId).toBe(16200123)
      expect(decoded.source.licenseName).toBe('CC BY-SA 4.0')
    }
  })

  it('round-trips Lesson v2 PDF source metadata cleanly', async () => {
    const pdfLesson: LessonV2 = {
      ...wikiV2,
      id: 'b'.repeat(64),
      source: { kind: 'pdf', fileName: 'chapter1.pdf', pageRange: '1-3', pageCount: 12 },
    }
    const decoded = await decodeLesson(await encodeLesson(pdfLesson))
    expect(decoded).toEqual(pdfLesson)
  })

  it('rejects non-allowlisted Wikipedia hosts in Lesson v2', () => {
    const bad = {
      ...wikiV2,
      source: { ...wikiV2.source, sourceUrl: 'https://evil.example/wiki/Fake' },
    }
    expect(anyLessonSchema.safeParse(bad).success).toBe(false)
  })
})
