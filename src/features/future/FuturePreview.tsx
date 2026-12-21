import { lazy,Suspense,useState } from 'react'
import type { Lesson } from '../../lib/schema'
import { matchFields } from './topicMatching'
import './future.css'

const ExploreFuture=lazy(()=>import('./ExploreFuture'))

export function FuturePreview({lesson}:{lesson:Lesson}) {
  const [open,setOpen]=useState(false)
  const fields=matchFields(lesson)
  return <section className="future-preview" aria-label="Explore Your Future">
    {open ? <Suspense fallback={<p role="status">Opening exploration…</p>}>
      <ExploreFuture fields={fields} close={()=>setOpen(false)} />
    </Suspense> : <>
      <h2>Where could this knowledge take you?</h2>
      <p>{fields.length?'Related fields to explore, whatever your quiz score.':'Browse fields of study that interest you.'}</p>
      {fields.length>0&&<ul>{fields.map(field=><li key={field.code}>{field.name}</li>)}</ul>}
      <button className="review-again flash-entry" onClick={()=>setOpen(true)}>Explore your future</button>
      <p className="future-credit">Powered by GradBuddy</p>
    </>}
  </section>
}
