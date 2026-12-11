import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  copySubject, createLesson, createSubject, createTopic, deleteLesson, deleteSubject, deleteTopic,
  assignSubjectToClassrooms, getAcademicSession, getLessons, getSubjectClassrooms, getSubjects, getTopics, updateLesson, updateSubject, updateTopic,
  uploadLessonImage,
} from '../services/academicApi'
import '../styles/academic.css'
import '../styles/academic-lesson.css'
import WorkspacePage from '../../../app/layouts/WorkspacePage'
import SystemPage from '../../../app/layouts/SystemPage'
import Tabs from '../../../shared/components/ui/Tabs'
import Icon from '../../../shared/components/ui/Icon'
import Modal from '../../../shared/components/ui/Modal'
import LessonSectionsEditor from '../components/LessonSectionsEditor'
import LessonImagePreview from '../components/LessonImagePreview'
import { parseLearningSections, serializeLearningSections } from '../utils/lessonContent'
import { MAX_LESSON_IMAGES, validateLessonImages } from '../utils/lessonImages'

const emptyForm = { name: '', description: '', images: [], sections: [] }
const emptyLessonForm = { ...emptyForm, sections: [{ title: '', content: '' }] }

const collectionTabs = [
  { id: 'shared', label: 'Chương trình chung' },
  { id: 'owned', label: 'Chương trình của tôi' },
]

export default function AcademicPage() {
  const [user, setUser] = useState(null)
  const [access, setAccess] = useState('loading')
  const [subjects, setSubjects] = useState([])
  const [topics, setTopics] = useState([])
  const [lessons, setLessons] = useState([])
  const [subjectId, setSubjectId] = useState(null)
  const [collection, setCollection] = useState('shared')
  const [topicId, setTopicId] = useState(null)
  const [forms, setForms] = useState({ subject: emptyForm, topic: emptyForm, lesson: emptyLessonForm })
  const [editing, setEditing] = useState(null)
  const [catalogRevision, setCatalogRevision] = useState(0)
  const [subjectClassrooms, setSubjectClassrooms] = useState([])
  const [selectedClassroomIds, setSelectedClassroomIds] = useState([])
  const [classroomAssignmentsLoading, setClassroomAssignmentsLoading] = useState(false)
  const [classroomAssignmentsSaving, setClassroomAssignmentsSaving] = useState(false)
  const [assignmentError, setAssignmentError] = useState('')
  const [assignmentRevision, setAssignmentRevision] = useState(0)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [previousAssignmentSubjectId, setPreviousAssignmentSubjectId] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const isTeacher = user?.role === 'TEACHER'
  const visibleSubjects = isTeacher
    ? subjects.filter(item => collection === 'shared' ? item.shared : !item.shared)
    : subjects.filter(item => item.shared)
  const selectedSubject = subjects.find(item => item.id === subjectId)
  const assignmentSubjectId = isTeacher && access === 'allowed' && selectedSubject && !selectedSubject.shared
    ? selectedSubject.id : null

  if (previousAssignmentSubjectId !== assignmentSubjectId) {
    setPreviousAssignmentSubjectId(assignmentSubjectId)
    setSubjectClassrooms([])
    setSelectedClassroomIds([])
    setAssignmentError('')
    setClassroomAssignmentsLoading(assignmentSubjectId !== null)
  }

  const loadSubjects = useCallback(async () => {
    const items = await getSubjects()
    setSubjects(items)
    setSubjectId(current => items.some(item => item.id === current)
      ? current
      : (items.find(item => item.shared)?.id ?? items[0]?.id ?? null))
  }, [])

  useEffect(() => {
    document.title = 'Chương trình học · TLCN'
    let active = true
    getAcademicSession().then(session => {
      if (!active) return
      setUser(session)
      if (!['ADMIN', 'TEACHER'].includes(session?.role)) { setAccess('forbidden'); return }
      return loadSubjects().then(() => { if (active) setAccess('allowed') })
    }).catch(error => {
      if (active) setAccess(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : 'error')
    })
    return () => { active = false }
  }, [loadSubjects])

  useEffect(() => {
    if (!subjectId || access !== 'allowed') return
    let active = true
    getTopics(subjectId).then(items => {
      if (!active) return
      setTopics(items)
      setTopicId(current => items.some(item => item.id === current) ? current : (items[0]?.id ?? null))
    }).catch(error => { if (active) setNotice({ text: error.message, tone: 'error' }) })
    return () => { active = false }
  }, [subjectId, access, catalogRevision])

  useEffect(() => {
    if (!topicId || access !== 'allowed') return
    let active = true
    getLessons(topicId).then(items => { if (active) setLessons(items) }).catch(error => { if (active) setNotice({ text: error.message, tone: 'error' }) })
    return () => { active = false }
  }, [topicId, access, catalogRevision])

  useEffect(() => {
    if (assignmentSubjectId === null) return
    let active = true
    getSubjectClassrooms(assignmentSubjectId).then(items => {
      if (!active) return
      setSubjectClassrooms(items)
      setSelectedClassroomIds(items.filter(item => item.assigned).map(item => item.classroomId))
    }).catch(loadError => {
      if (active) setAssignmentError(loadError.message)
    }).finally(() => {
      if (active) setClassroomAssignmentsLoading(false)
    })
    return () => { active = false }
  }, [assignmentSubjectId, assignmentRevision])

  const mutate = async (action, success) => {
    setBusy(true); setNotice(null)
    try {
      await action()
      setCatalogRevision(current => current + 1); setNotice({ text: success, tone: 'success' }); setEditing(null)
      try { await loadSubjects() } catch { setNotice({ text: `${success} Hãy tải lại trang để cập nhật danh sách.`, tone: 'success' }) }
      return true
    }
    catch (error) { setNotice({ text: error.message, tone: 'error' }); return false }
    finally { setBusy(false) }
  }

  const save = (kind, values) => {
    if (kind === 'subject') {
      let saved
      return mutate(async () => {
      if (editing?.kind === kind) saved = await updateSubject(editing.id, values.name)
      else saved = await createSubject(values.name)
      setForms(current => ({ ...current, subject: emptyForm }))
      if (saved && !editing) setSubjectId(saved.id)
    }, 'Đã lưu chương trình học.')
    }
    if (kind === 'topic') return mutate(async () => {
      if (editing?.kind === kind) await updateTopic(editing.id, values.name, subjectId)
      else await createTopic(values.name, subjectId)
      setForms(current => ({ ...current, topic: emptyForm }))
    }, 'Đã lưu chủ đề.')
    return mutate(async () => {
      const saved = editing?.kind === kind
        ? await updateLesson(editing.id, values.name, values.description, serializeLearningSections(values.sections), values.images.filter(image => !image.file), topicId)
        : await createLesson(values.name, values.description, serializeLearningSections(values.sections), [], topicId)
      if (!editing && saved?.id) {
        setEditing({ kind: 'lesson', id: saved.id })
        setCatalogRevision(current => current + 1)
      }
      const uploaded = new Map()
      for (const image of values.images.filter(item => item.file)) {
        const { url } = await uploadLessonImage(saved.id, image.file)
        uploaded.set(image.key, { ...image, url, file: undefined })
      }
      if (uploaded.size) {
        const finalImages = values.images.map(image => image.file ? uploaded.get(image.key) : image)
        await updateLesson(saved.id, values.name, values.description, serializeLearningSections(values.sections), finalImages, topicId)
      }
      setForms(current => ({ ...current, lesson: emptyLessonForm }))
    }, 'Đã lưu bài học.')
  }

  const beginEdit = (kind, item) => {
    setEditing({ kind, id: item.id })
    setForms(current => ({ ...current, [kind]: {
      name: item.name,
      description: item.description || '',
      sections: kind === 'lesson' ? parseLearningSections(item.learningContent) : [],
      images: (item.images || []).map((image, index) => ({ ...image, key: `saved-${item.id}-${index}` })),
    } }))
  }

  const remove = (kind, item) => { setNotice(null); setDeleteTarget({ kind, item }) }

  const confirmRemove = async () => {
    const { kind, item } = deleteTarget
    const action = kind === 'subject' ? deleteSubject : kind === 'topic' ? deleteTopic : deleteLesson
    const removed = await mutate(() => action(item.id).then(() => {
      if (kind === 'subject' && item.id === subjectId) {
        const remaining = subjects.filter(value => value.id !== item.id && (collection === 'shared' ? value.shared : !value.shared))
        setSubjectId(remaining[0]?.id ?? null); setTopics([]); setTopicId(null); setLessons([])
      }
      if (kind === 'topic' && item.id === topicId) { setTopicId(null); setLessons([]) }
      if (kind === 'lesson') setLessons(current => current.filter(lesson => lesson.id !== item.id))
    }), 'Đã xóa mục đã chọn.')
    if (removed) setDeleteTarget(null)
  }

  const copySharedSubject = async item => {
    let copy
    await mutate(async () => { copy = await copySubject(item.id) }, `Đã lưu “${item.name} - copy” vào chương trình của bạn.`)
    if (copy) {
      setCollection('owned')
      setTopics([]); setTopicId(null); setLessons([])
      setForms({ subject: emptyForm, topic: emptyForm, lesson: emptyLessonForm })
      setSubjectId(copy.id)
    }
  }

  const saveClassroomAssignments = async () => {
    setClassroomAssignmentsSaving(true)
    setNotice(null)
    try {
      const updated = await assignSubjectToClassrooms(subjectId, selectedClassroomIds)
      setSubjectClassrooms(updated)
      setSelectedClassroomIds(updated.filter(item => item.assigned).map(item => item.classroomId))
      setNotice({ text: `Đã cập nhật phân công chương trình cho ${updated.filter(item => item.assigned).length} lớp.`, tone: 'success' })
    } catch (saveError) {
      setNotice({ text: saveError.message, tone: 'error' })
    } finally {
      setClassroomAssignmentsSaving(false)
    }
  }

  const chooseCollection = next => {
    if (busy || classroomAssignmentsSaving || next === collection) return
    setCollection(next)
    const nextSubjects = subjects.filter(item => next === 'shared' ? item.shared : !item.shared)
    setSubjectId(nextSubjects[0]?.id ?? null)
    setTopics([]); setTopicId(null); setLessons([])
    setEditing(null)
  }

  function chooseSubject(id) {
    if (busy || classroomAssignmentsSaving || id === subjectId) return
    setSubjectId(id)
    setTopics([]); setTopicId(null); setLessons([]); setEditing(null)
    setForms({ subject: emptyForm, topic: emptyForm, lesson: emptyLessonForm })
  }

  function chooseTopic(id) {
    if (busy || id === topicId) return
    setTopicId(id)
    setLessons([]); setEditing(null)
    setForms(current => ({ ...current, topic: emptyForm, lesson: emptyLessonForm }))
  }

  if (access === 'loading') return <SystemPage variant="loading" title="Đang mở chương trình học…" />
  if (access === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để quản lý chương trình học" description="Dùng tài khoản giáo viên hoặc quản trị viên để tiếp tục." returnTo="/academic" />
  if (access === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho giáo viên và quản trị viên" description="Tài khoản hiện tại không có quyền quản lý chương trình học." />
  if (access === 'error') return <SystemPage variant="error" title="Chưa mở được chương trình học" description="Hãy thử tải lại trang." retry={() => window.location.reload()} />

  const collectionContent = <>
    {isTeacher && collection === 'shared' && <div className="academic-collection-hint"><Icon name="lock" /><strong>Chỉ xem</strong><span>Lưu bản riêng để chỉnh sửa và giao cho lớp.</span></div>}
    <div className="academic-breadcrumb"><span>Chương trình học</span><span>›</span><strong>{subjects.find(item => item.id === subjectId)?.name || 'Chọn môn học'}</strong>{topicId && <><span>›</span><strong>{topics.find(item => item.id === topicId)?.name}</strong></>}</div>
    {notice && <div className="academic-notice" data-tone={notice.tone} role={notice.tone === 'error' ? 'alert' : 'status'}>
      <span>{notice.text}</span>
      <button type="button" className="ui-button ui-button--icon" onClick={() => setNotice(null)} aria-label="Đóng thông báo">×</button>
    </div>}
    <section className="academic-columns" aria-label="Cấu trúc chương trình học">
      <AcademicColumn title="Chương trình" count={visibleSubjects.length} hint={collection === 'shared' ? (isTeacher ? 'Danh mục dùng chung' : 'Quản lý chương trình dùng chung') : 'Các bản thuộc tài khoản của bạn'}>
        {((isTeacher && collection === 'owned') || (!isTeacher && collection === 'shared'))
          ? <AcademicGroup variant="create" expanded={editing?.kind === 'subject'} title={editing?.kind === 'subject' ? 'Chỉnh sửa chương trình' : 'Tạo chương trình mới'}>
            <ItemForm kind="subject" label={isTeacher ? 'Tên chương trình riêng' : 'Tên môn học chung'} form={forms.subject} editing={editing?.kind === 'subject'} busy={busy} onChange={value => setForms(current => ({ ...current, subject: value }))} onSubmit={value => save('subject', value)} onCancel={() => { setEditing(null); setForms(current => ({ ...current, subject: emptyForm })) }} />
          </AcademicGroup>
          : null}
        <AcademicGroup variant="existing" title={collection === 'shared' ? 'Chương trình có sẵn' : 'Chương trình đã lưu'} count={visibleSubjects.length}>
          <div className="academic-list">{visibleSubjects.map(item => <AcademicItem key={item.id} item={item} selected={subjectId === item.id} meta={`${item.topicCount} chủ đề`} onSelect={() => chooseSubject(item.id)} onEdit={(!isTeacher || !item.shared) ? () => beginEdit('subject', item) : null} onDelete={(!isTeacher || !item.shared) ? () => remove('subject', item) : null} onCopy={isTeacher && item.shared ? () => copySharedSubject(item) : null} busy={busy} />)}</div>
          {!visibleSubjects.length && <EmptyState text={collection === 'shared' ? 'Chưa có chương trình chung.' : 'Bạn chưa lưu chương trình riêng nào. Chọn một chương trình chung để lưu bản sao.'} />}
        </AcademicGroup>
        {isTeacher && subjectId && selectedSubject && !selectedSubject.shared && <AcademicGroup variant="assign" title="Giao chương trình cho lớp" count={selectedClassroomIds.length}>
          <p className="academic-assignment-help">Học sinh trong các lớp được chọn mới thấy chương trình này ở trang học lại.</p>
          {classroomAssignmentsLoading ? <p className="academic-inline-hint" role="status">Đang tải danh sách lớp…</p>
            : assignmentError ? <div role="alert"><p>{assignmentError}</p><button className="ui-button" type="button" onClick={() => {
              setAssignmentError(''); setClassroomAssignmentsLoading(true); setAssignmentRevision(current => current + 1)
            }}>Tải lại danh sách lớp</button></div>
            : subjectClassrooms.length ? <div className="academic-classroom-assignment-list">{subjectClassrooms.map(classroom => <label className="academic-classroom-assignment" key={classroom.classroomId}>
              <input type="checkbox" checked={selectedClassroomIds.includes(classroom.classroomId)} disabled={classroomAssignmentsSaving}
                onChange={() => setSelectedClassroomIds(current => current.includes(classroom.classroomId)
                  ? current.filter(id => id !== classroom.classroomId) : [...current, classroom.classroomId])} />
              <span><strong>{classroom.classroomName}</strong><small>{classroom.schoolYear}</small></span>
              {classroom.assigned && <span className="ui-badge" data-tone="success">Đã giao</span>}
            </label>)}</div> : <EmptyState text="Bạn chưa có lớp để giao chương trình." />}
          {!!subjectClassrooms.length && <button type="button" className="ui-button ui-button--primary" disabled={busy || classroomAssignmentsLoading || classroomAssignmentsSaving}
            onClick={saveClassroomAssignments}>{classroomAssignmentsSaving ? 'Đang lưu…' : 'Lưu phân công lớp'}</button>}
        </AcademicGroup>}
      </AcademicColumn>
      <AcademicColumn title="Chủ đề" count={topics.length} hint={subjectId ? 'Cấp 2 · nhóm kiến thức' : 'Chọn môn học trước'}>
        {subjectId && (!isTeacher || !selectedSubject?.shared) ? <AcademicGroup variant="create" expanded={editing?.kind === 'topic'} title={editing?.kind === 'topic' ? 'Chỉnh sửa chủ đề' : 'Tạo chủ đề mới'}><ItemForm kind="topic" label="Tên chủ đề" form={forms.topic} editing={editing?.kind === 'topic'} busy={busy} onChange={value => setForms(current => ({ ...current, topic: value }))} onSubmit={value => save('topic', value)} onCancel={() => { setEditing(null); setForms(current => ({ ...current, topic: emptyForm })) }} /></AcademicGroup> : <p className="academic-inline-hint">{subjectId ? 'Lưu môn học chung về chương trình của bạn để chỉnh sửa chủ đề.' : 'Hãy chọn một môn học để quản lý chủ đề.'}</p>}
        <AcademicGroup variant="existing" title="Chủ đề đã có" count={topics.length}>
          <div className="academic-list">{topics.map(item => <AcademicItem key={item.id} item={item} selected={topicId === item.id} meta={`${item.lessonCount} bài học`} onSelect={() => chooseTopic(item.id)} onEdit={(!isTeacher || !selectedSubject?.shared) ? () => beginEdit('topic', item) : null} onDelete={(!isTeacher || !selectedSubject?.shared) ? () => remove('topic', item) : null} busy={busy} />)}</div>
          {subjectId && !topics.length && <EmptyState text="Môn học này chưa có chủ đề." />}
          {!subjectId && <EmptyState text="Chọn chương trình để xem các chủ đề." />}
        </AcademicGroup>
      </AcademicColumn>
      <AcademicColumn title="Bài học" count={lessons.length} hint={topicId ? 'Cấp 3 · đơn vị kiến thức' : 'Chọn chủ đề trước'}>
        {topicId && (!isTeacher || !selectedSubject?.shared) ? <AcademicGroup variant="create" expanded={editing?.kind === 'lesson'} title={editing?.kind === 'lesson' ? 'Chỉnh sửa bài học' : 'Tạo bài học mới'}><ItemForm kind="lesson" label="Tên bài học / đơn vị kiến thức" form={forms.lesson} editing={editing?.kind === 'lesson'} busy={busy} onChange={value => setForms(current => ({ ...current, lesson: value }))} onSubmit={value => save('lesson', value)} onCancel={() => { setEditing(null); setForms(current => ({ ...current, lesson: emptyLessonForm })) }} /></AcademicGroup> : <p className="academic-inline-hint">{topicId ? 'Lưu môn học chung về chương trình của bạn để chỉnh sửa bài học.' : 'Hãy chọn một chủ đề để quản lý bài học.'}</p>}
        <AcademicGroup variant="existing" title="Bài học đã có" count={lessons.length}>
          <div className="academic-list">{lessons.map(item => <AcademicItem key={item.id} item={item} meta={item.description || 'Đơn vị kiến thức'} onEdit={(!isTeacher || !selectedSubject?.shared) ? () => beginEdit('lesson', item) : null} onDelete={(!isTeacher || !selectedSubject?.shared) ? () => remove('lesson', item) : null} onView={`/academic/lessons/${item.id}`} />)}</div>
          {topicId && !lessons.length && <EmptyState text="Chủ đề này chưa có bài học." />}
          {!topicId && <EmptyState text="Chọn chủ đề để xem các bài học." />}
        </AcademicGroup>
      </AcademicColumn>
    </section>
  </>
  const sharedCount = subjects.filter(item => item.shared).length
  const tabs = collectionTabs.map(({ id, label }) => ({
    id,
    label: <>{label}<span className="ui-badge">{id === 'shared' ? sharedCount : subjects.length - sharedCount}</span></>,
  }))

  return <WorkspacePage className="academic-shell" user={user} onLogout={() => setUser(null)}
    footer={<footer className="academic-footer">Bài học được dùng để liên kết câu hỏi và theo dõi tiến độ học tập.</footer>}>
    <section className="academic-heading"><div><p className="academic-kicker">QUẢN LÝ NỘI DUNG HỌC TẬP</p><h1>Chương trình học</h1><p>{isTeacher ? 'Chương trình chung để tham khảo; bản của tôi để chỉnh sửa và sử dụng.' : 'Tổ chức môn học, chủ đề và bài học theo cấu trúc rõ ràng.'}</p></div><span className="academic-heading-mark" aria-hidden="true">✎</span></section>
    {isTeacher ? <>
      <div className="academic-collection-tabs">
        <Tabs idPrefix="academic-collection" label="Loại chương trình"
          items={tabs} value={collection} onChange={chooseCollection} />
      </div>
      {collectionTabs.map(({ id }) => (
        <div key={id} role="tabpanel" id={'academic-collection-panel-' + id}
          aria-labelledby={'academic-collection-tab-' + id} hidden={collection !== id} tabIndex={0}>
          {collection === id && collectionContent}
        </div>
      ))}
    </> : collectionContent}
    {deleteTarget && <Modal labelledBy="academic-delete-title" initialFocus="#academic-delete-cancel" pending={busy} onClose={() => setDeleteTarget(null)}>
      <div className="academic-dialog-body">
        <h2 id="academic-delete-title">Xóa {deleteTarget.item.name}?</h2>
        <p>Nội dung và các mục con sẽ bị xóa nếu chưa được dùng trong đề, lộ trình hoặc tiến độ học tập. Hệ thống giữ nội dung đang được tham chiếu.</p>
        {notice?.tone === 'error' && <p className="academic-dialog-error" role="alert">{notice.text}</p>}
        <div className="academic-form-actions">
          <button className="ui-button" id="academic-delete-cancel" type="button" disabled={busy} onClick={() => setDeleteTarget(null)}>Hủy</button>
          <button className="ui-button ui-button--danger" type="button" disabled={busy} onClick={confirmRemove}>{busy ? 'Đang xóa…' : 'Xóa nội dung'}</button>
        </div>
      </div>
    </Modal>}
  </WorkspacePage>
}

function AcademicColumn({ title, count, hint, children }) {
  return <section className="academic-column"><header><div><h2>{title}</h2><p>{hint}</p></div><span className="academic-count">{count}</span></header>{children}</section>
}

function AcademicGroup({ variant, title, count, children, expanded }) {
  if (variant === 'create') return <details className="academic-group academic-group-create" open={expanded || undefined}>
    <summary>{title}</summary>
    {children}
  </details>
  return <section className={`academic-group academic-group-${variant}`}>
    <header><h3>{title}</h3>{count != null && <small>{count} mục</small>}</header>
    {children}
  </section>
}

function ItemForm({ kind, label, form, editing, busy, onChange, onSubmit, onCancel }) {
  const [fileError, setFileError] = useState('')
  const update = (key, value) => onChange({ ...form, [key]: value })
  const updateImage = (index, key, value) => update('images', form.images.map((image, itemIndex) => itemIndex === index ? { ...image, [key]: value } : image))
  const moveImage = (index, direction) => {
    const next = [...form.images]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    update('images', next)
  }
  const addImages = event => {
    const selected = [...event.target.files]
    event.target.value = ''
    const error = validateLessonImages(selected, form.images.length)
    setFileError(error)
    if (error) return
    update('images', [...form.images, ...selected.map((file, index) => ({
      key: `new-${Date.now()}-${index}`, file, altText: '', caption: '',
      placement: 'AFTER_CONTENT', alignment: 'CENTER', displaySize: 'MEDIUM',
    }))])
  }
  return <form className="academic-form" onSubmit={event => { event.preventDefault(); onSubmit(form) }}>
    <label>{label}<input required maxLength={kind === 'subject' ? 120 : 160} value={form.name} onChange={event => update('name', event.target.value)} placeholder={kind === 'subject' ? 'Ví dụ: Toán 2' : kind === 'topic' ? 'Ví dụ: Phép cộng và phép trừ' : 'Ví dụ: Cộng có nhớ trong phạm vi 20'} /></label>
    {kind === 'lesson' && <>
      <label>Mô tả / nguồn <textarea maxLength={5000} rows="2" value={form.description} onChange={event => update('description', event.target.value)} placeholder="Ví dụ: Mục tiêu hoặc trang sách tham khảo" /></label>
      <LessonSectionsEditor sections={form.sections} onChange={sections => update('sections', sections)} />
      <small className="academic-form-hint">Học sinh sẽ xem từng mục nhỏ trong lộ trình và trang học lại chương trình.</small>
      <label className="academic-image-upload">Hình minh họa ({form.images.length}/{MAX_LESSON_IMAGES})<input type="file" accept="image/jpeg,image/png" multiple disabled={form.images.length >= MAX_LESSON_IMAGES} onChange={addImages} /><small>JPEG hoặc PNG, tối đa 2 MB mỗi ảnh; có thể thêm tối đa 8 ảnh.</small></label>
      {fileError && <p className="academic-form-error" role="alert">{fileError}</p>}
      {form.images.length > 0 && <div className="academic-image-editor" aria-label="Chỉnh sửa hình minh họa">
        {form.images.map((image, index) => <section className="academic-image-row" key={image.key || `${image.url}-${index}`}>
          <LessonImagePreview image={image} />
          <div className="academic-image-fields">
            <label>Mô tả ảnh<input maxLength={200} value={image.altText || ''} onChange={event => updateImage(index, 'altText', event.target.value)} placeholder="Ví dụ: Các khối lập phương" /></label>
            <label>Chú thích<input maxLength={300} value={image.caption || ''} onChange={event => updateImage(index, 'caption', event.target.value)} placeholder="Chú thích hiển thị bên dưới ảnh" /></label>
            <div className="academic-image-options">
              <label>Vị trí trong bài<select value={image.placement} onChange={event => updateImage(index, 'placement', event.target.value)}><option value="BEFORE_CONTENT">Trước phần ôn tập</option><option value="AFTER_CONTENT">Sau phần ôn tập</option></select></label>
              <label>Căn ảnh<select value={image.alignment} onChange={event => updateImage(index, 'alignment', event.target.value)}><option value="LEFT">Bên trái</option><option value="CENTER">Ở giữa</option><option value="RIGHT">Bên phải</option></select></label>
              <label>Kích thước<select value={image.displaySize} onChange={event => updateImage(index, 'displaySize', event.target.value)}><option value="SMALL">Nhỏ</option><option value="MEDIUM">Vừa</option><option value="LARGE">Lớn</option></select></label>
            </div>
          </div>
          <div className="academic-image-row-actions">
            <button type="button" disabled={index === 0} onClick={() => moveImage(index, -1)} aria-label="Đưa ảnh lên trước">↑</button>
            <button type="button" disabled={index === form.images.length - 1} onClick={() => moveImage(index, 1)} aria-label="Đưa ảnh xuống sau">↓</button>
            <button className="academic-image-remove" type="button" onClick={() => update('images', form.images.filter((_, itemIndex) => itemIndex !== index))} aria-label="Xóa ảnh khỏi bài học">×</button>
          </div>
        </section>)}
      </div>}
    </>}
    <div className="academic-form-actions"><button className="academic-add" disabled={busy || !form.name.trim()} type="submit">{editing ? 'Lưu thay đổi' : '+ Thêm mới'}</button>{editing && <button className="academic-cancel" type="button" onClick={onCancel}>Hủy</button>}</div>
  </form>
}

function AcademicItem({ item, selected = false, meta, onSelect, onEdit, onDelete, onCopy, onView, busy }) {
  const copy = <><span className="academic-item-name">{item.name}</span><span className="academic-item-meta">{meta}</span></>
  return <article className={`academic-item${selected ? ' is-selected' : ''}`}>
    {onSelect
      ? <button type="button" className="academic-item-main" aria-pressed={selected} onClick={onSelect} disabled={busy}>{copy}</button>
      : <div className="academic-item-main">{copy}</div>}
    {(onView || onCopy || onEdit || onDelete) && <div className="academic-item-actions">
      {onView && <Link className="ui-button" to={onView} aria-label={`Xem bài học ${item.name}`}>Xem bài</Link>}
      {onCopy && <button type="button" className="ui-button" disabled={busy} onClick={onCopy} aria-label={`Lưu bản riêng ${item.name}`}>Lưu bản riêng</button>}
      {onEdit && <button type="button" className="ui-button" disabled={busy} onClick={onEdit} aria-label={`Sửa ${item.name}`}>Sửa</button>}
      {onDelete && <button type="button" className="ui-button academic-delete-action" disabled={busy} onClick={onDelete} aria-label={`Xóa ${item.name}`}>Xóa</button>}
    </div>}
  </article>
}

function EmptyState({ text }) { return <p className="academic-empty">{text}</p> }
