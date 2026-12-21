import { expect,it,vi } from 'vitest'
import { createFutureHandler } from '../../src/server/gradbuddy/provider'

const request=(query='op=majors&degree=bachelors',method='GET')=>new Request('https://localhost/api/future?'+query,{method})
const sample=[{cip_code:'26.01',name:'Biology'}]
const response=()=>Response.json(sample,{headers:{'cache-control':'public, max-age=86400',etag:'"known"'}})
it('fails closed with separate server flag and rejects arbitrary operations or parameters',async()=>{
  const fetcher=vi.fn<typeof fetch>()
  expect((await createFutureHandler({enabled:false,fetcher})(request(),'test')).status).toBe(503)
  const handler=createFutureHandler({enabled:true,fetcher})
  for(const query of ['op=plan','op=majors&degree=bad','op=majors&degree=bachelors&lesson=secret','op=programs&college=../../health&degree=bachelors','op=majors&degree=bachelors&degree=masters','op=colleges&state='+('X'.repeat(300))]){
    expect((await handler(request(query),'test')).status).toBe(400)
  }
  expect((await handler(request(undefined,'POST'),'test')).status).toBe(405)
  expect(fetcher).not.toHaveBeenCalled()
})
it('validates public response and forwards only fixed catalog URL with no credentials or user data',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValue(response())
  const handler=createFutureHandler({enabled:true,fetcher})
  expect(await (await handler(request(),'private-id')).json()).toEqual(sample)
  expect(fetcher.mock.calls[0][0]).toBe('https://plan.gradbuddy.io/v1/majors?degree_type=bachelors')
  expect(fetcher.mock.calls[0][1]?.redirect).toBe('error')
  expect(JSON.stringify(fetcher.mock.calls[0][1])).not.toContain('private-id')
})
it('expires cache after 24 hours and revalidates using ETag',async()=>{
  let now=0
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(response()).mockResolvedValueOnce(new Response(null,{status:304,headers:{'cache-control':'max-age=86400',etag:'"known"'}}))
  const handler=createFutureHandler({enabled:true,fetcher,now:()=>now})
  expect((await handler(request(),'test')).status).toBe(200)
  now=86_399_999
  expect((await handler(request(),'test')).status).toBe(200)
  expect(fetcher).toHaveBeenCalledTimes(1)
  now++
  expect(await (await handler(request(),'test')).json()).toEqual(sample)
  expect(fetcher.mock.calls[1][1]?.headers).toHaveProperty('If-None-Match','"known"')
})
it('rejects invalid upstream pay and oversized responses',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json([{...sample[0],pay:{amount:'100'}}])).mockResolvedValueOnce(new Response('x'.repeat(2*1024*1024+1)))
  const handler=createFutureHandler({enabled:true,fetcher})
  expect((await handler(request(),'test')).status).toBe(502)
  expect((await handler(request(),'test')).status).toBe(502)
})
it('rejects wrong college or degree in upstream response',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockResolvedValue(Response.json({college:{unit_id:'123456',name:'Other'},degree_type:'bachelors',majors:sample}))
  const handler=createFutureHandler({enabled:true,fetcher})
  expect((await handler(request('op=programs&college=174066&degree=bachelors'),'test')).status).toBe(502)
})
it('enforces bounded address rate limit and handles network failures',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockRejectedValue(new Error('network'))
  const handler=createFutureHandler({enabled:true,fetcher})
  for(let i=0;i<30;i++)expect((await handler(request(),'test')).status).toBe(502)
  expect((await handler(request(),'test')).status).toBe(429)
})
it('times out upstream requests and preserves throttling response',async()=>{
  const fetcher=vi.fn<typeof fetch>().mockImplementationOnce((_url,init)=>new Promise((_,reject)=>{
    init?.signal?.addEventListener('abort',()=>reject(new Error('cancel')),{once:true})
  })).mockResolvedValueOnce(new Response(null,{status:429}))
  const handler=createFutureHandler({enabled:true,fetcher,timeoutMs:10})
  expect((await handler(request(),'test')).status).toBe(504)
  expect((await handler(request(),'test')).status).toBe(429)
})
