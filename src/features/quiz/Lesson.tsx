import { useTranslation } from 'react-i18next'
import { Icon } from '../../app/Icon'
import { languages, type Lesson } from '../../lib/schema'
import type { Sample } from '../generate/samples'

type Props = { lesson: Lesson, sample?: Sample, start: () => void, review: () => void }

export function Reader({ lesson, sample, start, review }: Props) {
  const { t } = useTranslation()
  return <article className="panel reader">
    <div className="meta">{sample ? t('reader.sampleBadge') : t('reader.aiBadge')} · <span lang={lesson.lang}>{languages[lesson.lang]}</span></div>
    <h1 lang={lesson.lang}>{lesson.title}</h1>
    {sample && <details>
      <summary>{t('reader.viewSource')}</summary>
      <section className="source" lang={lesson.lang}>
        <h2>{lesson.title}</h2>
        <img src={`/samples/${sample.key}.svg`} alt="" />
        <p>{sample.sourceText}</p>
        {(lesson.lang !== 'en' || sample.key === 'plants') && <a className="link" href={`/samples/${{water:'ro-water', plants:'en-plants', volcano:'fr-volcano'}[sample.key]}.jpg`} download lang="en">{t('reader.downloadJpeg')}</a>}
      </section>
    </details>}
    <h2>{t('reader.summary')}</h2>
    <p lang={lesson.lang}>{lesson.summary}</p>
    <h2>{t('reader.glossary')}</h2>
    <dl lang={lesson.lang}>
      {lesson.glossary.map(({ term, definition }, i) => <div key={i}>
        <dt>{term}</dt><dd>{definition}</dd>
      </div>)}
    </dl>
    <button className="primary" onClick={start}>{t('reader.startQuiz')} <Icon name="arrow" /></button>
    <button className="review-again flash-entry" onClick={review}>{t('reader.studyFlashcards')}</button>
  </article>
}
