import { useTranslation } from 'react-i18next'
import { Icon } from '../../app/Icon'
import { languages, type Lesson } from '../../lib/schema'
import type { Sample } from '../generate/samples'

type Props = { lesson: Lesson, sample?: Sample, start: () => void, review: () => void, askTutor?: () => void }

export function Reader({ lesson, sample, start, review, askTutor }: Props) {
  const { t } = useTranslation()
  const source = lesson.source
  return <article className="panel reader">
    <div className="meta">
      {sample ? t('reader.sampleBadge') : t('reader.aiBadge')} · <span lang={lesson.lang}>{languages[lesson.lang]}</span> · {t(`library.sources.${source.kind}`)}
    </div>
    <h1 lang={lesson.lang}>{lesson.title}</h1>
    {sample && <details>
      <summary>{t('reader.viewSource')}</summary>
      <section className="source" lang={lesson.lang}>
        <h2>{lesson.title}</h2>
        <img src={`/samples/${sample.key}.svg`} alt="" />
        <p>{sample.sourceText}</p>
        {(lesson.lang !== 'en' || sample.key === 'plants') && <a className="link" href={`/samples/${{ water: 'ro-water', plants: 'en-plants', volcano: 'fr-volcano' }[sample.key]}.jpg`} download lang="en">{t('reader.downloadJpeg')}</a>}
      </section>
    </details>}
    {source.kind === 'pdf' && (
      <p className="meta">
        PDF: {source.fileName}{source.pageRange ? ` (${source.pageRange})` : ''}
      </p>
    )}
    {source.kind === 'wikipedia' && (
      <aside className="wiki-attribution" aria-label={t('wiki.attributionHeading')}>
        <p><strong>{t('wiki.attributionHeading')}</strong></p>
        <p>{source.adaptationNotice}</p>
        <ul>
          <li><a className="link" href={source.sourceUrl} target="_blank" rel="noopener noreferrer">{t('wiki.sourceLink')}</a></li>
          <li><a className="link" href={source.revisionUrl} target="_blank" rel="noopener noreferrer">{t('wiki.revisionLink')}{source.revisionId ? ` (#${source.revisionId})` : ''}</a></li>
          <li><a className="link" href={source.contributorsUrl} target="_blank" rel="noopener noreferrer">{t('wiki.contributorsLink')}</a></li>
          <li><a className="link" href={source.licenseUrl} target="_blank" rel="noopener noreferrer">{source.licenseName}</a></li>
        </ul>
      </aside>
    )}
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
    {askTutor && <button className="review-again flash-entry" onClick={askTutor}>{t('tutor.askButton')}</button>}
  </article>
}
