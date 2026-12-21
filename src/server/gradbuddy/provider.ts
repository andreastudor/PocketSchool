import { collegesSchema, majorsSchema, operationSchema, programsSchema } from '../../lib/gradbuddy/schema.js'

const MAX_RESPONSE = 2 * 1024 * 1024
const DAY = 86_400_000
type Entry = { data:unknown, expires:number, etag:string|null }
const reply = (data:unknown,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}})

async function boundedJSON(response:Response, signal:AbortSignal) {
  if (!response.body || Number(response.headers.get('content-length')) > MAX_RESPONSE) throw new Error('size')
  const reader = response.body.getReader()
  const chunks:Uint8Array[] = []
  let length=0
  const cancel = () => { void reader.cancel().catch(()=>undefined) }
  signal.addEventListener('abort',cancel,{once:true})
  try {
    while(true) {
      signal.throwIfAborted()
      const {done,value}=await reader.read()
      if(done) break
      length+=value.byteLength
      if(length>MAX_RESPONSE) {cancel(); throw new Error('size')}
      chunks.push(value)
    }
    signal.throwIfAborted()
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } finally { signal.removeEventListener('abort',cancel); reader.releaseLock() }
}

export function createFutureHandler({enabled,fetcher=fetch,now=Date.now,timeoutMs=8000}:{
  enabled:boolean, fetcher?:typeof fetch, now?:()=>number,timeoutMs?:number
}) {
  const cache = new Map<string,Entry>()
  const limits = new Map<string,{count:number,until:number}>()
  return async (request:Request,ip:string) => {
    if(!enabled) return reply({error:'disabled'},503)
    if(request.method!=='GET') return reply({error:'method'},405)
    const url=new URL(request.url)
    if(url.search.length>256) return reply({error:'invalid'},400)
    const params=[...url.searchParams]
    if(new Set(params.map(([key])=>key)).size!==params.length) return reply({error:'invalid'},400)
    const parsed=operationSchema.safeParse(Object.fromEntries(params))
    if(!parsed.success) return reply({error:'invalid'},400)
    const time=now()
    if(limits.size>=5000) for(const [key,value] of limits) if(value.until<=time) limits.delete(key)
    const prev=limits.get(ip)
    if((prev && prev.until>time && prev.count>=30) || (!prev && limits.size>=5000)) return reply({error:'rate_limited'},429)
    limits.set(ip,prev && prev.until>time?{...prev,count:prev.count+1}:{count:1,until:time+60_000})
    const op=parsed.data
    const path=op.op==='majors'?'/v1/majors?degree_type='+op.degree:
      op.op==='colleges'?'/v1/colleges?state='+op.state:
        '/v1/colleges/'+op.college+'/majors?degree_type='+op.degree
    const schema=op.op==='majors'?majorsSchema:op.op==='colleges'?collegesSchema:programsSchema
    const stored=cache.get(path)
    if(stored && stored.expires>time) return reply(stored.data)
    const timeout=AbortSignal.timeout(timeoutMs)
    const signal=AbortSignal.any([request.signal,timeout])
    try {
      const headers:Record<string,string>={Accept:'application/json','User-Agent':'PocketSchool-Education/1.0'}
      if(stored?.etag) headers['If-None-Match']=stored.etag
      const response=await fetcher('https://plan.gradbuddy.io'+path,{signal,headers,redirect:'error'})
      if (response.status===429 || response.status===503) return reply({error:'unavailable'},response.status)
      const ttlValue=response.headers.get('cache-control')??''
      const age=Math.max(0,Number(response.headers.get('age')??0)||0)*1000
      const ttl=/no-store|no-cache/i.test(ttlValue)?0:Math.max(0,Math.min(DAY,Number(ttlValue.match(/(?:^|,)\s*max-age=(\d+)/i)?.[1]??0)*1000)-age)
      let data:unknown
      if(response.status===304 && stored) data=stored.data
      else {
        if(!response.ok) return reply({error:'unavailable'},502)
        const result=schema.safeParse(await boundedJSON(response,signal))
        if(!result.success) return reply({error:'invalid_upstream'},502)
        if(op.op==='programs'){
          const programs=programsSchema.parse(result.data)
          if(programs.college.unit_id!==op.college || programs.degree_type!==op.degree) return reply({error:'invalid_upstream'},502)
        }
        data=result.data
      }
      signal.throwIfAborted()
      if(ttl>0){
        if(cache.size>=24) cache.delete(cache.keys().next().value!)
        cache.set(path,{data,expires:now()+ttl,etag:response.headers.get('etag')??stored?.etag??null})
      }else cache.delete(path)
      return reply(data)
    }catch { return reply({error:timeout.aborted?'timeout':'unavailable'},timeout.aborted?504:502) }
  }
}
