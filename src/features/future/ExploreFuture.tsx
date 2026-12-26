import { useEffect,useState } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
  if(major.pay?.amount===undefined)return <p>{t('future.payUnavailable')}</p>
  const basis=major.pay.basis
  return <div className="future-pay">
    <span className="future-money">{usd.format(major.pay.amount)} USD</span>
    <p>{t('future.payLine', { source: basis?.source ? sourceNames[basis.source] : t('future.sourceUnspecified') })}</p>
    <p>{t('future.yearLine', { dataYear: basis?.data_year ?? t('future.unknown'), projectedYear: basis?.projected_to_year ?? t('future.unknown') })}</p>
    {basis?.equivalent_major_name&&<p>{t('future.equivalentProgram', { name: basis.equivalent_major_name })}</p>}
  </div>
}
export default function ExploreFuture({fields,close}:{fields:StudyField[],close:()=>void}) {
  const { t } = useTranslation()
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
  useEffect(()=>{
    if(college&&collegeResult.success&&!available.some(item=>item.unit_id===college))setCollege('')
  },[college,collegeResult.success,available])
  const related=majors.filter(major=>fields.some(f=>f.code===major.cip_code))
  const selectedMajor=majors.find(major=>major.cip_code===selected)
  const chosen=programResult.success?programResult.data.majors.find(major=>major.cip_code===selected):undefined
  const loading=catalog.loading||colleges.loading||programs.loading
  const error=catalog.error||colleges.error||programs.error
  return <div className="future-explore">
    <button className="link" onClick={close}>{t('future.back')}</button>
    <h2>{t('future.title')}</h2>
    <p>{t('future.disclaimer')}</p>
    {fields.length>0&&<ul className="future-local">{fields.map(field=><li key={field.code}>{field.name}</li>)}</ul>}
    {!online&&<p role="status">{t('future.offline')}</p>}
    {error&&<div role="alert">{t('future.unavailable')} <button className="link" onClick={()=>setRevision(i=>i+1)}>{t('future.tryAgain')}</button></div>}
    {loading&&<p role="status">{t('future.loadingData')}</p>}
    <label>{t('future.degree')}
      <select value={degree} onChange={event=>{setDegree(event.target.value as Degree);setCollege('')}}>
        <option value="bachelors">{t('future.bachelors')}</option><option value="associates">{t('future.associates')}</option><option value="masters">{t('future.masters')}</option>
      </select>
    </label>
    {related.length>0&&<section aria-label={t('future.relatedHeading')}><h3>{t('future.relatedHeading')}</h3>
      {related.map(major=><article className="future-program" key={major.cip_code}><h4>{major.name}</h4><Earnings major={major}/><button className="link" onClick={()=>setSelected(major.cip_code)}>{t('future.exploreField')}</button></article>)}
    </section>}
    {majors.length>0&&<>
      <label>{t('future.searchFields')}<input value={fieldSearch} onChange={e=>setFieldSearch(e.target.value)} placeholder={t('future.searchFieldsPlaceholder')}/></label>
      <label>{t('future.fieldOfStudy')}<select value={selected} onChange={e=>setSelected(e.target.value)}>
        <option value="">{t('future.chooseField')}</option>
        {majors.filter(major=>major.cip_code===selected||major.name.toLowerCase().includes(fieldSearch.toLowerCase())).map(major=><option key={major.cip_code} value={major.cip_code}>{major.name}</option>)}
      </select></label>
      {selectedMajor&&<article className="future-program"><h3>{t('future.nationalEstimate')}</h3><p>{selectedMajor.name}</p><Earnings major={selectedMajor}/></article>}
    </>}
    <h3>{t('future.findCollege')}</h3>
    <label>{t('future.usState')}<select value={state} onChange={e=>{setState(e.target.value);setCollege('');setLookup(false)}}>{states.map(item=><option key={item}>{item}</option>)}</select></label>
    <button className="review-again" disabled={!online} onClick={()=>{setLookup(true);setRevision(i=>i+1)}}>{t('future.findColleges')}</button>
    {collegeResult.success&&<>
      <label>{t('future.searchCollege')}<input value={collegeSearch} onChange={e=>setCollegeSearch(e.target.value)} placeholder={t('future.searchCollegePlaceholder')}/></label>
      {available.length===0&&<p>{t('future.noColleges')}</p>}
      <label>{t('future.college')}<select value={college} onChange={e=>setCollege(e.target.value)}>
        <option value="">{t('future.selectCollege')}</option>
        {available.map(item=><option value={item.unit_id} key={item.unit_id}>{item.name}</option>)}
      </select></label>
    </>}
    {programResult.success&&<article className="future-program"><h3>{programResult.data.college.name}</h3>
      <p>{t(`future.${degree}`)} · {chosen?.name??t('future.chooseField')}</p>
      {chosen&&<><p>{chosen.at_school===true?t('future.schoolReportsPay'):t('future.schoolNoReport')}</p><Earnings major={chosen}/></>}
      <h4>{t('future.reportedFieldsHeading')}</h4>
      <select aria-label={t('future.reportedFieldAria')} value={chosen?.at_school?selected:''} onChange={e=>setSelected(e.target.value)}>
        <option value="">{t('future.chooseReportedField')}</option>
        {programResult.data.majors.filter(m=>m.at_school).map(m=><option key={m.cip_code} value={m.cip_code}>{m.name}</option>)}
      </select>
    </article>}
    <p className="future-credit">{t('future.credit')}</p>
  </div>
}
