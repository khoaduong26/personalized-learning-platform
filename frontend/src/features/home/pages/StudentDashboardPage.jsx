import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../../shared/components/ui/Icon'
import MathGarden from '../components/MathGarden'
import { getLearningPaths, getMySession, getStudentClassrooms } from '../../learningpath/services/learningPathApi'
import { getAssessments, getAttemptHistory } from '../../assessments/services/assessmentApi'
import '../styles/student-dashboard.css'

export default function StudentDashboardPage({ WorkspacePage, SystemPage }) {
  const [student, setStudent] = useState(null)
  const [state, setState] = useState('loading')
  const [paths, setPaths] = useState(null)
  const [classes, setClasses] = useState([])
  const [classId, setClassId] = useState('')
  const [assessments, setAssessments] = useState(null)
  const [history, setHistory] = useState(null)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true
    document.title = 'Trang tổng quan · EduLearn'
    getMySession().then(async session => {
      if (!active) return
      if (session.role !== 'STUDENT') { setState('forbidden'); return }
      setStudent(session)
      setState('ready')
      const [pathResult, classResult, testResult, historyResult] = await Promise.allSettled([
        getLearningPaths(session.id), getStudentClassrooms(session.id), getAssessments(), getAttemptHistory(session.id),
      ])
      if (!active) return
      setPaths(pathResult.status === 'fulfilled' ? pathResult.value : false)
      const memberships = classResult.status === 'fulfilled' ? classResult.value : []
      setClasses(memberships)
      setClassId(previous => memberships.some(c => String(c.id) === previous) ? previous
        : String((pathResult.status === 'fulfilled' && pathResult.value.find(p => p.status === 'ACTIVE')?.classroomId) || memberships[0]?.id || ''))
      setAssessments(testResult.status === 'fulfilled' ? testResult.value : false)
      setHistory(historyResult.status === 'fulfilled' ? historyResult.value : false)
    }).catch(error => { if (active) setState(error.status === 401 ? 'signed-out' : 'error') })
    return () => { active = false }
  }, [revision])

  function retry() {
    setPaths(null); setAssessments(null); setHistory(null); setRevision(r => r + 1)
  }
  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở trang tổng quan…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để xem tổng quan" returnTo="/student-dashboard" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho học sinh" />
  if (state === 'error') return <SystemPage variant="error" title="Chưa mở được trang tổng quan" retry={() => window.location.reload()} />

  const path = Array.isArray(paths) ? paths.find(p => p.status === 'ACTIVE' && String(p.classroomId) === classId) : null
  const next = path?.steps.find(step => step.status === 'IN_PROGRESS')
  const submitted = Array.isArray(history) ? history.filter(h => h.status === 'SUBMITTED')
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)) : []
  const latest = submitted[0]
  const firstName = student?.fullName?.trim() || 'em'
  const pathUrl = '/my-learning-path' + (classId ? `?classroomId=${classId}` : '')

  return <WorkspacePage className="student-dashboard" user={student} onLogout={() => setStudent(null)} hideBack>
    <section className="student-dashboard-hero">
      <div>
        <p className="student-dashboard-kicker">Góc học tập của em</p>
        <h1>Chào {firstName}!</h1>
        <p>Hôm nay mình cùng khám phá thêm một điều mới nhé.</p>
        {paths === null ? <p role="status">Đang xem bài học tiếp theo…</p> : next ? <Link className="student-dashboard-primary" to={`/curriculum/lessons/${next.lessonId}?stepId=${next.id}`}>
          Tiếp tục học <span aria-hidden="true">→</span></Link>
          : <Link className="student-dashboard-primary" to="/curriculum">Khám phá chương trình <span aria-hidden="true">→</span></Link>}
      </div>
      <div className="student-dashboard-art" aria-hidden="true"><MathGarden /></div>
    </section>

    <section className="student-dashboard-section">
      <header><div><h2>Tiến độ học của em</h2><p>Theo dõi hành trình trong từng lớp.</p></div>
        {classes.length > 0 && <label>Lớp học<select value={classId} onChange={e => setClassId(e.target.value)}>
          {classes.map(c => <option key={c.id} value={c.id}>{c.name} · {c.schoolYear}</option>)}
        </select></label>}
      </header>
      {paths === null ? <p role="status">Đang tải tiến độ…</p> : paths === false ? <DashboardError retry={retry} />
        : path ? <div className="student-dashboard-progress">
          <div><strong>{path.progress.percentage}%</strong><span>Hoàn thành {path.progress.completed}/{path.progress.total} bước</span></div>
          <div className="student-dashboard-bar" role="progressbar" aria-label="Tiến độ lộ trình" aria-valuenow={path.progress.percentage} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${path.progress.percentage}%` }} />
          </div>
          {next && <p>Đang học · <strong>{next.lessonName}</strong></p>}
          <Link to={pathUrl}>Xem lộ trình →</Link>
        </div> : <div className="student-dashboard-empty"><p>Chưa có lộ trình đang học cho lớp này. Thầy cô sẽ bổ sung khi có bài ôn phù hợp.</p>
          <Link to={pathUrl}>Mở lộ trình của em →</Link></div>}
    </section>

    <section className="student-dashboard-section">
      <header><div><h2>Khu vực học tập</h2><p>Chọn việc em muốn làm tiếp.</p></div></header>
      <div className="student-dashboard-links">
        {[
          { to: pathUrl, icon: 'route', title: 'Lộ trình của em', description: 'Xem các bước học và bài luyện tập.', tone: 'purple' },
          { to: '/curriculum', icon: 'book', title: 'Học lại chương trình', description: 'Chọn bài Toán em muốn ôn.', tone: 'green' },
          { to: '/assessments', icon: 'clipboard', title: 'Bài kiểm tra', description: Array.isArray(assessments)
            ? `${assessments.length} bài thầy cô đã giao` : 'Xem bài được giao và kết quả.', tone: 'orange' },
        ].map(item => <Link className={`student-dashboard-link is-${item.tone}`} key={item.title} to={item.to}>
          <span className="student-dashboard-icon"><Icon name={item.icon} /></span>
          <strong>{item.title}</strong><span>{item.description}</span><b aria-hidden="true">→</b>
        </Link>)}
      </div>
      {assessments === false && <DashboardError retry={retry} />}
    </section>

    <section className="student-dashboard-section">
      <header><div><h2>Kết quả gần đây</h2><p>Xem lại lần làm bài mới nhất của em.</p></div>
        <Link to="/assessments">Xem bài kiểm tra →</Link></header>
      {history === null ? <p role="status">Đang tải kết quả…</p> : history === false ? <DashboardError retry={retry} />
        : latest ? <div className="student-dashboard-result">
          <div><strong>{latest.assessmentTitle || 'Bài luyện tập theo lộ trình'}</strong>
            <span>{new Date(latest.submittedAt || latest.startedAt).toLocaleDateString('vi-VN')}</span></div>
          <b>{latest.totalScore}/{latest.maxScore} điểm</b>
        </div> : <p className="student-dashboard-empty">Em chưa có bài đã nộp. Kết quả sẽ xuất hiện sau khi em hoàn thành bài.</p>}
    </section>
  </WorkspacePage>
}

function DashboardError({ retry }) {
  return <p className="student-dashboard-empty" role="alert">Chưa tải được dữ liệu. <button type="button" onClick={retry}>Thử lại</button></p>
}
