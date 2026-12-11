import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import WorkspacePage from '../../../app/layouts/WorkspacePage'
import SystemPage from '../../../app/layouts/SystemPage'
import SystemState from '../../../shared/components/ui/SystemState'
import Field from '../../../shared/components/ui/Field'
import Icon from '../../../shared/components/ui/Icon'
import { getAcademicSession, getAssignedProgramsByStudentClassroom, getLessons, getTopics } from '../services/academicApi'
import '../styles/student-curriculum.css'

export default function StudentCurriculumPage() {
  const [student, setStudent] = useState(null)
  const [classrooms, setClassrooms] = useState([])
  const [params, setParams] = useSearchParams()
  const selectedClassroom = classrooms.find(item => String(item.classroomId) === params.get('classroom')) || classrooms[0]
  const classroomId = String(selectedClassroom?.classroomId ?? '')
  const subjects = selectedClassroom?.programs || []
  const selectedSubject = subjects.find(item => String(item.id) === params.get('program')) || subjects[0]
  const subjectId = String(selectedSubject?.id ?? '')
  const [state, setState] = useState('loading')
  const [sessionRevision, setSessionRevision] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)
  const [content, setContent] = useState(null)
  const currentContent = content?.subjectId === subjectId && content.classroomId === classroomId && content.reloadKey === reloadKey ? content : null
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
      setContent({ subjectId, classroomId, reloadKey, topics: items, lessonsByTopic: Object.fromEntries(lessonEntries) })
    }).catch(() => {
      if (active) setContent({ subjectId, classroomId, reloadKey, failed: true })
    })
    return () => { active = false }
  }, [subjectId, classroomId, reloadKey])

  function selectClassroom(nextClassroomId) {
    setParams({ classroom: nextClassroomId }, { replace: true })
  }

  function retryCurriculum() {
    setState('loading')
    setSessionRevision(current => current + 1)
  }

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở chương trình học…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để học lại" description="Dùng tài khoản học sinh để mở chương trình học." returnTo="/curriculum" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho học sinh" description="Tài khoản hiện tại không có quyền mở khu vực học lại." />
  if (state === 'error') return <SystemPage variant="error" title="Chưa mở được chương trình học" description="Em có thể thử tải lại trang." retry={retryCurriculum} />

  const lessonCount = Object.values(lessonsByTopic).reduce((sum, items) => sum + items.length, 0)
  return <WorkspacePage className="student-curriculum-shell student-program-page" user={student} onLogout={() => setStudent(null)}>
    <section className="student-curriculum-hero">
      <h1>Học lại chương trình</h1>
      <p>Chọn lớp và chương trình, rồi mở bài em muốn ôn.</p>
    </section>
    {classrooms.length > 0 ? <>
      <section className="student-curriculum-toolbar">
        <Field label="Lớp học" name="curriculum-classroom" value={classroomId} onChange={event => selectClassroom(event.target.value)}>
            {classrooms.map(classroom => <option key={classroom.classroomId} value={classroom.classroomId}>{classroom.classroomName} · {classroom.schoolYear}</option>)}
        </Field>
        <Field label="Chương trình được giao" name="curriculum-program" value={subjectId} disabled={!subjects.length}
          onChange={event => setParams({ classroom: classroomId, program: event.target.value }, { replace: true })}>
            {!subjects.length && <option value="">Chưa có chương trình</option>}
            {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </Field>
        {currentContent && !currentContent.failed && <div className="student-curriculum-summary"><strong>{topics.length}</strong> chủ đề <span>·</span> <strong>{lessonCount}</strong> bài học</div>}
      </section>
      {subjects.length ? <>
        {!currentContent && <SystemState variant="loading" title="Đang tải các bài học…" />}
        {currentContent?.failed && <SystemState variant="error" title="Chưa tải được bài học"
          description="Em có thể thử tải lại danh sách bài học."
          actions={<button className="ui-button ui-button--primary" type="button" onClick={() => setReloadKey(current => current + 1)}>Thử tải lại</button>} />}
        {currentContent && !currentContent.failed && <>
        {!topics.length ? <section className="student-curriculum-empty"><h2>Chương trình chưa có chủ đề</h2><p>Thầy cô sẽ bổ sung nội dung học tập tại đây.</p></section> : <div className="student-curriculum-topics">
          {topics.map(topic => {
            const lessons = lessonsByTopic[topic.id] || []
            return <section className="student-curriculum-topic" key={topic.id}>
              <header><span className="student-curriculum-topic-icon"><Icon name="book" /></span><div><h2>{topic.name}</h2><p>{lessons.length} bài học</p></div></header>
              {lessons.length ? <ol>{lessons.map((lesson, lessonIndex) => <li key={lesson.id}>
                <span className="student-curriculum-lesson-number">{lessonIndex + 1}</span>
                <div className="student-curriculum-lesson-copy"><h3>{lesson.name}</h3><p>{lesson.learningContent ? 'Có nội dung ôn tập' : 'Nội dung ôn tập đang được cập nhật'}</p></div>
                <Link className="ui-button ui-button--primary" to={`/curriculum/lessons/${lesson.id}?${new URLSearchParams({ classroom: classroomId, program: subjectId })}`} aria-label={`Mở bài ${lesson.name}`}>Học bài</Link>
              </li>)}</ol> : <p className="student-curriculum-empty-topic">Chủ đề này chưa có bài học.</p>}
            </section>
          })}
        </div>}
        </>}
      </> : <section className="student-curriculum-empty"><h2>Lớp này chưa có chương trình được giao</h2><p>Giáo viên sẽ giao chương trình cho lớp {selectedClassroom?.classroomName}. Chương trình sẽ xuất hiện tại đây.</p><Link className="ui-button" to="/my-learning-path">Quay lại lộ trình của em</Link></section>}
    </> : <SystemState variant="empty" title="Em chưa có lớp học" description="Hãy nhờ thầy cô thêm em vào lớp để nhận chương trình học."
        actions={<Link className="ui-button" to="/my-learning-path">Về lộ trình của em</Link>} />}
  </WorkspacePage>
}
