import { createHash } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { samples } from '../../src/features/generate/samples'
import { canonicalJson, decodeLesson, encodeLesson, MAX_COMPRESSED, MAX_INFLATED } from '../../src/features/transfer/codec'

const lesson = samples[0].lesson
const digest = (value: unknown) => createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex')
const envelope = (value: unknown, version = 1) => ({formatVersion:version, lesson:value,checksum:digest(value)})
const zip = (value: unknown) => gzipSync(Buffer.from(JSON.stringify(value),'utf8'))

it('round trips Unicode, IDs and question order with a canonical checksum and no flags', async () => {
  const bytes = await encodeLesson(lesson)
  expect(bytes.length).toBeLessThan(MAX_COMPRESSED)
  expect(await decodeLesson(bytes)).toEqual(lesson)
  expect(await decodeLesson(new Blob([bytes]))).toEqual(lesson)
  const raw = gunzipSync(bytes).toString('utf8')
  expect(raw).toBe(canonicalJson(envelope(lesson)))
  expect(raw).not.toContain('"flags"')
  expect(raw).not.toContain('"flagged"')
  expect(canonicalJson({z:1,a:{b:2,a:[3,2,1]}})).toBe('{"a":{"a":[3,2,1],"b":2},"z":1}')
})

it('checks canonical payload independently of wire key order', async () => {
  expect(await decodeLesson(zip(envelope(lesson)))).toEqual(lesson)
  const wrong = {...envelope(lesson),lesson:{...lesson,title:'Tampered'}}
  await expect(decodeLesson(zip(wrong))).rejects.toMatchObject({code:'checksum'})
})

it('rejects future versions, invalid lessons and local-only flags', async () => {
  await expect(decodeLesson(zip(envelope(lesson,2)))).rejects.toMatchObject({code:'invalid'})
  await expect(decodeLesson(zip(envelope({...lesson,questions:[]})))).rejects.toMatchObject({code:'invalid'})
  await expect(decodeLesson(zip(envelope({...lesson,flags:['q1']})))).rejects.toMatchObject({code:'invalid'})
  await expect(encodeLesson({...lesson,flags:['q1']} as unknown as typeof lesson)).rejects.toMatchObject({code:'invalid'})
  await expect(decodeLesson(zip(envelope({...lesson,title:lesson.title+' '})))).rejects.toMatchObject({code:'invalid'})
})

it('rejects invalid gzip, CRC damage, truncation, non-JSON and invalid UTF-8', async () => {
  const good = await encodeLesson(lesson)
  const corrupt = good.slice()
  corrupt[corrupt.length-8] ^= 0xff
  for (const bytes of [new Uint8Array([1,2,3]),good.slice(0,-6),corrupt,gzipSync('not JSON'),gzipSync(Uint8Array.from([0xff,0xfe]))]) {
    await expect(decodeLesson(bytes)).rejects.toMatchObject({code:'invalid'})
  }
})

it('enforces compressed and streaming inflated limits', async () => {
  await expect(decodeLesson(new Uint8Array(MAX_COMPRESSED+1))).rejects.toMatchObject({code:'too_large'})
  await expect(decodeLesson(new Blob([new Uint8Array(MAX_COMPRESSED+1)]))).rejects.toMatchObject({code:'too_large'})
  const bomb = gzipSync('x'.repeat(MAX_INFLATED+1))
  expect(bomb.length).toBeLessThan(MAX_COMPRESSED)
  await expect(decodeLesson(bomb)).rejects.toMatchObject({code:'too_large'})
})
