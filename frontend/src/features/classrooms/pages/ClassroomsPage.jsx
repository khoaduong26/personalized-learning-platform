import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  createClassroom, deleteClassroom, enrollStudent, findStudentCandidate, getClassroomSession, getClassroomStudents,
  getClassroomTeachers, getClassrooms, removeStudent, updateClassroom, updateStudent,
} from '../services/classroomApi'
import '../styles/classrooms.css'
import MasteryPanel from '../../mastery/components/MasteryPanel'
import HomeHeader from '../../home/components/HomeHeader'
import LearningPathPanel from '../../learningpath/components/LearningPathPanel'
import { getSubjects } from '../../academic/services/academicApi'

const emptyClassForm = () => ({ name: '', schoolYear: currentSchoolYear(), teacherId: '', subjectIds: [] })

function currentSchoolYear() {
  const today = new Date()
  const start = today.getMonth() >= 7 ? today.getFullYear() : today.getFullYear() - 1
  return `${start}-${start + 1}`
}

export default function ClassroomsPage() {
  const [user, setUser] = useState(null)
  const [access, setAccess] = useState('loading')
  const [classes, setClasses] = useState([])
  const [privatePrograms, setPrivatePrograms] = useState([])
  const [teachers, setTeachers] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [classroomTab, setClassroomTab] = useState('roster')
  const [students, setStudents] = useState([])
  const [roster, setRoster] = useState({ key: '', state: 'idle', error: '' })
  const [classForm, setClassForm] = useState(emptyClassForm)
  const [editingClass, setEditingClass] = useState(false)
  const [studentSearch, setStudentSearch] = useState('')
  const [candidateEmail, setCandidateEmail] = useState('')
  const [candidates, setCandidates] = useState([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const rosterKey = `${selectedId ?? ''}:${studentSearch}`

  const loadClasses = useCallback(async preferredId => {
    const items = await getClassrooms()
    setClasses(items)
    setSelectedId(current => items.some(item => item.id === (preferredId ?? current))
      ? (preferredId ?? current)
      : (items[0]?.id ?? null))
  }, [])

  useEffect(() => {
    document.title = 'Lớp học và học sinh · TLCN'
    let active = true
    getClassroomSession().then(async session => {
      if (!active) return
      setUser(session)
      if (!['ADMIN', 'TEACHER'].includes(session?.role)) { setAccess('forbidden'); return }
      setAccess('allowed')
      try {
        await loadClasses()
        if (session.role === 'ADMIN') setTeachers(await getClassroomTeachers())
        if (session.role === 'TEACHER') setPrivatePrograms((await getSubjects()).filter(subject => !subject.shared))
      } catch (error) { if (active) setNotice(error.message) }
    }).catch(error => { if (active) setAccess(error.status === 403 ? 'forbidden' : 'signed-out') })
    return () => { active = false }
  }, [loadClasses])

  const refreshStudents = useCallback(async () => {
    if (!selectedId) return []
    return getClassroomStudents(selectedId, studentSearch)
  }, [selectedId, studentSearch])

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

  const retryStudents = async () => {
    setRoster({ key: rosterKey, state: 'loading', error: '' })
    try {
      const items = await refreshStudents()
      setStudents(items)
      setRoster({ key: rosterKey, state: 'ready', error: '' })
    } catch (error) {
      setStudents([])
      setRoster({ key: rosterKey, state: 'error', error: error.message })
    }
  }

  const mutate = async (action, message, preferredClassId) => {
    setBusy(true); setNotice('')
    try { const result = await action(); await loadClasses(preferredClassId ?? result?.id); setNotice(message) }
    catch (error) { setNotice(error.message) }
    finally { setBusy(false) }
  }

  const saveClass = event => {
    event.preventDefault()
    const body = { name: classForm.name, schoolYear: classForm.schoolYear,
      ...(user?.role === 'ADMIN' ? { teacherId: Number(classForm.teacherId) } : { subjectIds: classForm.subjectIds }) }
    mutate(async () => {
      const result = editingClass && selectedId ? await updateClassroom(selectedId, body) : await createClassroom(body)
      if (!editingClass) setClassroomTab('roster')
      setClassForm(emptyClassForm())
      setEditingClass(false)
      return result
    }, editingClass ? 'Đã cập nhật thông tin lớp.' : 'Đã tạo lớp học.', editingClass ? selectedId : undefined)
  }

  const editClass = item => {
    setSelectedId(item.id)
    setClassForm({ name: item.name, schoolYear: item.schoolYear, teacherId: item.teacherId || '', subjectIds: item.subjectIds || [] })
    setEditingClass(true)
  }

  const dropClass = item => {
    const confirmed = window.confirm(
      `Xóa lớp “${item.name}” (${item.schoolYear})? Học sinh sẽ được gỡ khỏi lớp nhưng tài khoản vẫn còn. Bản kiểm tra riêng của lớp sẽ bị xóa khỏi danh sách; đề gốc trong kho và lịch sử kết quả, bài làm, lộ trình vẫn được giữ.`
    )
    if (!confirmed) return
    mutate(async () => {
      await deleteClassroom(item.id)
      setEditingClass(false)
      setClassForm(emptyClassForm())
      setCandidates([])
      setCandidateEmail('')
    }, `Đã xóa lớp “${item.name}”. Đề gốc và lịch sử học tập được giữ trong hệ thống.`)
  }

  const searchCandidate = async event => {
    event.preventDefault(); setNotice(''); setCandidates([])
    try { setCandidates(await findStudentCandidate(candidateEmail.trim())) }
    catch (error) { setNotice(error.message) }
  }

  const addStudent = student => mutate(async () => {
    await enrollStudent(selectedId, student.id)
    setCandidates(current => current.filter(item => item.id !== student.id))
    setCandidateEmail('')
    setStudents(await refreshStudents())
    setRoster({ key: rosterKey, state: 'ready', error: '' })
  }, `Đã thêm ${student.fullName} vào lớp.`, selectedId)

  const dropStudent = student => {
    if (!window.confirm(`Gỡ ${student.fullName} khỏi lớp?`)) return
    mutate(async () => {
      await removeStudent(selectedId, student.id)
      setStudents(await refreshStudents())
      setRoster({ key: rosterKey, state: 'ready', error: '' })
    }, 'Đã gỡ học sinh khỏi lớp.', selectedId)
  }

  const saveStudent = async (studentId, body) => {
    setBusy(true)
    try {
      await updateStudent(studentId, body)
      setStudents(await refreshStudents())
      setRoster({ key: rosterKey, state: 'ready', error: '' })
      setNotice('Đã cập nhật hồ sơ học sinh.')
    } catch (error) { setNotice(error.message); throw error }
    finally { setBusy(false) }
  }

  if (access === 'loading') return <main className="classrooms-shell"><p className="classrooms-state">Đang kiểm tra phiên đăng nhập…</p></main>
  if (access === 'signed-out') return <Gate title="Đăng nhập để quản lý lớp học" description="Trang này dành cho tài khoản giáo viên hoặc quản trị viên." returnTo="/classrooms" />
  if (access === 'forbidden') {
    const description = user?.fullName
      ? `Xin chào ${user.fullName}, tài khoản hiện tại không thể quản lý lớp học.`
      : 'Tài khoản hiện tại không thể quản lý lớp học.'
    return <Gate title="Trang này dành cho giáo viên và quản trị viên" description={description} />
  }

  
  const selected = classes.find(item => item.id === selectedId)
  const rosterState = roster.key === rosterKey ? roster.state : 'loading'
  const visibleStudents = rosterState === 'ready' ? students : []
  const studentTotal = classes.reduce((total, item) => total + (item.studentCount || 0), 0)

  return <main id="noi-dung" tabIndex={-1} className="classrooms-shell">
    <HomeHeader user={user} onLogout={() => setUser(null)} />
    <section className="classrooms-heading"><div><p className="classrooms-kicker">GÓC DÀNH CHO THẦY CÔ</p><h1>Lớp học và học sinh</h1><p>Tổ chức lớp, thêm học sinh và theo dõi tiến độ học tập.</p></div><span aria-hidden="true">♧</span></section>
    {notice && <div className="classrooms-notice" role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Đóng">×</button></div>}

    <section className="classrooms-overview" aria-label="Tổng quan lớp học">
      <article><span className="classrooms-overview-icon is-violet" aria-hidden="true">▦</span><div><small>LỚP ĐƯỢC PHÂN QUYỀN</small><strong>{classes.length}</strong><span>lớp học</span></div></article>
      <article><span className="classrooms-overview-icon is-green" aria-hidden="true">♧</span><div><small>HỌC SINH TRONG CÁC LỚP</small><strong>{studentTotal}</strong><span>đang được quản lý</span></div></article>
      <article className="classrooms-overview-current"><span className="classrooms-overview-icon is-amber" aria-hidden="true">⌂</span><div><small>LỚP ĐANG MỞ</small><strong>{selected?.name || 'Chưa chọn lớp'}</strong><span>{selected ? `${selected.schoolYear} · ${selected.teacherName}` : 'Chọn lớp ở danh sách bên dưới'}</span></div></article>
    </section>

    <div className="classrooms-grid">
      <aside className="classrooms-panel classrooms-list-panel">
        <div className="classrooms-panel-heading"><div><h2>{user?.role === 'ADMIN' ? 'Danh sách lớp' : 'Lớp của tôi'}</h2><p>{classes.length} lớp học</p></div><span>{String(classes.length).padStart(2, '0')}</span></div>
        <form className="classrooms-form" onSubmit={saveClass}>
          <div className="classrooms-form-title"><span>{editingClass ? 'Chỉnh sửa thông tin lớp' : 'Tạo lớp mới'}</span><small>{editingClass ? 'Cập nhật tên hoặc năm học' : 'Bắt đầu quản lý một nhóm học sinh'}</small></div>
          <label>Tên lớp<input required maxLength="100" value={classForm.name} onChange={event => setClassForm({ ...classForm, name: event.target.value })} placeholder="Ví dụ: Lớp 2A1" /></label>
          <label>Năm học<input required pattern="\d{4}-\d{4}" title="Nhập theo dạng 2026-2027" value={classForm.schoolYear} onChange={event => setClassForm({ ...classForm, schoolYear: event.target.value })} placeholder="2026-2027" /></label>
          {user?.role === 'ADMIN' && !editingClass && <label>Giáo viên phụ trách<select required value={classForm.teacherId} onChange={event => setClassForm({ ...classForm, teacherId: event.target.value })}><option value="">Chọn giáo viên</option>{teachers.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.fullName} · {teacher.email}</option>)}</select></label>}
          {user?.role === 'TEACHER' && <fieldset className="classrooms-program-picker"><legend>Chương trình riêng cho lớp</legend><p>Học sinh trong lớp sẽ thấy những chương trình được chọn tại trang học lại.</p>
            {privatePrograms.length ? <div>{privatePrograms.map(program => <label key={program.id}><input type="checkbox" checked={classForm.subjectIds.includes(program.id)} disabled={busy} onChange={() => setClassForm(current => ({ ...current, subjectIds: current.subjectIds.includes(program.id) ? current.subjectIds.filter(id => id !== program.id) : [...current.subjectIds, program.id] }))} /><span>{program.name}</span></label>)}</div> : <small>Chưa có chương trình riêng. Hãy lưu một bản từ chương trình chung trước.</small>}
          </fieldset>}
          <div className="classrooms-form-actions"><button className="classrooms-primary" disabled={busy}>{editingClass ? 'Lưu thay đổi' : '+ Tạo lớp'}</button>{editingClass && <button type="button" className="classrooms-secondary" onClick={() => { setEditingClass(false); setClassForm(emptyClassForm()) }}>Hủy</button>}</div>
        </form>
        <div className="classrooms-class-list">{classes.map(item => <button type="button" key={item.id} className={`classrooms-class-card${selectedId === item.id ? ' is-active' : ''}`} onClick={() => { setSelectedId(item.id); setClassroomTab('roster'); setEditingClass(false); setClassForm(emptyClassForm()) }}><span className="classrooms-class-icon">▦</span><span className="classrooms-class-copy"><strong>{item.name}</strong><small>{item.schoolYear} · {item.studentCount} học sinh</small></span><span aria-hidden="true">›</span></button>)}</div>
        {!classes.length && <p className="classrooms-empty">Chưa có lớp học. Tạo lớp đầu tiên để bắt đầu.</p>}
      </aside>

      <section className="classrooms-panel classrooms-roster-panel">
        {selected ? <>
          <div className="classrooms-panel-heading roster-heading"><div><span className="classrooms-kicker">CHI TIẾT LỚP HỌC</span><h2>{selected.name}</h2><p>{selected.schoolYear} · Giáo viên phụ trách: {selected.teacherName}</p></div><div className="classrooms-class-actions"><button type="button" className="classrooms-edit-class" disabled={busy} onClick={() => editClass(selected)}>✎ <span>Sửa lớp</span></button><button type="button" className="classrooms-delete-class" disabled={busy} onClick={() => dropClass(selected)}>Xóa lớp</button></div></div>
          <div className="classrooms-tabs" role="tablist" aria-label={`Thông tin lớp ${selected.name}`}>
            <button id="class-tab-roster" type="button" role="tab" aria-selected={classroomTab === 'roster'} aria-controls="class-panel-roster" className={classroomTab === 'roster' ? 'is-active' : ''} onClick={() => setClassroomTab('roster')}>LỚP ĐANG QUẢN LÝ · {selected.schoolYear}</button>
            <button id="class-tab-progress" type="button" role="tab" aria-selected={classroomTab === 'progress'} aria-controls="class-panel-progress" className={classroomTab === 'progress' ? 'is-active' : ''} onClick={() => setClassroomTab('progress')}>THEO DÕI TIẾN ĐỘ</button>
            <button id="class-tab-plan" type="button" role="tab" aria-selected={classroomTab === 'plan'} aria-controls="class-panel-plan" className={classroomTab === 'plan' ? 'is-active' : ''} onClick={() => setClassroomTab('plan')}>KẾ HOẠCH CỦNG CỐ</button>
          </div>
          <div id="class-panel-roster" role="tabpanel" aria-labelledby="class-tab-roster" hidden={classroomTab !== 'roster'}>
            <section className="classrooms-add-student"><div><span className="classrooms-section-step">01</span><div><h3>Thêm học sinh</h3><p>Tìm tài khoản học sinh bằng email để thêm vào lớp.</p></div></div><form onSubmit={searchCandidate}><label className="classrooms-sr-only" htmlFor="student-email">Email học sinh</label><input id="student-email" type="email" required value={candidateEmail} onChange={event => setCandidateEmail(event.target.value)} placeholder="hoc.sinh@email.com" /><button className="classrooms-secondary">Tìm học sinh</button></form>
              {candidates.map(student => <div key={student.id} className="classrooms-candidate"><div><strong>{student.fullName}</strong><span>{student.email}</span></div><button type="button" disabled={busy} onClick={() => addStudent(student)}>+ Thêm vào lớp</button></div>)}
              {candidateEmail && !candidates.length && <span className="classrooms-search-hint">Không tìm thấy tài khoản học sinh đang hoạt động với email này.</span>}
            </section>
            <div className="classrooms-roster-toolbar"><div><span className="classrooms-section-step">02</span><div><h3>Danh sách học sinh</h3><small>{selected.studentCount || 0} học sinh trong lớp</small></div></div><form onSubmit={event => { event.preventDefault(); retryStudents() }}><input value={studentSearch} onChange={event => setStudentSearch(event.target.value)} placeholder="Tìm theo tên hoặc email" aria-label="Tìm học sinh trong lớp" /><button className="classrooms-secondary">Tìm</button></form></div>
            {rosterState === 'loading' ? <p className="classrooms-empty classrooms-roster-empty" role="status">Đang tải danh sách học sinh…</p>
              : rosterState === 'error' ? <div className="classrooms-notice" role="alert"><span>{roster.error}</span><button type="button" onClick={retryStudents}>Thử tải lại</button></div>
                : visibleStudents.length ? <div className="classrooms-students">{visibleStudents.map(student => <StudentRow key={student.id} student={student} canEditProfile={user?.role === 'ADMIN'} busy={busy} onSave={saveStudent} onRemove={() => dropStudent(student)} />)}</div>
                  : <p className="classrooms-empty classrooms-roster-empty">Lớp chưa có học sinh. Tra cứu email ở phía trên để thêm thành viên.</p>}
          </div>
          <div id="class-panel-progress" role="tabpanel" aria-labelledby="class-tab-progress" hidden={classroomTab !== 'progress'}>
            {rosterState === 'ready' ? <MasteryPanel students={visibleStudents} classroomId={selectedId} />
              : <p className="classrooms-empty" role={rosterState === 'error' ? 'alert' : 'status'}>{rosterState === 'error' ? roster.error : 'Đang tải danh sách học sinh…'}</p>}
          </div>
          <div id="class-panel-plan" role="tabpanel" aria-labelledby="class-tab-plan" hidden={classroomTab !== 'plan'}>
            {rosterState === 'ready' ? <LearningPathPanel students={visibleStudents} classroomId={selectedId} classroomName={selected.name} />
              : <p className="classrooms-empty" role={rosterState === 'error' ? 'alert' : 'status'}>{rosterState === 'error' ? roster.error : 'Đang tải danh sách học sinh…'}</p>}
          </div>
        </> : <div className="classrooms-no-selection"><span>▦</span><h2>Chọn một lớp học</h2><p>Tạo lớp mới hoặc chọn lớp ở cột bên trái để quản lý danh sách học sinh.</p></div>}
      </section>
    </div>
    <footer className="classrooms-footer">Hồ sơ học sinh chỉ hiển thị cho giáo viên phụ trách lớp và quản trị viên có quyền.</footer>
  </main>
}

function StudentRow({ student, canEditProfile, busy, onSave, onRemove }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ fullName: student.fullName, sex: student.sex || '', dateOfBirth: student.dateOfBirth || '' })
  const submit = async event => {
    event.preventDefault()
    try { await onSave(student.id, { ...form, dateOfBirth: form.dateOfBirth || null }); setEditing(false) }
    catch { /* Parent displays the request error. */ }
  }
  return <article className="classrooms-student-row"><div className="classrooms-avatar" aria-hidden="true">{student.fullName.trim().charAt(0).toUpperCase()}</div>
    {editing ? <form className="classrooms-student-edit" onSubmit={submit}><input aria-label="Họ và tên" required maxLength="120" value={form.fullName} onChange={event => setForm({ ...form, fullName: event.target.value })} /><div><input aria-label="Giới tính" maxLength="30" value={form.sex} onChange={event => setForm({ ...form, sex: event.target.value })} placeholder="Giới tính" /><input aria-label="Ngày sinh" type="date" value={form.dateOfBirth} onChange={event => setForm({ ...form, dateOfBirth: event.target.value })} /></div><button className="classrooms-primary" disabled={busy}>Lưu hồ sơ</button><button type="button" className="classrooms-secondary" onClick={() => setEditing(false)}>Hủy</button></form>
      : <><div className="classrooms-student-copy"><strong>{student.fullName}</strong><span>{student.email}</span><small>{student.dateOfBirth || 'Chưa có ngày sinh'}{student.sex ? ` · ${student.sex}` : ''}</small></div><div className="classrooms-student-actions">{canEditProfile && <button type="button" onClick={() => { setForm({ fullName: student.fullName, sex: student.sex || '', dateOfBirth: student.dateOfBirth || '' }); setEditing(true) }}>Sửa hồ sơ</button>}<button type="button" className="classrooms-remove" onClick={onRemove}>Gỡ khỏi lớp</button></div></>}
  </article>
}

function Gate({ title, description, returnTo }) {
  return <main className="classrooms-shell"><div className="classrooms-gate"><span className="classrooms-kicker">KHU VỰC GIÁO VIÊN</span><h1>{title}</h1><p>{description}</p>{returnTo && <Link className="classrooms-primary" to={`/login?returnTo=${returnTo}`}>Đi đến đăng nhập</Link>}<Link className="classrooms-home-link" to="/">Về trang chủ</Link></div></main>
}
