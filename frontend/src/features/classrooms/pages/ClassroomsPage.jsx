import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  createClassroom, deleteClassroom, enrollStudent, findStudentCandidate, getClassroomSession, getClassroomStudents,
  getClassroomTeachers, getClassrooms, removeStudent, updateClassroom, updateStudent,
} from '../services/classroomApi'
import '../styles/classrooms.css'
import MasteryPanel from '../../mastery/components/MasteryPanel'
import HomeHeader from '../../home/components/HomeHeader'
import PageBack from '../../../shared/components/navigation/PageBack'
import LearningPathPanel from '../../learningpath/components/LearningPathPanel'
import { getSubjects } from '../../academic/services/academicApi'
import Tabs from '../../../shared/components/ui/Tabs'
import Icon from '../../../shared/components/ui/Icon'
import Field from '../../../shared/components/ui/Field'
import Modal from '../../../shared/components/ui/Modal'
import SystemState from '../../../shared/components/ui/SystemState'

const emptyClassForm = () => ({ name: '', schoolYear: currentSchoolYear(), teacherId: '', subjectIds: [] })
const classroomTabs = [
  { id: 'roster', label: 'Danh sách học sinh' },
  { id: 'progress', label: 'Theo dõi tiến độ' },
  { id: 'plan', label: 'Lộ trình ôn tập' },
]

function currentSchoolYear() {
  const today = new Date()
  const start = today.getMonth() >= 7 ? today.getFullYear() : today.getFullYear() - 1
  return `${start}-${start + 1}`
}

export default function ClassroomsPage({ SystemPage }) {
  const [params] = useSearchParams()
  const [requestedClassroomId] = useState(() => /^[1-9]\d*$/.test(params.get('classroomId') || '') ? Number(params.get('classroomId')) : null)
  const [requestedStudentId] = useState(() => params.get('studentId') || '')
  const [user, setUser] = useState(null)
  const [access, setAccess] = useState('loading')
  const [classes, setClasses] = useState([])
  const [classSearch, setClassSearch] = useState('')
  const [privatePrograms, setPrivatePrograms] = useState(null)
  const [teachers, setTeachers] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [classroomTab, setClassroomTab] = useState(() => params.get('tab') === 'plan' ? 'plan' : 'roster')
  const [students, setStudents] = useState([])
  const [rosterRevision, setRosterRevision] = useState(0)
  const [roster, setRoster] = useState({ key: '', state: 'idle', error: '' })
  const [classForm, setClassForm] = useState(emptyClassForm)
  const [classEditor, setClassEditor] = useState(null)
  const [classError, setClassError] = useState('')
  const [classToDelete, setClassToDelete] = useState(null)
  const [studentToRemove, setStudentToRemove] = useState(null)
  const [searchDraft, setSearchDraft] = useState('')
  const [studentSearch, setStudentSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const editingClass = classEditor === 'edit'
  const rosterSearch = classroomTab === 'roster' ? studentSearch : ''
  const rosterKey = `${selectedId ?? ''}:${rosterRevision}:${rosterSearch}`

  const loadClasses = useCallback(async preferredId => {
    const items = await getClassrooms()
    setClasses(items)
    setSelectedId(current => items.some(item => item.id === (preferredId ?? current ?? requestedClassroomId))
      ? (preferredId ?? current ?? requestedClassroomId) : null)
  }, [requestedClassroomId])

  useEffect(() => {
    document.title = 'Lớp học và học sinh · TLCN'
    let active = true
    getClassroomSession().then(async session => {
      if (!active) return
      setUser(session)
      if (!['ADMIN', 'TEACHER'].includes(session?.role)) { setAccess('forbidden'); return }
      await loadClasses()
      if (!active) return
      setAccess('allowed')
      try {
        if (session.role === 'ADMIN') setTeachers(await getClassroomTeachers())
        if (session.role === 'TEACHER') setPrivatePrograms((await getSubjects()).filter(subject => !subject.shared))
      } catch (error) { if (active) setNotice(error.message) }
    }).catch(error => { if (active) setAccess(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : 'error') })
    return () => { active = false }
  }, [loadClasses])

  const refreshStudents = useCallback(async () => {
    if (!selectedId) return []
    return getClassroomStudents(selectedId, rosterSearch)
  }, [selectedId, rosterSearch])

  useEffect(() => {
    if (access !== 'allowed' || !selectedId) return
    let active = true
    refreshStudents().then(items => {
      if (active) {
        setStudents(items)
        setRoster({ key: rosterKey, state: 'ready', error: '' })
      }
    }).catch(error => {
      if (active) {
        setStudents([])
        setRoster({ key: rosterKey, state: 'error', error: error.message })
      }
    })
    return () => { active = false }
  }, [access, refreshStudents, rosterKey, selectedId])

  const retryStudents = () => setRosterRevision(current => current + 1)

  const mutate = async (action, message, preferredClassId) => {
    setBusy(true); setNotice('')
    try {
      await action()
      setNotice(message)
      try { await loadClasses(preferredClassId) }
      catch { setNotice(`${message} Hãy tải lại trang để cập nhật danh sách lớp.`) }
      return true
    }
    catch (error) { setNotice(error.message); return false }
    finally { setBusy(false) }
  }

  const saveClass = async event => {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setClassError('')
    const body = { name: classForm.name.trim(), schoolYear: classForm.schoolYear,
      ...(user?.role === 'ADMIN' && !editingClass ? { teacherId: Number(classForm.teacherId) } : {}),
      ...(user?.role === 'TEACHER' && privatePrograms ? { subjectIds: classForm.subjectIds } : {}) }
    try {
      const result = editingClass && selectedId ? await updateClassroom(selectedId, body) : await createClassroom(body)
      if (!editingClass) {
        setClassroomTab('roster')
        clearStudentSearch()
      }
      setNotice(editingClass ? 'Đã cập nhật thông tin lớp.' : 'Đã tạo lớp học.')
      try { await loadClasses(result?.id ?? selectedId) }
      catch { setNotice('Đã lưu lớp học. Hãy tải lại trang để cập nhật danh sách.') }
      setClassEditor(null)
    } catch (error) { setClassError(error.message) }
    finally { setBusy(false) }
  }

  const openClassEditor = item => {
    setClassError('')
    setClassForm(item ? { name: item.name, schoolYear: item.schoolYear, teacherId: item.teacherId || '', subjectIds: item.subjectIds || [] } : emptyClassForm())
    setClassEditor(item ? 'edit' : 'create')
  }

  function clearStudentSearch() {
    setSearchDraft('')
    setStudentSearch('')
  }

  function selectClass(id) {
    if (id === selectedId) return
    setSelectedId(id)
    setClassroomTab('roster')
    clearStudentSearch()
  }

  const dropClass = async item => {
    const removed = await mutate(async () => {
      await deleteClassroom(item.id)
      clearStudentSearch()
      setClassroomTab('roster')
    }, `Đã xóa lớp “${item.name}”. Đề gốc và lịch sử học tập được giữ trong hệ thống.`)
    if (removed) setClassToDelete(null)
  }

  const addStudent = student => mutate(async () => {
    await enrollStudent(selectedId, student.id)
    clearStudentSearch()
    retryStudents()
  }, `Đã thêm ${student.fullName} vào lớp.`, selectedId)

  const dropStudent = async student => {
    const removed = await mutate(async () => {
      await removeStudent(selectedId, student.id)
      retryStudents()
    }, `Đã gỡ ${student.fullName} khỏi lớp.`, selectedId)
    if (removed) setStudentToRemove(null)
  }

  const saveStudent = async (studentId, body) => {
    setBusy(true)
    try {
      await updateStudent(studentId, body)
      retryStudents()
      setNotice('Đã cập nhật hồ sơ học sinh.')
    } catch (error) { setNotice(error.message); throw error }
    finally { setBusy(false) }
  }

  if (access === 'loading') return <SystemPage variant="loading" title="Đang mở lớp học…" />
  if (access === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để quản lý lớp học" description="Dùng tài khoản giáo viên hoặc quản trị viên để tiếp tục." returnTo="/classrooms" />
  if (access === 'forbidden') {
    const description = user?.fullName
      ? `Xin chào ${user.fullName}, tài khoản hiện tại không thể quản lý lớp học.`
      : 'Tài khoản hiện tại không thể quản lý lớp học.'
    return <SystemPage variant="forbidden" title="Trang dành cho giáo viên và quản trị viên" description={description} />
  }
  if (access === 'error') return <SystemPage variant="error" title="Chưa mở được lớp học" description="Hãy thử tải lại trang." retry={() => window.location.reload()} />

  const selected = classes.find(item => item.id === selectedId)
  const classKeyword = classSearch.trim().toLocaleLowerCase('vi')
  const visibleClasses = classKeyword ? classes.filter(item =>
    [item.name, item.schoolYear, item.teacherName].some(value => value?.toLocaleLowerCase('vi').includes(classKeyword))
  ) : classes
  const rosterState = roster.key === rosterKey ? roster.state : 'loading'
  const rosterFeedback = rosterState === 'error'
    ? <SystemState variant="error" title="Chưa tải được danh sách học sinh" description={roster.error}
        actions={<button type="button" className="ui-button" onClick={retryStudents}>Thử tải lại</button>} />
    : <SystemState variant="loading" title="Đang tải danh sách học sinh…" />

  return (
    <div className="classrooms-shell">
      <HomeHeader user={user} onLogout={() => setUser(null)} />
      <main id="noi-dung" tabIndex={-1} className="classrooms-content">
        <PageBack to={user?.role === 'TEACHER' ? '/teacher-dashboard' : '/admin'} label="Về trang tổng quan" className="page-back--quiet page-back--content" />
        <header className="classrooms-heading">
          <div>
            <h1>Lớp học và học sinh</h1>
            <p>Chọn lớp để xem danh sách học sinh và theo dõi tiến độ.</p>
          </div>
          <button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={() => openClassEditor()}>
            <span aria-hidden="true">＋</span> Tạo lớp
          </button>
        </header>
        {notice && <div className="classrooms-notice">
          <span role="status">{notice}</span>
          <button type="button" className="ui-button ui-button--icon" onClick={() => setNotice('')} aria-label="Đóng thông báo">×</button>
        </div>}

        <div className="classrooms-catalog">
          {!selected && <section className="ui-card classrooms-list-panel" aria-labelledby="classrooms-list-title">
            <div className="classrooms-list-heading">
              <h2 id="classrooms-list-title">{user?.role === 'ADMIN' ? 'Danh sách lớp' : 'Lớp của tôi'}</h2>
              <span className="ui-badge">{classes.length} lớp</span>
            </div>
            {classes.length > 0 && <div className="classrooms-class-search"><Field label="Tìm lớp" name="class-search" type="search"
              value={classSearch} onChange={event => setClassSearch(event.target.value)} placeholder="Tên lớp, năm học hoặc giáo viên" /></div>}
            {visibleClasses.length > 0 ? <ul className="classrooms-catalog-grid">
              {visibleClasses.map(item => (
                <li key={item.id}>
                  <button type="button" className="classrooms-class-card" aria-pressed={selectedId === item.id}
                    aria-controls="classrooms-detail" disabled={busy} onClick={() => selectClass(item.id)}>
                    <span className="classrooms-class-icon"><Icon name="classroom" /></span>
                    <span className="classrooms-class-copy">
                      <strong>{item.name}</strong>
                      <small>{[item.schoolYear, `${item.studentCount ?? 0} học sinh`].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="classrooms-open-label">Mở lớp →</span>
                  </button>
                </li>
              ))}
            </ul> : <p className="classrooms-muted" role="status">{classes.length ? 'Không tìm thấy lớp phù hợp.' : 'Chưa có lớp học.'}</p>}
          </section>}

          {selected && <button type="button" className="classrooms-catalog-back" onClick={() => { setSelectedId(null); clearStudentSearch() }}>← Tất cả lớp học</button>}
          {selected && <section id="classrooms-detail" className="ui-card classrooms-roster-panel" aria-label="Chi tiết lớp học">
            {selected ? <>
              <header className="classrooms-detail-heading">
                <div>
                  <h2>{selected.name}</h2>
                  <dl className="classrooms-detail-meta">
                    <div><dt>Năm học</dt><dd>{selected.schoolYear}</dd></div>
                    <div><dt>Giáo viên phụ trách</dt><dd>{selected.teacherName || 'Chưa có thông tin'}</dd></div>
                    <div><dt>Sĩ số</dt><dd>{selected.studentCount ?? 0} học sinh</dd></div>
                  </dl>
                </div>
                <div className="classrooms-class-actions">
                  <button type="button" className="ui-button" disabled={busy} onClick={() => openClassEditor(selected)}>Sửa lớp</button>
                  <button type="button" className="ui-button classrooms-danger" disabled={busy} onClick={() => { setNotice(''); setClassToDelete(selected) }}>Xóa lớp</button>
                </div>
              </header>
              <Tabs idPrefix="class" label={`Thông tin lớp ${selected.name}`} items={classroomTabs}
                value={classroomTab} onChange={setClassroomTab} />
              <div id="class-panel-roster" role="tabpanel" aria-labelledby="class-tab-roster" hidden={classroomTab !== 'roster'}>
                <>
                  <div className="classrooms-roster-toolbar">
                    <div className="classrooms-roster-summary">
                      <Icon name="students" />
                      <strong>{selected.studentCount ?? 0} học sinh trong lớp</strong>
                    </div>
                    <details key={selected.id} className="classrooms-enrollment">
                      <summary className="ui-button">Thêm học sinh</summary>
                      <EnrollmentForm busy={busy} onAdd={addStudent} />
                    </details>
                    <form className="classrooms-search" onSubmit={event => {
                      event.preventDefault()
                      const keyword = searchDraft.trim()
                      if (keyword === studentSearch) retryStudents()
                      else setStudentSearch(keyword)
                    }}>
                      <Field label="Tìm học sinh trong lớp" id="classrooms-student-search" name="search" type="search"
                        value={searchDraft} onChange={event => setSearchDraft(event.target.value)} placeholder="Tên hoặc email" disabled={busy} />
                      <button className="ui-button" type="submit" disabled={busy}>Tìm</button>
                      {studentSearch && <button className="ui-button" type="button" disabled={busy} onClick={clearStudentSearch}>Xóa tìm kiếm</button>}
                    </form>
                  </div>
                  {rosterState !== 'ready' ? rosterFeedback
                    : students.length > 0 ? <ul className="classrooms-students" aria-label="Học sinh trong lớp">
                      {students.map(student => <StudentRow key={student.id} student={student} canEditProfile={user?.role === 'ADMIN'}
                        busy={busy} onSave={saveStudent} onRemove={() => { setNotice(''); setStudentToRemove(student) }} />)}
                    </ul>
                    : studentSearch
                      ? <SystemState variant="empty" title="Không tìm thấy học sinh"
                          description="Hãy thử tên hoặc email khác, hoặc xóa tìm kiếm để xem cả lớp." />
                      : <SystemState variant="empty" title="Lớp chưa có học sinh"
                          description="Chọn Thêm học sinh và tìm tài khoản bằng email." />}
                </>
              </div>
              <div id="class-panel-progress" role="tabpanel" aria-labelledby="class-tab-progress" hidden={classroomTab !== 'progress'}>
                {rosterState === 'ready' ? <MasteryPanel key={selectedId} students={students} classroomId={selectedId} canOpenLearningPath={user?.role === 'TEACHER'} /> : rosterFeedback}
              </div>
              <div id="class-panel-plan" role="tabpanel" aria-labelledby="class-tab-plan" hidden={classroomTab !== 'plan'}>
                {rosterState === 'ready' ? <LearningPathPanel key={selectedId} students={students} classroomId={selectedId} classroomName={selected.name}
                  initialStudentId={selectedId === requestedClassroomId ? requestedStudentId : ''} inClassroom
                  canOpenStandalone={user?.role === 'TEACHER'} /> : rosterFeedback}
              </div>
            </> : <SystemState variant="empty" title="Chưa có lớp để xem"
              description="Tạo lớp đầu tiên để quản lý danh sách học sinh." />}
          </section>}
        </div>
      </main>
      <footer className="classrooms-footer">
        <p>Hồ sơ học sinh chỉ hiển thị cho giáo viên phụ trách lớp và quản trị viên có quyền.</p>
      </footer>

      {classEditor && <Modal labelledBy="classrooms-editor-title" initialFocus="#classrooms-name" pending={busy}
        onClose={() => setClassEditor(null)}>
        <form className="classrooms-form" onSubmit={saveClass}>
          <h2 id="classrooms-editor-title">{editingClass ? 'Sửa thông tin lớp' : 'Tạo lớp mới'}</h2>
          {classError && <p className="classrooms-form-error" role="alert">{classError}</p>}
          <Field label="Tên lớp" id="classrooms-name" name="name" required maxLength={100} placeholder="Ví dụ: Lớp 2A1"
            value={classForm.name} onChange={event => setClassForm({ ...classForm, name: event.target.value })} disabled={busy} />
          <Field label="Năm học" id="classrooms-year" name="schoolYear" required pattern="\d{4}-\d{4}" hint="Ví dụ: 2026-2027"
            value={classForm.schoolYear} onChange={event => setClassForm({ ...classForm, schoolYear: event.target.value })} disabled={busy} />
          {user?.role === 'ADMIN' && !editingClass && <Field label="Giáo viên phụ trách" id="classrooms-teacher" name="teacherId" required
            value={classForm.teacherId} onChange={event => setClassForm({ ...classForm, teacherId: event.target.value })} disabled={busy}>
            <option value="">Chọn giáo viên</option>
            {teachers.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.fullName} · {teacher.email}</option>)}
          </Field>}
          {user?.role === 'TEACHER' && <fieldset className="classrooms-program-picker" disabled={busy}>
            <legend>Chương trình riêng cho lớp</legend>
            {privatePrograms == null ? <p>Chương trình riêng chưa tải được. Các lựa chọn hiện tại được giữ nguyên khi lưu.</p> : privatePrograms.length > 0 ? <>
              <p>Học sinh sẽ thấy các chương trình được chọn ở trang Học lại chương trình.</p>
              <div>{privatePrograms.map(program => (
                <label key={program.id}>
                  <input type="checkbox" checked={classForm.subjectIds.includes(program.id)} onChange={event => {
                    const checked = event.target.checked
                    setClassForm(current => ({
                      ...current,
                      subjectIds: checked ? [...current.subjectIds, program.id] : current.subjectIds.filter(id => id !== program.id),
                    }))
                  }} />
                  <span>{program.name}</span>
                </label>
              ))}</div>
            </> : <p>Chưa có chương trình riêng. Bạn có thể lưu một bản từ chương trình chung.</p>}
          </fieldset>}
          <div className="classrooms-form-actions">
            <button type="button" className="ui-button" disabled={busy} onClick={() => setClassEditor(null)}>Hủy</button>
            <button type="submit" className="ui-button ui-button--primary" disabled={busy} aria-busy={busy || undefined}>
              {busy ? 'Đang lưu…' : editingClass ? 'Lưu thay đổi' : 'Tạo lớp'}
            </button>
          </div>
        </form>
      </Modal>}
      {classToDelete && <Modal labelledBy="classrooms-delete-title" initialFocus="#classrooms-delete-cancel" pending={busy}
        onClose={() => setClassToDelete(null)}>
        <div className="classrooms-form">
          <h2 id="classrooms-delete-title">Xóa lớp {classToDelete.name}?</h2>
          <p>Học sinh sẽ được gỡ khỏi lớp và đề riêng của lớp sẽ bị xóa khỏi danh sách. Tài khoản học sinh, đề gốc và lịch sử học tập vẫn được lưu.</p>
          {notice && <p className="classrooms-form-error" role="alert">{notice}</p>}
          <div className="classrooms-form-actions">
            <button id="classrooms-delete-cancel" type="button" className="ui-button" disabled={busy} onClick={() => setClassToDelete(null)}>Hủy</button>
            <button type="button" className="ui-button ui-button--danger" disabled={busy} onClick={() => dropClass(classToDelete)}>{busy ? 'Đang xóa…' : 'Xóa lớp'}</button>
          </div>
        </div>
      </Modal>}
      {studentToRemove && <Modal labelledBy="classrooms-remove-title" initialFocus="#classrooms-remove-cancel" pending={busy}
        onClose={() => setStudentToRemove(null)}>
        <div className="classrooms-form">
          <h2 id="classrooms-remove-title">Gỡ {studentToRemove.fullName} khỏi lớp?</h2>
          <p>Thao tác này gỡ học sinh khỏi {selected?.name}. Tài khoản học sinh vẫn được lưu.</p>
          {notice && <p className="classrooms-form-error" role="alert">{notice}</p>}
          <div className="classrooms-form-actions">
            <button id="classrooms-remove-cancel" type="button" className="ui-button" disabled={busy} onClick={() => setStudentToRemove(null)}>Hủy</button>
            <button type="button" className="ui-button ui-button--danger" disabled={busy} onClick={() => dropStudent(studentToRemove)}>{busy ? 'Đang gỡ…' : 'Gỡ khỏi lớp'}</button>
          </div>
        </div>
      </Modal>}
    </div>
  )
}

function EnrollmentForm({ onAdd, busy }) {
  const [email, setEmail] = useState('')
  const [lookup, setLookup] = useState({ state: 'idle' })

  async function search(event) {
    event.preventDefault()
    setLookup({ state: 'loading' })
    try {
      const items = await findStudentCandidate(email.trim())
      setLookup({ state: 'ready', items })
    } catch (error) {
      setLookup({ state: 'error', message: error.message })
    }
  }

  async function enroll(student) {
    if (await onAdd(student)) {
      setEmail('')
      setLookup({ state: 'idle' })
    }
  }

  const searching = lookup.state === 'loading'

  return (
    <div className="classrooms-add-student">
      <form className="classrooms-search" onSubmit={search}>
        <Field label="Email học sinh" id="classrooms-enrollment-email" name="email" type="email" required disabled={busy || searching}
          value={email} onChange={event => { setEmail(event.target.value); setLookup({ state: 'idle' }) }} placeholder="hoc.sinh@email.com" />
        <button type="submit" className="ui-button" disabled={busy || searching} aria-busy={searching || undefined}>
          {searching ? 'Đang tìm…' : 'Tìm tài khoản'}
        </button>
      </form>
      {lookup.state === 'error' && <p className="classrooms-form-error" role="alert">{lookup.message}</p>}
      {lookup.state === 'ready' && (lookup.items.length > 0
        ? <ul className="classrooms-candidates">{lookup.items.map(student => (
          <li key={student.id}>
            <div className="classrooms-student-copy"><strong>{student.fullName}</strong><span>{student.email}</span></div>
            <button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={() => enroll(student)}>Thêm vào lớp</button>
          </li>
        ))}</ul>
        : <p className="classrooms-muted" role="status">Không tìm thấy tài khoản có thể thêm bằng email này.</p>)}
    </div>
  )
}

function StudentRow({ student, canEditProfile, busy, onSave, onRemove }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(null)
  const [error, setError] = useState(null)
  const birthDate = student.dateOfBirth?.split('-').reverse().join('/')
  const sex = student.sex === 'MALE' ? 'Nam' : student.sex === 'FEMALE' ? 'Nữ' : student.sex

  async function submit(event) {
    event.preventDefault()
    setError(null)
    try {
      await onSave(student.id, { ...form, dateOfBirth: form.dateOfBirth || null })
      setEditing(false)
    } catch (failure) { setError(failure) }
  }

  function editProfile() {
    setError(null)
    setForm({ fullName: student.fullName, sex: student.sex || '', dateOfBirth: student.dateOfBirth || '' })
    setEditing(true)
  }

  return (
    <li className="classrooms-student-row">
      <span className="classrooms-avatar" aria-hidden="true">{student.fullName.trim().charAt(0).toUpperCase()}</span>
      {editing ? <form className="classrooms-student-edit" onSubmit={submit}>
        {error && <p className="classrooms-form-error" role="alert">{error.message}</p>}
        <Field label="Họ và tên" id={`student-name-${student.id}`} name="fullName" required maxLength={120}
          value={form.fullName} onChange={event => setForm({ ...form, fullName: event.target.value })} disabled={busy} error={error?.fieldErrors?.fullName} />
        <Field label="Giới tính" id={`student-sex-${student.id}`} name="sex" maxLength={30}
          value={form.sex} onChange={event => setForm({ ...form, sex: event.target.value })} disabled={busy} />
        <Field label="Ngày sinh" id={`student-birth-${student.id}`} name="dateOfBirth" type="date"
          value={form.dateOfBirth} onChange={event => setForm({ ...form, dateOfBirth: event.target.value })} disabled={busy} error={error?.fieldErrors?.dateOfBirth} />
        <div className="classrooms-form-actions">
          <button type="button" className="ui-button" disabled={busy} onClick={() => setEditing(false)}>Hủy</button>
          <button type="submit" className="ui-button ui-button--primary" disabled={busy}>Lưu hồ sơ</button>
        </div>
      </form> : <>
        <div className="classrooms-student-copy">
          <strong>{student.fullName}</strong>
          <span>{student.email}</span>
          {(birthDate || sex) && <small>{[birthDate, sex].filter(Boolean).join(' · ')}</small>}
        </div>
        <div className="classrooms-student-actions">
          {canEditProfile && <button type="button" className="ui-button" disabled={busy} onClick={editProfile}>Sửa hồ sơ</button>}
          <button type="button" className="ui-button classrooms-danger" disabled={busy} onClick={onRemove}>Gỡ khỏi lớp</button>
        </div>
      </>}
    </li>
  )
}
