import { Icon } from '../../app/Icon'
import { languages, type Lesson } from '../../lib/schema'
import type { Sample } from '../generate/samples'

type Props = { lesson: Lesson, sample?: Sample, start: () => void, review: () => void }

export function Reader({ lesson, sample, start, review }: Props) {
  return <article className="panel reader">
    <div className="meta">{sample ? 'Prepared sample lesson' : 'Study lesson · Check facts against the source; AI can make mistakes'} · <span lang={lesson.lang}>{languages[lesson.lang]}</span></div>
    <h1 lang={lesson.lang}>{lesson.title}</h1>
    {sample && <details>
      <summary>View source page</summary>
      <section className="source" lang={lesson.lang}>
        <h2>{lesson.title}</h2>
        <img src={`/samples/${sample.key}.svg`} alt="" />
        <p>{sample.sourceText}</p>
        {(lesson.lang !== 'en' || sample.key === 'plants') && <a className="link" href={`/samples/${{water:'ro-water', plants:'en-plants', volcano:'fr-volcano'}[sample.key]}.jpg`} download lang="en">Download illustrated page (JPEG)</a>}
      </section>
    </details>}
    <h2>Summary</h2>
    <p lang={lesson.lang}>{lesson.summary}</p>
    <h2>Glossary</h2>
    <dl lang={lesson.lang}>
      {lesson.glossary.map(({ term, definition }, i) => <div key={i}>
        <dt>{term}</dt><dd>{definition}</dd>
      </div>)}
    </dl>
    <button className="primary" onClick={start}>Start quiz <Icon name="arrow" /></button>
    <button className="review-again flash-entry" onClick={review}>Study flashcards</button>
  </article>
}
