import {expect,it} from 'vitest'
import {staticPayload,readStaticPayload,STATIC_LIMIT} from '../../src/features/transfer/qrPayload'
import {encodeLesson,decodeLesson} from '../../src/features/transfer/codec'
import {samples} from '../../src/features/generate/samples'

it('preserves actual Romanian lesson bytes and verifies the lesson',async()=>{
  const lesson=samples[0].lesson
  const bytes=await encodeLesson(lesson)
  expect(await decodeLesson(readStaticPayload(staticPayload(bytes)))).toEqual(lesson)
})
it('checks real base64url and prefix size at the boundary',()=>{
  const fit=new Uint8Array(1531)
  expect(staticPayload(fit).length).toBe(STATIC_LIMIT)
  expect(readStaticPayload(staticPayload(fit))).toEqual(fit)
  expect(()=>readStaticPayload(staticPayload(new Uint8Array(1532)))).toThrow()
})
it.each(['https://example.com','psl:2:AAAA','psl:1:','psl:1:A','psl:1:AB','psl:1:AA==','psl:1:AA!'])('rejects invalid %s',value=>{
  expect(()=>readStaticPayload(value)).toThrow()
})
it('rejects invalid compressed data after valid QR decoding',async()=>{
  await expect(decodeLesson(readStaticPayload(staticPayload(new Uint8Array([0,1,2]))))).rejects.toThrow()
})
