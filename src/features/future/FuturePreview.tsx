import { lazy,Suspense,useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Lesson } from '../../lib/schema'
import { matchFields } from './topicMatching'
import './future.css'

const ExploreFuture=lazy(()=>import('./ExploreFuture'))

export function FuturePreview({lesson}:{lesson:Lesson}) {
  const { t } = useTranslation()
  const [open,setOpen]=useState(false)
  const fields=matchFields(lesson)
  return <section className="future-preview" aria-label={t('future.title')}>
    {open ? <Suspense fallback={<p role="status">{t('future.loading')}</p>}>
      <ExploreFuture fields={fields} close={()=>setOpen(false)} />
    </Suspense> : <>
      <h2>{t('future.title')}</h2>
      {fields.length>0&&<ul>{fields.map(field=><li key={field.code}>{field.name}</li>)}</ul>}
      <button className="review-again flash-entry" onClick={()=>setOpen(true)}>{t('future.open')}</button>
      <p className="future-credit">{t('future.credit')}</p>
    </>}
  </section>
}
