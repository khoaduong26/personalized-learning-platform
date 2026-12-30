import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  copySubject, createLesson, createSubject, createTopic, deleteLesson, deleteSubject, deleteTopic,
  assignSubjectToClassrooms, getAcademicSession, getLessons, getSubjectClassrooms, getSubjects, getTopics, updateLesson, updateSubject, updateTopic,
  uploadLessonImage,
} from '../services/academicApi'
import '../styles/academic.css'
import '../styles/academic-lesson.css'
import Tabs from '../../../shared/components/ui/Tabs'
import Modal from '../../../shared/components/ui/Modal'
import LessonSectionsEditor from '../components/LessonSectionsEditor'
import LessonActivitiesEditor from '../components/LessonActivitiesEditor'
import LessonImagePreview from '../components/LessonImagePreview'
import AcademicCatalog from '../components/AcademicCatalog'
import { parseLearningSections, serializeLearningSections } from '../utils/lessonContent'
import { MAX_LESSON_IMAGES, validateLessonImages } from '../utils/lessonImages'

const emptyForm = { name: '', description: '', images: [], sections: [], activities: [] }
const emptyLessonForm = { ...emptyForm, sections: [{ title: '', content: '' }] }

const collectionTabs = [
  { id: 'shared', label: 'Chương trình chung' },
  { id: 'owned', label: 'Chương trình của tôi' },
]

export default function AcademicPage({ WorkspacePage, SystemPage }) {
  const [params, setParams] = useSearchParams()
  const initialProgram = /^[1-9]\d*$/.test(params.get('program') || '') ? Number(params.get('program')) : null
  const [user, setUser] = useState(null)
  const [access, setAccess] = useState('loading')
  const [subjects, setSubjects] = useState([])
  const [topics, setTopics] = useState([])
  const [lessons, setLessons] = useState([])
  const [subjectId, setSubjectId] = useState(initialProgram)
  const [collection, setCollection] = useState(params.get('collection') === 'owned' ? 'owned' : 'shared')
  function rememberProgram(id, nextCollection = collection) {
    const next = new URLSearchParams()
    if (id != null) next.set('program', String(id))
    if (nextCollection === 'owned') next.set('collection', 'owned')
    setParams(next, { replace: true })
  }
  const [topicId, setTopicId] = useState(null)
  const [forms, setForms] = useState({ subject: emptyForm, topic: emptyForm, lesson: emptyLessonForm })
  const [editing, setEditing] = useState(null)
  const [formTarget, setFormTarget] = useState(null)
  const [loadedCatalogKey, setLoadedCatalogKey] = useState(null)
  const [catalogRevision, setCatalogRevision] = useState(0)
  const catalogKey = subjectId == null ? null : `${subjectId}:${catalogRevision}`
  const catalogLoading = catalogKey !== null && loadedCatalogKey !== catalogKey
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
    setSubjectId(current => items.some(item => item.id === current) ? current : null)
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
    getTopics(subjectId).then(async items => {
      if (!active) return
      const lessonGroups = await Promise.all(items.map(topic => getLessons(topic.id)))
      if (!active) return
      setTopics(items)
      setLessons(lessonGroups.flat())
    }).catch(error => { if (active) setNotice({ text: error.message, tone: 'error' }) })
      .finally(() => { if (active) setLoadedCatalogKey(catalogKey) })
    return () => { active = false }
  }, [subjectId, access, catalogKey])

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
      setCatalogRevision(current => current + 1); setNotice({ text: success, tone: 'success' }); setEditing(null); setFormTarget(null)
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
        if (saved && !editing) { setSubjectId(saved.id); rememberProgram(saved.id) }
    }, 'Đã lưu chương trình học.')
    }
    if (kind === 'topic') return mutate(async () => {
      if (editing?.kind === kind) await updateTopic(editing.id, values.name, subjectId)
      else await createTopic(values.name, subjectId)
      setForms(current => ({ ...current, topic: emptyForm }))
    }, 'Đã lưu chủ đề.')
    return mutate(async () => {
      const saved = editing?.kind === kind
        ? await updateLesson(editing.id, values.name, values.description, serializeLearningSections(values.sections), values.images.filter(image => !image.file), topicId, values.activities)
        : await createLesson(values.name, values.description, serializeLearningSections(values.sections), [], topicId, values.activities)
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
        await updateLesson(saved.id, values.name, values.description, serializeLearningSections(values.sections), finalImages, topicId, values.activities)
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
      activities: item.activities || [],
      images: (item.images || []).map((image, index) => ({ ...image, key: `saved-${item.id}-${index}` })),
    } }))
  }

  const remove = (kind, item) => { setNotice(null); setDeleteTarget({ kind, item }) }

  const confirmRemove = async () => {
    const { kind, item } = deleteTarget
    const action = kind === 'subject' ? deleteSubject : kind === 'topic' ? deleteTopic : deleteLesson
    const removed = await mutate(() => action(item.id).then(() => {
      if (kind === 'subject' && item.id === subjectId) {
          setSubjectId(null); rememberProgram(null); setTopics([]); setTopicId(null); setLessons([])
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
        rememberProgram(copy.id, 'owned')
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
    setSubjectId(null)
    rememberProgram(null, next)
    setTopics([]); setTopicId(null); setLessons([])
    setEditing(null); setFormTarget(null)
  }

  function chooseSubject(id) {
    if (busy || classroomAssignmentsSaving || id === subjectId) return
    setSubjectId(id)
    rememberProgram(id)
    setTopics([]); setTopicId(null); setLessons([]); setEditing(null); setFormTarget(null)
    setForms({ subject: emptyForm, topic: emptyForm, lesson: emptyLessonForm })
  }

  function openForm(kind, item = null, targetTopicId = null) {
    if (busy) return
    if (item) beginEdit(kind, item)
    else {
      setEditing(null)
      setForms(current => ({ ...current, [kind]: kind === 'lesson' ? emptyLessonForm : emptyForm }))
    }
    setTopicId(targetTopicId)
    setFormTarget({ kind, topicId: targetTopicId })
  }

  function closeForm() {
    setEditing(null)
    setFormTarget(null)
  }

  if (access === 'loading') return <SystemPage variant="loading" title="Đang mở chương trình học…" />
  if (access === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để quản lý chương trình học" description="Dùng tài khoản giáo viên hoặc quản trị viên để tiếp tục." returnTo="/academic" />
  if (access === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho giáo viên và quản trị viên" description="Tài khoản hiện tại không có quyền quản lý chương trình học." />
  if (access === 'error') return <SystemPage variant="error" title="Chưa mở được chương trình học" description="Hãy thử tải lại trang." retry={() => window.location.reload()} />

  const canEditSubject = Boolean(selectedSubject && (!isTeacher || !selectedSubject.shared))
  const renderForm = (kind, targetTopicId = null) => formTarget?.kind === kind && formTarget.topicId === targetTopicId
    ? <ItemForm key={`${kind}-${targetTopicId}`} kind={kind}
        label={{ subject: 'Tên chương trình', topic: 'Tên chủ đề', lesson: 'Tên bài học' }[kind]}
        form={forms[kind]} editing={editing?.kind === kind} busy={busy}
        onChange={value => setForms(current => ({ ...current, [kind]: value }))}
        onSubmit={value => save(kind, value)} onCancel={closeForm} />
    : null

  const assignmentPanel = isTeacher && selectedSubject && !selectedSubject.shared && <section className="academic-catalog-assignment">
    <h2>Giao chương trình cho lớp</h2>
    <p>Chọn các lớp được xem chương trình này.</p>
    {classroomAssignmentsLoading ? <p role="status">Đang tải danh sách lớp…</p>
      : assignmentError ? <div role="alert"><p>{assignmentError}</p><button type="button" className="ui-button" onClick={() => {
        setAssignmentError(''); setClassroomAssignmentsLoading(true); setAssignmentRevision(current => current + 1)
      }}>Tải lại danh sách lớp</button></div>
      : subjectClassrooms.length ? <div className="academic-classroom-assignment-list">{subjectClassrooms.map(classroom =>
        <label className="academic-classroom-assignment" key={classroom.classroomId}>
          <input type="checkbox" checked={selectedClassroomIds.includes(classroom.classroomId)} disabled={classroomAssignmentsSaving}
            onChange={() => setSelectedClassroomIds(current => current.includes(classroom.classroomId)
              ? current.filter(id => id !== classroom.classroomId) : [...current, classroom.classroomId])} />
          <span><strong>{classroom.classroomName}</strong><small>{classroom.schoolYear}</small></span>
        </label>)}</div> : <EmptyState text="Bạn chưa có lớp để giao chương trình." />}
    {!!subjectClassrooms.length && <button type="button" className="ui-button ui-button--primary"
      disabled={busy || classroomAssignmentsLoading || classroomAssignmentsSaving} onClick={saveClassroomAssignments}>
      {classroomAssignmentsSaving ? 'Đang lưu…' : 'Lưu phân công lớp'}</button>}
  </section>

  const collectionContent = <>
    {notice && <div className="academic-notice" data-tone={notice.tone} role={notice.tone === 'error' ? 'alert' : 'status'}>
      <span>{notice.text}</span>
      <button type="button" className="ui-button ui-button--icon" onClick={() => setNotice(null)} aria-label="Đóng thông báo">×</button>
    </div>}
    <AcademicCatalog subjects={visibleSubjects} selectedSubject={selectedSubject} topics={topics} lessons={lessons}
      isTeacher={isTeacher} canCreateSubject={!isTeacher || collection === 'owned'} canEditSubject={canEditSubject} busy={busy} loading={catalogLoading}
      onSelect={chooseSubject} onBack={() => chooseSubject(null)}
      onCreate={openForm} onEdit={openForm} onDelete={remove} onCopy={copySharedSubject}
      renderForm={renderForm} formTarget={formTarget} assignmentPanel={assignmentPanel} />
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
      <LessonActivitiesEditor activities={form.activities} onChange={activities => update('activities', activities)} />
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
    <div className="academic-form-actions"><button className="academic-add" disabled={busy || !form.name.trim()} type="submit">{editing ? 'Lưu thay đổi' : '+ Thêm mới'}</button><button className="academic-cancel" type="button" onClick={onCancel}>Hủy</button></div>
  </form>
}

function EmptyState({ text }) { return <p className="academic-empty">{text}</p> }
