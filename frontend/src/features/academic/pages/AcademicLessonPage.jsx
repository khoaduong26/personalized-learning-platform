import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import LessonSectionsEditor from '../components/LessonSectionsEditor'
import LessonActivitiesEditor from '../components/LessonActivitiesEditor'
import LessonCurriculumToc from '../components/LessonCurriculumToc'
import LessonReading from '../components/LessonReading'
import LessonImagePreview from '../components/LessonImagePreview'
import { getAcademicSession, getLesson, getLessons, getSubjects, getTopics, updateLesson, uploadLessonImage } from '../services/academicApi'
import { parseLearningSections, serializeLearningSections } from '../utils/lessonContent'
import { MAX_LESSON_IMAGES, validateLessonImages } from '../utils/lessonImages'
import '../styles/academic.css'
import '../styles/academic-lesson.css'

const imageDefaults = { placement: 'AFTER_CONTENT', alignment: 'CENTER', displaySize: 'MEDIUM', altText: '', caption: '' }

export default function AcademicLessonPage({ WorkspacePage, SystemPage }) {
  const { lessonId } = useParams()
  const [params] = useSearchParams()
  return <AcademicLesson WorkspacePage={WorkspacePage} SystemPage={SystemPage} key={lessonId} lessonId={lessonId}
    editActivities={params.get('edit') === 'activities'} />
}

function AcademicLesson({ lessonId, WorkspacePage, SystemPage, editActivities }) {
  const [user, setUser] = useState(null)
  const [lesson, setLesson] = useState(null)
  const [canEdit, setCanEdit] = useState(false)
  const [form, setForm] = useState(null)
  const [state, setState] = useState('loading')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [sourceSubjectId, setSourceSubjectId] = useState(null)
  const [importing, setImporting] = useState(false)
  const [importMessage, setImportMessage] = useState('')

  useEffect(() => {
    document.title = 'Bài học · EduLearn'
    let active = true
    Promise.all([getAcademicSession(), getLesson(lessonId), getSubjects()]).then(([session, item, subjects]) => {
      if (!active) return
      if (!['ADMIN', 'TEACHER'].includes(session.role)) { setState('forbidden'); return }
      const subject = subjects.find(value => value.id === item.subjectId)
      const allowed = session.role === 'ADMIN'
        ? Boolean(subject?.shared)
        : Boolean(subject && !subject.shared && subject.ownerId === session.id)
      setUser(session)
      setLesson(item)
      setCanEdit(allowed)
      const originalName = subject?.name.endsWith(' - copy') ? subject.name.slice(0, -7) : null
      const originals = session.role === 'TEACHER' && allowed && originalName
        ? subjects.filter(value => value.shared && value.name === originalName) : []
      setSourceSubjectId(originals.length === 1 ? originals[0].id : null)
      setForm(toForm(item))
      if (allowed && editActivities) setEditing(true)
      document.title = `${item.name} · EduLearn`
      setState('ready')
    }).catch(error => { if (active) setState(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : error.status === 404 ? 'not-found' : 'error') })
    return () => { active = false }
  }, [lessonId, editActivities])

  useEffect(() => {
    if (!editing || !editActivities || state !== 'ready') return
    const section = document.getElementById('lesson-activity-editor')
    section?.scrollIntoView({ block: 'start' })
    section?.focus({ preventScroll: true })
  }, [editing, editActivities, state])

  function beginEditing() {
    setForm(toForm(lesson))
    setNotice(null)
    setEditing(true)
  }

  async function importActivities() {
    if (!sourceSubjectId || importing || form.activities.length) return
    setImporting(true)
    setNotice(null)
    setImportMessage('')
    try {
      const topics = await getTopics(sourceSubjectId)
      const matchingTopics = topics.filter(topic => topic.name === lesson.topicName)
      if (matchingTopics.length !== 1) throw new Error('Không tìm thấy chủ đề tương ứng trong chương trình chung.')
      const lessons = await getLessons(matchingTopics[0].id)
      const matches = lessons.filter(item => item.name === lesson.name)
      if (matches.length !== 1) throw new Error('Không tìm thấy bài học tương ứng trong chương trình chung.')
      const source = await getLesson(matches[0].id)
      if (!source.activities?.length) throw new Error('Bài học chung chưa có hoạt động tương tác.')
      setForm(current => current.activities.length ? current : { ...current, activities: source.activities })
      setImportMessage('Đã đưa hoạt động vào biểu mẫu. Hãy xem lại và lưu bài học để áp dụng.')
    } catch (error) {
      setImportMessage(error.message || 'Chưa lấy được hoạt động.')
    } finally {
      setImporting(false)
    }
  }

  async function save(event) {
    event.preventDefault()
    if (!canEdit || busy || importing) return
    setBusy(true)
    setNotice(null)
    try {
      const images = []
      for (const image of form.images) {
        if (!image.file) { images.push(image); continue }
        const { url } = await uploadLessonImage(lesson.id, image.file)
        const uploaded = { ...image, file: undefined, url }
        images.push(uploaded)
        setForm(current => ({ ...current, images: current.images.map(item => item.key === image.key ? uploaded : item) }))
      }
      const saved = await updateLesson(lesson.id, form.name, form.description, serializeLearningSections(form.sections), images, lesson.topicId, form.activities)
      setLesson(saved)
      setForm(toForm(saved))
      setEditing(false)
      setNotice({ text: 'Đã lưu nội dung bài học.', tone: 'success' })
    } catch (error) {
      setNotice({ text: error.message || 'Chưa lưu được bài học. Vui lòng thử lại.', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở bài học…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để mở bài học" returnTo="/academic" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Bạn không có quyền xem bài học" description="Dùng tài khoản có quyền quản lý chương trình để tiếp tục." />
  if (state === 'not-found') return <SystemPage variant="not-found" title="Không tìm thấy bài học" backTo="/academic" backLabel="Về chương trình học" />
  if (state === 'error') return <SystemPage variant="error" title="Chưa tải được bài học" retry={() => window.location.reload()} backTo="/academic" backLabel="Về chương trình học" />

  return <WorkspacePage className="academic-shell academic-lesson-shell" user={user} onLogout={() => setUser(null)}
    backTo={`/academic?program=${lesson.subjectId}&collection=${user.role === 'TEACHER' && canEdit ? 'owned' : 'shared'}`} backLabel="Về chương trình học">
    <div className="academic-lesson-context">{lesson.subjectName} <b>›</b> {lesson.topicName}</div>
    {notice && <div className="academic-notice" data-tone={notice.tone} role={notice.tone === 'error' ? 'alert' : 'status'}>
      <span>{notice.text}</span>
      <button type="button" className="ui-button ui-button--icon" onClick={() => setNotice(null)} aria-label="Đóng thông báo">×</button>
    </div>}
    <article className="academic-lesson-card">
      <div className={`academic-lesson-layout${editing ? ' is-editing' : ''}`}>
      {!editing && <LessonCurriculumToc subjectId={lesson.subjectId} subjectName={lesson.subjectName} currentLessonId={lesson.id} lessonPathPrefix="/academic/lessons" />}
      <div className="academic-lesson-main">
      <header className="academic-lesson-heading" id="lesson-overview">
        <div><h1>{editing ? 'Chỉnh sửa bài học' : lesson.name}</h1>{!editing && lesson.description && <p>{lesson.description}</p>}</div>
        {canEdit && !editing && <button className="ui-button ui-button--primary" type="button" onClick={beginEditing}>Chỉnh sửa bài học</button>}
      </header>
      {!canEdit && <p className="academic-lesson-readonly">Chương trình chung đang ở chế độ chỉ xem. Giáo viên có thể lưu một bản riêng để chỉnh sửa.</p>}
      {editing ? <form onSubmit={save}><fieldset className="academic-lesson-editor" disabled={busy || importing}>
        <label>Tên bài học<input required maxLength={160} value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} /></label>
        <label>Mô tả / nguồn<textarea maxLength={5000} rows="2" value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} placeholder="Mục tiêu hoặc trang sách tham khảo" /></label>
        <LessonSectionsEditor sections={form.sections} onChange={sections => setForm(current => ({ ...current, sections }))} />
        {sourceSubjectId && <div className="academic-lesson-import">
          {!form.activities.length && <button type="button" className="ui-button"
            disabled={importing || busy} onClick={importActivities}>
            {importing ? 'Đang lấy hoạt động…' : 'Lấy hoạt động từ chương trình chung'}
          </button>}
          {importMessage && <p role="status">{importMessage}</p>}
        </div>}
        <LessonActivitiesEditor lessonId={lesson.id} activities={form.activities} onChange={activities => setForm(current => ({
          ...current, activities: typeof activities === 'function' ? activities(current.activities) : activities,
        }))} />
        <ImageEditor images={form.images} onChange={images => setForm(current => ({ ...current, images }))} />
        <div className="academic-lesson-editor-actions"><button className="ui-button ui-button--primary" type="submit" disabled={busy || !form.name.trim()}>{busy ? 'Đang lưu…' : 'Lưu bài học'}</button><button type="button" className="ui-button" onClick={() => { setForm(toForm(lesson)); setNotice(null); setEditing(false) }}>Hủy</button></div>
      </fieldset></form> : <LessonReading lesson={lesson} emptyTitle="Chưa có nội dung ôn tập"
        emptyDescription={canEdit ? 'Chọn Chỉnh sửa bài học để thêm nội dung.' : 'Nội dung bài học đang được cập nhật.'} />}
      </div>
      </div>
    </article>
  </WorkspacePage>
}

function toForm(lesson) {
  return {
    name: lesson.name || '', description: lesson.description || '', sections: parseLearningSections(lesson.learningContent),
    activities: lesson.activities || [],
    images: (lesson.images || []).map((image, index) => ({ ...image, key: `saved-${lesson.id}-${index}` })),
  }
}

function ImageEditor({ images, onChange }) {
  const [fileError, setFileError] = useState('')
  const counter = useRef(0)
  function addFiles(event) {
    const files = [...event.target.files]
    event.target.value = ''
    const error = validateLessonImages(files, images.length)
    setFileError(error)
    if (error) return
    onChange([...images, ...files.map(file => ({
      ...imageDefaults, key: `new-${++counter.current}`, file,
    }))])
  }
  function update(index, key, value) {
    onChange(images.map((image, position) => position === index ? { ...image, [key]: value } : image))
  }
  function move(index, delta) {
    const next = [...images]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }
  return <section className="academic-lesson-image-editor"><div><h2>Hình minh họa</h2><p>Chọn vị trí, cách căn và thứ tự ảnh trong bài.</p></div>
    <label className="academic-lesson-file-input">Thêm ảnh ({images.length}/{MAX_LESSON_IMAGES})<input type="file" accept="image/jpeg,image/png" multiple disabled={images.length >= MAX_LESSON_IMAGES} onChange={addFiles} /><small>JPEG hoặc PNG, tối đa 2 MB mỗi ảnh.</small></label>
    {fileError && <p role="alert">{fileError}</p>}
    {images.map((image, index) => <div className="academic-lesson-image-row" key={image.key || image.url}>
      <LessonImagePreview image={image} />
      <div className="academic-lesson-image-fields">
        <label>Mô tả ảnh<input maxLength={200} value={image.altText || ''} onChange={event => update(index, 'altText', event.target.value)} /></label>
        <label>Chú thích<input maxLength={300} value={image.caption || ''} onChange={event => update(index, 'caption', event.target.value)} /></label>
        <div className="academic-lesson-image-selects">
          <label>Vị trí<select value={image.placement} onChange={event => update(index, 'placement', event.target.value)}><option value="BEFORE_CONTENT">Trước nội dung</option><option value="AFTER_CONTENT">Sau nội dung</option></select></label>
          <label>Căn ảnh<select value={image.alignment} onChange={event => update(index, 'alignment', event.target.value)}><option value="LEFT">Trái</option><option value="CENTER">Giữa</option><option value="RIGHT">Phải</option></select></label>
          <label>Kích thước<select value={image.displaySize} onChange={event => update(index, 'displaySize', event.target.value)}><option value="SMALL">Nhỏ</option><option value="MEDIUM">Vừa</option><option value="LARGE">Lớn</option></select></label>
        </div>
      </div>
      <div className="academic-lesson-image-actions"><button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Đưa ảnh lên">↑</button><button type="button" disabled={index === images.length - 1} onClick={() => move(index, 1)} aria-label="Đưa ảnh xuống">↓</button><button type="button" onClick={() => onChange(images.filter((_, position) => position !== index))} aria-label="Gỡ ảnh">×</button></div>
    </div>)}
  </section>
}
