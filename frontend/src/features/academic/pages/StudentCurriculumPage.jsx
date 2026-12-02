import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import HomeHeader from '../../home/components/HomeHeader'
import { getAcademicSession, getAssignedProgramsByStudentClassroom, getLessons, getTopics } from '../services/academicApi'
import '../styles/student-curriculum.css'

export default function StudentCurriculumPage() {
  const [student, setStudent] = useState(null)
  const [classrooms, setClassrooms] = useState([])
  const [classroomId, setClassroomId] = useState('')
  const [subjects, setSubjects] = useState([])
  const [subjectId, setSubjectId] = useState('')
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [content, setContent] = useState(null)
  const currentContent = content?.subjectId === subjectId && content.reloadKey === reloadKey ? content : null
  const topics = currentContent?.topics ?? []
  const lessonsByTopic = currentContent?.lessonsByTopic ?? {}

  useEffect(() => {
    document.title = 'Học lại chương trình · EduLearn'
    let active = true
    getAcademicSession().then(async session => {
      if (!active) return
      if (session.role !== 'STUDENT') { setState('forbidden'); return }
      setStudent(session)
      try {
        const items = await getAssignedProgramsByStudentClassroom()
        if (!active) return
        setClassrooms(items)
        const firstClassroom = items[0]
        const programs = firstClassroom?.programs || []
        setClassroomId(String(firstClassroom?.classroomId ?? ''))
        setSubjects(programs)
        setSubjectId(String(programs[0]?.id ?? ''))
        setState('ready')
      } catch (loadError) {
        if (active) { setError(loadError.message); setState('error') }
      }
    }).catch(loadError => {
      if (active) setState(loadError.status === 401 ? 'signed-out' : 'error')
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!subjectId) return
    let active = true
    getTopics(subjectId).then(async items => {
      const lessonEntries = await Promise.all(items.map(async topic => [topic.id, await getLessons(topic.id)]))
      if (!active) return
      setContent({ subjectId, reloadKey, topics: items, lessonsByTopic: Object.fromEntries(lessonEntries) })
    }).catch(loadError => {
      if (active) setContent({ subjectId, reloadKey, failed: true, error: loadError.message })
    })
    return () => { active = false }
  }, [subjectId, reloadKey])

  function changeSubject(nextSubjectId) {
    if (nextSubjectId === subjectId) return
    setContent(null)
    setSubjectId(nextSubjectId)
  }

  if (state === 'loading') return <main className="student-curriculum-shell"><p className="student-curriculum-state">Đang mở chương trình học…</p></main>
  if (state === 'signed-out') return <Gate title="Đăng nhập để học lại" description="Đăng nhập bằng tài khoản học sinh để mở chương trình học." signedOut />
  if (state === 'forbidden') return <Gate title="Trang dành cho học sinh" description="Tài khoản hiện tại không thể mở khu vực học lại." />

  const selectedSubject = subjects.find(item => String(item.id) === subjectId)
  const selectedClassroom = classrooms.find(item => String(item.classroomId) === classroomId)
  const lessonCount = Object.values(lessonsByTopic).reduce((sum, items) => sum + items.length, 0)
  return <main id="noi-dung" tabIndex={-1} className="student-curriculum-shell">
    <HomeHeader user={student} onLogout={() => setStudent(null)} />
    <section className="student-curriculum-hero">
      <p className="student-curriculum-kicker">GÓC HỌC TẬP</p>
      <h1>Học lại chương trình</h1>
      <p>Chọn chương trình, mở từng chủ đề và ôn lại kiến thức theo bài học.</p>
    </section>
    {classrooms.length > 0 ? <>
      <section className="student-curriculum-toolbar">
        <label>Lớp học
          <select value={classroomId} onChange={event => {
            const nextClassroom = classrooms.find(item => String(item.classroomId) === event.target.value)
            setClassroomId(event.target.value)
            const programs = nextClassroom?.programs || []
            setSubjects(programs)
            changeSubject(String(programs[0]?.id ?? ''))
          }}>
            {classrooms.map(classroom => <option key={classroom.classroomId} value={classroom.classroomId}>{classroom.classroomName} · {classroom.schoolYear}</option>)}
          </select>
        </label>
        <label>Chương trình được giao
          <select value={subjectId} disabled={!subjects.length} onChange={event => changeSubject(event.target.value)}>
            {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>
        <div className="student-curriculum-summary"><strong>{topics.length}</strong> chủ đề <span>·</span> <strong>{lessonCount}</strong> bài học</div>
      </section>
      {subjects.length ? <>
        {currentContent?.error && <p className="student-curriculum-error" role="alert">{currentContent.error}</p>}
        {!currentContent && <p className="student-curriculum-state" role="status">Đang tải các bài học…</p>}
        {currentContent?.failed && <button className="student-curriculum-retry" type="button" onClick={() => setReloadKey(current => current + 1)}>Thử tải lại</button>}
        {currentContent && !currentContent.failed && <>
        {!topics.length ? <section className="student-curriculum-empty"><h2>Chương trình chưa có chủ đề</h2><p>Thầy cô sẽ bổ sung nội dung học tập tại đây.</p></section> : <div className="student-curriculum-topics">
          {topics.map((topic, index) => {
            const lessons = lessonsByTopic[topic.id] || []
            return <section className="student-curriculum-topic" key={topic.id}>
              <header><span className="student-curriculum-topic-number">{String(index + 1).padStart(2, '0')}</span><div><h2>{topic.name}</h2><p>{lessons.length} bài học</p></div></header>
              {lessons.length ? <ol>{lessons.map((lesson, lessonIndex) => <li key={lesson.id}>
                <span className="student-curriculum-lesson-number">{lessonIndex + 1}</span>
                <div className="student-curriculum-lesson-copy"><h3>{lesson.name}</h3><p>{lesson.learningContent ? 'Có nội dung ôn tập' : 'Nội dung ôn tập đang được cập nhật'}</p></div>
                <Link to={`/curriculum/lessons/${lesson.id}`} aria-label={`Mở bài ${lesson.name}`}>Học bài <span aria-hidden="true">→</span></Link>
              </li>)}</ol> : <p className="student-curriculum-empty-topic">Chủ đề này chưa có bài học.</p>}
            </section>
          })}
        </div>}
        <p className="student-curriculum-subject-note">Lớp <strong>{selectedClassroom?.classroomName}</strong> · Chương trình <strong>{selectedSubject?.name}</strong></p>
        </>}
      </> : <section className="student-curriculum-empty"><h2>Lớp này chưa có chương trình được giao</h2><p>Giáo viên sẽ giao chương trình cho lớp {selectedClassroom?.classroomName}. Chương trình sẽ xuất hiện tại đây.</p><Link to="/my-learning-path">Quay lại lộ trình của em</Link></section>}
    </> : state === 'error' ? <section className="student-curriculum-empty" role="alert"><h2>Chưa tải được chương trình</h2><p>{error || 'Em hãy thử tải lại trang.'}</p><button className="student-curriculum-retry" type="button" onClick={() => window.location.reload()}>Tải lại</button></section> : <section className="student-curriculum-empty"><h2>Chưa có lớp học</h2><p>Tài khoản của em chưa được xếp vào lớp nào. Hãy nhờ giáo viên thêm em vào lớp để nhận chương trình học.</p><Link to="/my-learning-path">Quay lại lộ trình của em</Link></section>}
  </main>
}

function Gate({ title, description, signedOut }) {
  return <main className="student-curriculum-shell"><section className="student-curriculum-empty student-curriculum-gate"><h1>{title}</h1><p>{description}</p>{signedOut && <Link to="/login?returnTo=/curriculum">Đăng nhập</Link>}<Link to="/">Về trang chủ</Link></section></main>
}
