import { useEffect,useState } from 'react'
import { fetchCatalog } from '../../lib/gradbuddy/client'
import { collegesSchema,majorsSchema,programsSchema,type Degree,type Major,type Operation } from '../../lib/gradbuddy/schema'
import type { StudyField } from './topicMatching'

function useCatalog(op:Operation|null,online:boolean,revision:number) {
  const [data,setData]=useState<unknown>(null)
  const [error,setError]=useState(false)
  const [loading,setLoading]=useState(false)
  const key=op?JSON.stringify(op):''
  useEffect(()=>{
    setData(null);setError(false);setLoading(false)
    if(!key||!online)return
    const controller=new AbortController()
    setLoading(true)
    fetchCatalog(JSON.parse(key),controller.signal).then(result=>{
      if(!controller.signal.aborted)setData(result)
    }).catch(()=>{if(!controller.signal.aborted)setError(true)})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return ()=>controller.abort()
  },[key,online,revision])
  return {data,error,loading}
}
const states='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0})
const sourceNames={school_major:'School and major',school_major_modeled:'Modeled school and major',school_equivalent_major:'Equivalent major at school',national_major:'National major',school_all_majors:'All majors at school',default:'Default estimate'}
function Earnings({major}:{major:Major}) {
  if(major.pay?.amount===undefined)return <p>Pay estimate unavailable.</p>
  const basis=major.pay.basis
  return <div className="future-pay">
    <span className="future-money">{usd.format(major.pay.amount)} USD</span>
    <p>Estimated first-year pay · {basis?.source?sourceNames[basis.source]:'Source unspecified'}</p>
    <p>Data year {basis?.data_year??'unknown'} · Projection {basis?.projected_to_year??'unknown'}</p>
    {basis?.equivalent_major_name&&<p>Equivalent program: {basis.equivalent_major_name}</p>}
  </div>
}
export default function ExploreFuture({fields,close}:{fields:StudyField[],close:()=>void}) {
  const [online,setOnline]=useState(navigator.onLine)
  const [selected,setSelected]=useState(fields[0]?.code??'')
  const [degree,setDegree]=useState<Degree>('bachelors')
  const [state,setState]=useState('MN')
  const [college,setCollege]=useState('')
  const [collegeSearch,setCollegeSearch]=useState('')
  const [fieldSearch,setFieldSearch]=useState('')
  const [lookup,setLookup]=useState(false)
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    const sync=()=>setOnline(navigator.onLine)
    addEventListener('online',sync);addEventListener('offline',sync)
    return ()=>{removeEventListener('online',sync);removeEventListener('offline',sync)}
  },[])
  const catalog=useCatalog({op:'majors',degree},online,revision)
  const colleges=useCatalog(lookup?{op:'colleges',state}:null,online,revision)
  const programs=useCatalog(college?{op:'programs',college,degree}:null,online,revision)
  const majorResult=majorsSchema.safeParse(catalog.data)
  const collegeResult=collegesSchema.safeParse(colleges.data)
  const programResult=programsSchema.safeParse(programs.data)
  const majors=majorResult.success?majorResult.data:[]
  const available=collegeResult.success?collegeResult.data.filter(item=>item.degrees.includes(degree)&&item.name.toLowerCase().includes(collegeSearch.toLowerCase())):[]
  const related=majors.filter(major=>fields.some(f=>f.code===major.cip_code))
  const selectedMajor=majors.find(major=>major.cip_code===selected)
  const chosen=programResult.success?programResult.data.majors.find(major=>major.cip_code===selected):undefined
  const loading=catalog.loading||colleges.loading||programs.loading
  const error=catalog.error||colleges.error||programs.error
  return <div className="future-explore">
    <button className="link" onClick={close}>Back to quiz result</button>
    <h2>Explore Your Future</h2>
    <p>United States education data. Estimates in USD do not guarantee earnings. Verify programs with the institution before making decisions.</p>
    {fields.length>0&&<ul className="future-local">{fields.map(field=><li key={field.code}>{field.name}</li>)}</ul>}
    {!online&&<p role="status">You are offline. Local field suggestions are available above; connect to view university data.</p>}
    {error&&<div role="alert">GradBuddy data is unavailable. <button className="link" onClick={()=>setRevision(i=>i+1)}>Try again</button></div>}
    {loading&&<p role="status">Loading GradBuddy data…</p>}
    <label>Degree
      <select value={degree} onChange={event=>{setDegree(event.target.value as Degree);setCollege('')}}>
        <option value="bachelors">Bachelor’s</option><option value="associates">Associate’s</option><option value="masters">Master’s</option>
      </select>
    </label>
    {related.length>0&&<section aria-label="Related program comparison"><h3>Related program comparison</h3>
      {related.map(major=><article className="future-program" key={major.cip_code}><h4>{major.name}</h4><Earnings major={major}/><button className="link" onClick={()=>setSelected(major.cip_code)}>Explore this field</button></article>)}
    </section>}
    {majors.length>0&&<>
      <label>Search fields of study<input value={fieldSearch} onChange={e=>setFieldSearch(e.target.value)} placeholder="e.g. Biology"/></label>
      <label>Field of study<select value={selected} onChange={e=>setSelected(e.target.value)}>
        <option value="">Choose field</option>
        {majors.filter(major=>major.cip_code===selected||major.name.toLowerCase().includes(fieldSearch.toLowerCase())).map(major=><option key={major.cip_code} value={major.cip_code}>{major.name}</option>)}
      </select></label>
      {selectedMajor&&<article className="future-program"><h3>National estimate</h3><p>{selectedMajor.name}</p><Earnings major={selectedMajor}/></article>}
    </>}
    <h3>Find a college</h3>
    <label>US state<select value={state} onChange={e=>{setState(e.target.value);setCollege('');setLookup(false)}}>{states.map(item=><option key={item}>{item}</option>)}</select></label>
    <button className="review-again" disabled={!online} onClick={()=>{setLookup(true);setRevision(i=>i+1)}}>Find colleges</button>
    {collegeResult.success&&<>
      <label>Search college<input value={collegeSearch} onChange={e=>setCollegeSearch(e.target.value)} placeholder="College name"/></label>
      {available.length===0&&<p>No colleges match this search and degree.</p>}
      <label>College<select value={college} onChange={e=>setCollege(e.target.value)}>
        <option value="">Select a college</option>
        {available.map(item=><option value={item.unit_id} key={item.unit_id}>{item.name}</option>)}
      </select></label>
    </>}
    {programResult.success&&<article className="future-program"><h3>{programResult.data.college.name}</h3>
      <p>{degree} · {chosen?.name??'Choose a field of study'}</p>
      {chosen&&<><p>{chosen.at_school===true?'School reports pay for this field.':'School-specific reporting unavailable; this does not establish program availability.'}</p><Earnings major={chosen}/></>}
      <h4>Fields with reported school pay</h4>
      <select aria-label="Reported school field" value={chosen?.at_school?selected:''} onChange={e=>setSelected(e.target.value)}>
        <option value="">Choose reported field</option>
        {programResult.data.majors.filter(m=>m.at_school).map(m=><option key={m.cip_code} value={m.cip_code}>{m.name}</option>)}
      </select>
    </article>}
    <p className="future-credit">Powered by GradBuddy · Public catalog data</p>
  </div>
}
