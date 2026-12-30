import { parseLearningSections } from '../utils/lessonContent'
import LessonActivities from './LessonActivities'

export default function LessonReading({ lesson, emptyTitle, emptyDescription }) {
  const images = lesson.images || []
  const hasContent = Boolean(lesson.learningContent?.trim())

  return (
    <div className="academic-lesson-reading">
      <LessonImages title="Hình minh họa đầu bài" images={images.filter(image => image.placement === 'BEFORE_CONTENT')} />
      {hasContent ? parseLearningSections(lesson.learningContent).map((section, index) => (
        <section className="academic-lesson-content-section" key={index}>
          <h2>{section.title}</h2>
          <div className="academic-lesson-content">{section.content}</div>
        </section>
      )) : <section className="academic-lesson-empty">
        <h2>{emptyTitle}</h2>
        <p>{emptyDescription}</p>
      </section>}
      <LessonImages title="Hình minh họa cuối bài" images={images.filter(image => image.placement === 'AFTER_CONTENT')} />
      <LessonActivities activities={lesson.activities || []} />
    </div>
  )
}

function LessonImages({ title, images }) {
  if (!images.length) return null
  return (
    <section className="academic-lesson-image-section">
      <h2>{title}</h2>
      <div className="academic-lesson-images">
        {images.map((image, index) => (
          <figure key={`${image.url}-${index}`} className={`is-${image.alignment?.toLowerCase() || 'center'} is-${image.displaySize?.toLowerCase() || 'medium'}`}>
            <img src={image.url} alt={image.altText || image.caption || 'Hình minh họa bài học'} loading="lazy" />
            {image.caption && <figcaption>{image.caption}</figcaption>}
          </figure>
        ))}
      </div>
    </section>
  )
}
