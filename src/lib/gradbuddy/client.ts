import { collegesSchema, majorsSchema, programsSchema, type Operation } from './schema'

export async function fetchCatalog(op:Operation,signal:AbortSignal){
  const query=new URLSearchParams(Object.entries(op))
  const response=await fetch('/api/future?'+query,{signal,cache:'no-store',credentials:'omit',redirect:'error'})
  if(!response.ok) throw new Error('Catalog unavailable')
  const data:unknown=await response.json()
  return op.op==='majors'?majorsSchema.parse(data):op.op==='colleges'?collegesSchema.parse(data):programsSchema.parse(data)
}
