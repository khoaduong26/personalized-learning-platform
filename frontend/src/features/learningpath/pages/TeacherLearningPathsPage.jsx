import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import SystemState from '../../../shared/components/ui/SystemState'
import { getClassroomStudents, getClassrooms } from '../../classrooms/services/classroomApi'
import LearningPathPanel from '../components/LearningPathPanel'
import { getMySession } from '../services/learningPathApi'
import '../styles/learningpath.css'

export default function TeacherLearningPathsPage({ WorkspacePage, SystemPage }) {
  const [params] = useSearchParams()
  const requestedClassroomId = params.get('classroomId') || ''
  const studentId = params.get('studentId') || ''
  const requestedStudentId = /^[1-9]\d*$/.test(studentId) ? studentId : ''
  const [teacher, setTeacher] = useState(null)
  const [classrooms, setClassrooms] = useState([])
  const [classroomId, setClassroomId] = useState('')
  const [students, setStudents] = useState([])
  const [access, setAccess] = useState('loading')
  const [rosterState, setRosterState] = useState('idle')
  const [error, setError] = useState('')
  const [rosterRevision, setRosterRevision] = useState(0)

  useEffect(() => {
    document.title = 'Lộ trình học sinh · EduLearn'
    let active = true
    getMySession().then(async session => {
      if (!active) return
      if (session.role !== 'TEACHER') { setAccess('forbidden'); return }
      setTeacher(session)
      try {
        const items = await getClassrooms()
        if (!active) return
        setClassrooms(items)
        const firstClassroomId = String(items.find(item => String(item.id) === requestedClassroomId)?.id ?? items[0]?.id ?? '')
        setClassroomId(firstClassroomId)
        if (firstClassroomId) setRosterState('loading')
        setAccess('ready')
      } catch (loadError) {
        if (active) { setError(loadError.message); setAccess('error') }
      }
    }).catch(loadError => {
      if (active) setAccess(loadError.status === 401 ? 'signed-out' : loadError.status === 403 ? 'forbidden' : 'error')
    })
    return () => { active = false }
  }, [requestedClassroomId])

  useEffect(() => {
    if (!classroomId || access !== 'ready') return
    let active = true
    getClassroomStudents(classroomId).then(items => {
      if (active) { setStudents(items); setRosterState('ready') }
    }).catch(loadError => {
      if (active) { setError(loadError.message); setRosterState('error') }
    })
    return () => { active = false }
  }, [classroomId, access, rosterRevision])

  function changeClassroom(nextClassroomId) {
    if (nextClassroomId === classroomId) return
    setClassroomId(nextClassroomId)
    setStudents([])
    setRosterState(nextClassroomId ? 'loading' : 'idle')
    setError('')
  }

  if (access === 'loading') return <SystemPage variant="loading" title="Đang mở trang quản lý lộ trình…" />
  if (access === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để quản lý lộ trình" description="Dùng tài khoản giáo viên để xem lộ trình theo lớp và học sinh." returnTo="/learning-paths" />
  if (access === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho giáo viên" description="Tài khoản hiện tại không có quyền quản lý lộ trình học sinh." />
  if (access === 'error' && !classrooms.length) return <SystemPage variant="error" title="Chưa tải được danh sách lớp"
    description={error || 'Hãy thử tải lại để mở danh sách lớp.'} retry={() => window.location.reload()} />

  const selectedClassroom = classrooms.find(item => String(item.id) === classroomId)
  const classReturn = requestedClassroomId && requestedClassroomId === classroomId
    ? `/classrooms?classroomId=${classroomId}&studentId=${requestedStudentId}&tab=plan` : '/classrooms'
  return <WorkspacePage className="teacher-learning-paths-shell" user={teacher} onLogout={() => setTeacher(null)}
    backTo={classReturn} backLabel="Về lớp học">
    <section className="teacher-learning-paths-heading">
      <h1>Lộ trình học sinh</h1>
      <p>Chọn lớp và học sinh để xem lộ trình ôn tập. Thầy cô cũng có thể mở lộ trình này trong từng lớp học.</p>
    </section>
    {classrooms.length > 0 ? <>
      <section className="teacher-learning-paths-filter">
        <label>Lớp học
          <select aria-label="Chọn lớp xem lộ trình" value={classroomId} onChange={event => changeClassroom(event.target.value)}>
            {classrooms.map(classroom => <option key={classroom.id} value={classroom.id}>{classroom.name} · {classroom.schoolYear}</option>)}
          </select>
        </label>
        {selectedClassroom && rosterState === 'ready' && <p>{students.length} học sinh trong lớp <strong>{selectedClassroom.name}</strong></p>}
      </section>
      {rosterState === 'error' && <SystemState variant="error" title="Chưa tải được danh sách học sinh" description={error}
        actions={<button type="button" className="ui-button" onClick={() => { setRosterState('loading'); setRosterRevision(value => value + 1) }}>Thử tải lại</button>} />}
      {rosterState === 'loading' ? <p className="teacher-learning-paths-state" role="status">Đang tải danh sách học sinh…</p>
        : rosterState === 'ready' ? <LearningPathPanel key={classroomId} students={students} classroomId={classroomId} classroomName={selectedClassroom?.name || ''}
          initialStudentId={classroomId === requestedClassroomId ? requestedStudentId : ''} />
          : null}
    </> : <SystemState variant="empty" title="Chưa có lớp học" description="Tạo lớp hoặc tham gia quản lý một lớp để xem lộ trình học sinh."
      actions={<Link className="ui-button ui-button--primary" to="/classrooms">Mở trang lớp học</Link>} />}
  </WorkspacePage>
}
