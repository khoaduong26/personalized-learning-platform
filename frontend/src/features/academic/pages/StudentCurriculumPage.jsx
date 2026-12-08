import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import WorkspacePage from '../../../app/layouts/WorkspacePage'
import SystemPage from '../../../app/layouts/SystemPage'
import SystemState from '../../../shared/components/ui/SystemState'
import { getAcademicSession, getAssignedProgramsByStudentClassroom, getLessons, getTopics } from '../services/academicApi'
import '../styles/student-curriculum.css'

export default function StudentCurriculumPage() {
  const [student, setStudent] = useState(null)
  const [classrooms, setClassrooms] = useState([])
  const [classroomId, setClassroomId] = useState('')
  const [subjects, setSubjects] = useState([])
  const [subjectId, setSubjectId] = useState('')
  const [state, setState] = useState('loading')
  const [sessionRevision, setSessionRevision] = useState(0)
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
        if (active) setState(loadError.status === 401 ? 'signed-out' : loadError.status === 403 ? 'forbidden' : 'error')
      }
    }).catch(loadError => {
      if (active) setState(loadError.status === 401 ? 'signed-out' : loadError.status === 403 ? 'forbidden' : 'error')
    })
    return () => { active = false }
  }, [sessionRevision])

  useEffect(() => {
    if (!subjectId) return
    let active = true
    getTopics(subjectId).then(async items => {
      const lessonEntries = await Promise.all(items.map(async topic => [topic.id, await getLessons(topic.id)]))
      if (!active) return
      setContent({ subjectId, reloadKey, topics: items, lessonsByTopic: Object.fromEntries(lessonEntries) })
    }).catch(() => {
      if (active) setContent({ subjectId, reloadKey, failed: true })
    })
    return () => { active = false }
  }, [subjectId, reloadKey])

  function changeSubject(nextSubjectId) {
    if (nextSubjectId === subjectId) return
    setContent(null)
    setSubjectId(nextSubjectId)
  }

  function retryCurriculum() {
    setState('loading')
    setSessionRevision(current => current + 1)
  }

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở chương trình học…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để học lại" description="Dùng tài khoản học sinh để mở chương trình học." returnTo="/curriculum" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho học sinh" description="Tài khoản hiện tại không có quyền mở khu vực học lại." />
  if (state === 'error' && !student) return <SystemPage variant="error" title="Chưa mở được chương trình học" description="Em có thể thử tải lại trang." retry={retryCurriculum} />

  const selectedSubject = subjects.find(item => String(item.id) === subjectId)
  const selectedClassroom = classrooms.find(item => String(item.classroomId) === classroomId)
  const lessonCount = Object.values(lessonsByTopic).reduce((sum, items) => sum + items.length, 0)
  return <WorkspacePage className="student-curriculum-shell" user={student} onLogout={() => setStudent(null)}>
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
        {!currentContent && <SystemState variant="loading" title="Đang tải các bài học…" />}
        {currentContent?.failed && <SystemState variant="error" title="Chưa tải được bài học"
          description="Em có thể thử tải lại danh sách bài học."
          actions={<button className="ui-button ui-button--primary" type="button" onClick={() => setReloadKey(current => current + 1)}>Thử tải lại</button>} />}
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
    </> : state === 'error'
      ? <SystemState variant="error" title="Chưa tải được chương trình" description="Em có thể thử tải lại danh sách chương trình."
        actions={<button className="ui-button ui-button--primary" type="button" onClick={retryCurriculum}>Thử tải lại</button>} />
      : <SystemState variant="empty" title="Em chưa có lớp học" description="Hãy nhờ thầy cô thêm em vào lớp để nhận chương trình học."
        actions={<Link className="ui-button" to="/my-learning-path">Về lộ trình của em</Link>} />}
  </WorkspacePage>
}
