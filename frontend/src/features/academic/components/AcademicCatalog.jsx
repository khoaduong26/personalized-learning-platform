import { Link } from 'react-router-dom'
import '../styles/academic-catalog.css'

export default function AcademicCatalog({
  subjects, selectedSubject, topics, lessons, isTeacher, canCreateSubject, canEditSubject, busy, loading,
  onSelect, onBack, onCreate, onEdit, onDelete, onCopy, renderForm, formTarget, assignmentPanel,
}) {
  if (!selectedSubject) return <section className="academic-catalog" aria-label="Danh sách chương trình">
    <header className="academic-catalog-header">
      <div><h2>Chọn chương trình</h2><p>Bấm vào một thẻ để xem các bài học.</p></div>
    </header>
    {renderForm('subject')}
    {subjects.length ? <div className="academic-catalog-grid">
      {subjects.map(subject => <article className="academic-catalog-card" key={subject.id}>
        <button className="academic-catalog-card-main" type="button" disabled={busy} onClick={() => onSelect(subject.id)}>
          <span className="academic-catalog-card-icon" aria-hidden="true">▤</span>
          <strong>{subject.name}</strong><small>{subject.topicCount} chủ đề</small>
          <span className="academic-catalog-open">Xem bài học →</span>
        </button>
        <div className="academic-catalog-actions">
          {isTeacher && subject.shared
            ? <button type="button" className="ui-button" disabled={busy} onClick={() => onCopy(subject)}>Lưu bản riêng</button>
            : <>
              <button type="button" className="ui-button" disabled={busy} onClick={() => onEdit('subject', subject)}>Sửa</button>
              <button type="button" className="ui-button" disabled={busy} onClick={() => onDelete('subject', subject)}>Xóa</button>
            </>}
        </div>
      </article>)}
    </div> : <p className="academic-empty">Chưa có chương trình trong danh mục này.</p>}
    {canCreateSubject && <button type="button" className="ui-button ui-button--primary academic-catalog-add" disabled={busy} onClick={() => onCreate('subject')}>
      {isTeacher ? '+ Tạo chương trình riêng' : '+ Tạo chương trình'}</button>
    }
  </section>

  return <section className="academic-catalog" aria-label="Bài học trong chương trình">
    <button className="academic-catalog-back" type="button" disabled={busy} onClick={onBack}>← Tất cả chương trình</button>
    <header className="academic-catalog-header">
      <div><h2>{selectedSubject.name}</h2><p>Các bài học được nhóm theo chủ đề.</p></div>
      <div className="academic-catalog-actions">
        {canEditSubject ? <>
          <button type="button" className="ui-button" disabled={busy} onClick={() => onEdit('subject', selectedSubject)}>Sửa chương trình</button>
          <button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={() => onCreate('topic')}>+ Thêm chủ đề</button>
        </> : <button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={() => onCopy(selectedSubject)}>Lưu bản riêng</button>}
      </div>
    </header>
    {renderForm('subject')}{renderForm('topic')}
    {loading ? <p role="status">Đang tải các bài học…</p> : <>
      {!topics.length && <p className="academic-empty">Chương trình chưa có chủ đề. Thêm chủ đề để bắt đầu tạo bài học.</p>}
      {topics.map(topic => {
        const topicLessons = lessons.filter(lesson => lesson.topicId === topic.id)
        return <section className="academic-catalog-topic" key={topic.id}>
          <header className="academic-catalog-header">
            <div><h3>{topic.name}</h3><p>{topicLessons.length} bài học</p></div>
            {canEditSubject && <div className="academic-catalog-actions">
              <button type="button" className="ui-button" disabled={busy} onClick={() => onEdit('topic', topic)}>Sửa chủ đề</button>
              <button type="button" className="ui-button" disabled={busy} onClick={() => onDelete('topic', topic)}>Xóa</button>
              <button type="button" className="ui-button" disabled={busy} onClick={() => onCreate('lesson', null, topic.id)}>+ Thêm bài học</button>
            </div>}
          </header>
          {formTarget?.kind === 'lesson' && formTarget.topicId === topic.id && renderForm('lesson', topic.id)}
          {topicLessons.length ? <div className="academic-catalog-grid">
            {topicLessons.map((lesson, index) => <article className="academic-catalog-card academic-catalog-lesson" key={lesson.id}>
              <Link className="academic-catalog-card-main" to={`/academic/lessons/${lesson.id}`}>
                <span className="academic-catalog-card-icon" aria-hidden="true">{index + 1}</span>
                <strong>{lesson.name}</strong><small>{lesson.description || 'Bài học'}</small>
                {!!lesson.activities?.length && <small>{lesson.activities.length} hoạt động tương tác</small>}
                <span className="academic-catalog-open">Xem bài →</span>
              </Link>
              {canEditSubject && <div className="academic-catalog-actions">
                <Link className="ui-button" to={`/academic/lessons/${lesson.id}?edit=activities`}>
                  {lesson.activities?.length ? 'Sửa hoạt động' : 'Thêm hoạt động'}
                </Link>
                <button type="button" className="ui-button" disabled={busy} onClick={() => onEdit('lesson', lesson, topic.id)}>Sửa</button>
                <button type="button" className="ui-button" disabled={busy} onClick={() => onDelete('lesson', lesson)}>Xóa</button>
              </div>}
            </article>)}
          </div> : <p className="academic-empty">Chủ đề này chưa có bài học.</p>}
        </section>
      })}
    </>}
    {assignmentPanel}
  </section>
}
