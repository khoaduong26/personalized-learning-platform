import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../../shared/components/ui/Icon'
import { getClassrooms, getClassroomStudents } from '../../classrooms/services/classroomApi'
import { getAssessmentSession, getAssessments } from '../../assessments/services/assessmentApi'
import { getPendingExercises } from '../../exercises/services/exerciseApi'
import { getKnowledgeGaps } from '../../mastery/services/masteryApi'
import '../styles/teacher-dashboard.css'

export default function TeacherDashboardPage({ WorkspacePage, SystemPage }) {
  const [teacher, setTeacher] = useState(null)
  const [state, setState] = useState('loading')
  const [classes, setClasses] = useState(null)
  const [pending, setPending] = useState(null)
  const [tests, setTests] = useState(null)
  const [classId, setClassId] = useState('')
  const [support, setSupport] = useState(null)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    document.title = 'Tổng quan giáo viên · EduLearn'
    getAssessmentSession().then(async session => {
      if (!active) return
      if (session.role !== 'TEACHER') { setState('forbidden'); return }
      setTeacher(session); setState('ready')
      await Promise.all([
        getClassrooms().then(items => { if (active) { setClasses(items); setClassId(old => items.some(c => String(c.id) === old) ? old : String(items[0]?.id ?? '')) } }).catch(() => { if (active) setClasses(false) }),
        getPendingExercises().then(items => { if (active) setPending(items) }).catch(() => { if (active) setPending(false) }),
        getAssessments().then(items => { if (active) setTests(items) }).catch(() => { if (active) setTests(false) }),
      ])
    }).catch(e => { if (active) setState(e.status === 401 ? 'signed-out' : 'error') })
    return () => { active = false }
  }, [revision])
  useEffect(() => {
    if (!classId) return
    let active = true
    getClassroomStudents(classId).then(async students => {
      const entries = await Promise.all(students.map(async student => {
        try {
          const gaps = await getKnowledgeGaps(student.id, classId)
          return { student, count: gaps.filter(g => g.status !== 'RESOLVED' && g.priority === 'HIGH').length }
        } catch { return { student, count: null } }
      }))
      if (active) setSupport({ classId, entries })
    }).catch(() => { if (active) setSupport({ classId, error: true }) })
    return () => { active = false }
  }, [classId, revision])
  function retry() {
    setClasses(null); setPending(null); setTests(null); setSupport(null); setRevision(r => r + 1)
  }
  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở tổng quan…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để xem tổng quan" returnTo="/teacher-dashboard" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho giáo viên" />
  if (state === 'error') return <SystemPage variant="error" title="Chưa tải được tổng quan" retry={() => window.location.reload()} />
  const assigned = Array.isArray(tests) ? tests.filter(t => t.published).length : null
  const needing = support?.classId === classId ? support.entries?.filter(e => e.count > 0).sort((a, b) => b.count - a.count) : []
  return <WorkspacePage className="teacher-dashboard" user={teacher} onLogout={() => setTeacher(null)} hideBack>
    <section className="teacher-dashboard-hero"><p>Góc làm việc giáo viên</p>
      <h1>Chào {teacher?.fullName}!</h1><span>Chọn công việc cần xử lý hôm nay.</span></section>
    <section className="teacher-dashboard-section"><h2>Tổng quan công việc</h2>
      <div className="teacher-dashboard-stats">
        {[
          ['classroom', 'Lớp phụ trách', Array.isArray(classes) ? classes.length : '—', '/classrooms'],
          ['checklist', 'Câu chờ duyệt', Array.isArray(pending) ? pending.length : '—', '/exercises/review'],
          ['clipboard', 'Bản kiểm tra đã giao', assigned ?? '—', '/assessments'],
        ].map(([icon, title, count, to]) => <Link to={to} key={title}><Icon name={icon} /><strong>{count}</strong><span>{title}</span></Link>)}
      </div>
      {[classes, pending, tests].includes(false) && <p role="alert">Một phần số liệu chưa tải được. <button type="button" onClick={retry}>Thử lại</button></p>}
    </section>
    <section className="teacher-dashboard-section"><header><h2>Lớp đang phụ trách</h2><Link to="/classrooms">Tất cả lớp →</Link></header>
      {classes === null ? <p role="status">Đang tải lớp…</p> : Array.isArray(classes) && classes.length
        ? <div className="teacher-dashboard-classes">{classes.map(c => <Link key={c.id} to={`/classrooms?classroomId=${c.id}`}>
          <Icon name="classroom" /><strong>{c.name}</strong><span>{c.schoolYear} · {c.studentCount ?? 0} học sinh</span><b>Mở lớp →</b>
        </Link>)}</div> : <p>Chưa có lớp để hiển thị.</p>}
    </section>
    <section className="teacher-dashboard-section"><header><div><h2>Học sinh cần hỗ trợ</h2><p>Ưu tiên hồ sơ có khoảng trống kiến thức mức cao.</p></div>
      {Array.isArray(classes) && classes.length > 0 && <label>Lớp<select value={classId} onChange={e => setClassId(e.target.value)}>
        {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</header>
      {!classId ? <p>Chọn lớp để xem học sinh.</p> : support?.classId !== classId ? <p role="status">Đang xem hồ sơ lớp…</p>
        : support.error ? <p role="alert">Chưa tải được hồ sơ. <button onClick={retry}>Thử lại</button></p>
          : <>{needing.length ? <div className="teacher-dashboard-support">{needing.map(({ student, count }) =>
            <Link key={student.id} to={`/learning-paths?classroomId=${classId}&studentId=${student.id}`}>
              <strong>{student.fullName}</strong><span>{count} khoảng trống ưu tiên cao →</span></Link>)}</div>
            : <p>Chưa ghi nhận khoảng trống ưu tiên cao trong dữ liệu đã tải.</p>}
            {support.entries.some(e => e.count === null) && <p role="alert">Một số hồ sơ chưa tải được. <button onClick={retry}>Thử lại</button></p>}</>}
    </section>
    <section className="teacher-dashboard-section"><h2>Lối vào công việc</h2>
      <div className="teacher-dashboard-quick">{[
        ['Chương trình học', '/academic'], ['Soạn bài kiểm tra', '/assessments'], ['Lộ trình học sinh', '/learning-paths'], ['Duyệt bài tập', '/exercises/review'],
      ].map(([label, to]) => <Link key={to} to={to}>{label} →</Link>)}</div>
    </section>
  </WorkspacePage>
}
