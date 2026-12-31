import { useEffect, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import LessonCurriculumToc from '../components/LessonCurriculumToc'
import LessonReading from '../components/LessonReading'
import { getAcademicSession, getLesson } from '../services/academicApi'
import { getLearningPaths } from '../../learningpath/services/learningPathApi'
import { getStepExercises } from '../../exercises/services/exerciseApi'
import '../styles/academic-lesson.css'
import '../styles/student-curriculum.css'

export default function StudentLessonPage({ WorkspacePage, SystemPage }) {
  const { lessonId } = useParams()
  const [searchParams] = useSearchParams()
  const stepId = searchParams.get('stepId')
  const requestedStepId = /^[1-9]\d*$/.test(stepId || '') ? stepId : null
  const curriculumParams = new URLSearchParams()
  for (const name of ['classroom', 'program']) {
    const value = searchParams.get(name)
    if (value && /^[1-9]\d*$/.test(value)) curriculumParams.set(name, value)
  }
  const curriculumQuery = curriculumParams.size ? `?${curriculumParams}` : ''
  return <StudentLesson WorkspacePage={WorkspacePage} SystemPage={SystemPage} key={`${lessonId}:${requestedStepId ?? ''}`} lessonId={lessonId} requestedStepId={requestedStepId}
    curriculumQuery={curriculumQuery} />
}

function StudentLesson({ lessonId, requestedStepId, curriculumQuery, WorkspacePage, SystemPage }) {
  const { pathname, search } = useLocation()
  const curriculumUrl = `/curriculum${curriculumQuery}`
  const backTo = requestedStepId ? '/my-learning-path' : curriculumUrl
  const backLabel = requestedStepId ? 'Về lộ trình của em' : 'Về chương trình học'
  const [student, setStudent] = useState(null)
  const [lesson, setLesson] = useState(null)
  const [pathSteps, setPathSteps] = useState([])
  const [exerciseStepId, setExerciseStepId] = useState(null)
  const [practiceState, setPracticeState] = useState(requestedStepId ? 'loading' : 'unavailable')
  const [practiceRevision, setPracticeRevision] = useState(0)
  const [state, setState] = useState('loading')

  useEffect(() => {
    document.title = 'Bài học · EduLearn'
    let active = true
    getAcademicSession().then(async session => {
      if (!active) return
      if (session.role !== 'STUDENT') { setState('forbidden'); return }
      setStudent(session)
      try {
        const item = await getLesson(lessonId, requestedStepId)
        if (active) { setLesson(item); document.title = `${item.name} · EduLearn`; setState('ready') }
      } catch (error) {
        if (active) setState(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : error.status === 404 ? 'not-found' : 'error')
      }
    }).catch(error => { if (active) setState(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : 'error') })
    return () => { active = false }
  }, [lessonId, requestedStepId])

  useEffect(() => {
    if (!student || !lesson || !requestedStepId) return
    let active = true
    getLearningPaths(student.id).then(async paths => {
      const matches = step => String(step.id) === requestedStepId && String(step.lessonId) === String(lesson.id)
      const path = paths.find(item => item.steps.some(matches))
      const step = path?.steps.find(matches)
      if (!active) return
      setPathSteps(path?.steps ?? [])
      if (path?.status !== 'ACTIVE' || step?.status !== 'IN_PROGRESS') {
        setPracticeState('unavailable')
        return
      }
      const exercises = await getStepExercises(step.id)
      if (!active) return
      setExerciseStepId(step.id)
      setPracticeState(exercises.length ? 'ready' : 'empty')
    }).catch(() => { if (active) setPracticeState('error') })
    return () => { active = false }
  }, [student, lesson, requestedStepId, practiceRevision])

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở bài học…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để mở bài học" description="Dùng tài khoản học sinh để tiếp tục." returnTo={`${pathname}${search}`} />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Em không có quyền xem bài này"
    backTo={backTo} backLabel={backLabel} />
  if (state === 'not-found') return <SystemPage variant="not-found" title="Không tìm thấy bài học" backTo={backTo} backLabel={backLabel} />
  if (state === 'error') return <SystemPage variant="error" title="Chưa tải được bài học" description="Em có thể thử tải lại trang." retry={() => window.location.reload()} backTo={backTo} backLabel={backLabel} />

  return <WorkspacePage className="student-curriculum-shell" user={student} onLogout={() => setStudent(null)} backTo={backTo} backLabel={backLabel}>
    <article className="student-lesson-reader">
      <header className="student-lesson-heading">
        <nav className="student-lesson-breadcrumb" aria-label="Đường dẫn bài học">
          <Link to={backTo} replace>{requestedStepId ? 'Lộ trình của em' : 'Chương trình học'}</Link><span aria-hidden="true">›</span><span>{lesson.topicName}</span>
        </nav>
        <h1>{lesson.name}</h1>
        {lesson.subjectName && <p className="student-lesson-source">Chương trình: {lesson.subjectName}</p>}
        {lesson.description && <p>{lesson.description}</p>}
        <a className="ui-button student-lesson-jump" href="#student-lesson-content">Đến nội dung bài học</a>
      </header>
      <div className="student-lesson-layout">
        {requestedStepId ? <nav className="academic-lesson-toc" aria-label="Mục lục lộ trình">
          <h2>Mục lục lộ trình</h2>
          {pathSteps.length > 0 ? <ol className="academic-lesson-toc-topics">{pathSteps.map(step => <li key={step.id}>
            <Link className="academic-lesson-toc-lesson" to={`/curriculum/lessons/${step.lessonId}?stepId=${step.id}`}
              aria-current={String(step.id) === requestedStepId ? 'page' : undefined}>{step.lessonName}</Link>
          </li>)}</ol> : <Link className="academic-lesson-toc-lesson" to={backTo} replace>Về lộ trình của em</Link>}
        </nav> : <LessonCurriculumToc subjectId={lesson.subjectId} subjectName={lesson.subjectName} currentLessonId={lesson.id}
          lessonPathPrefix="/curriculum/lessons" lessonQuery={curriculumQuery} />}
        <div id="student-lesson-content" className="student-lesson-page" tabIndex={-1}>
          <LessonReading lesson={lesson} emptyTitle="Nội dung ôn tập đang được cập nhật"
            emptyDescription="Em có thể quay lại chương trình và chọn bài khác để ôn." />
          {!lesson.activities?.length && <section className="student-lesson-activity-empty" aria-label="Hoạt động tương tác">
            <h2>Hoạt động tương tác</h2>
            <p>Bài học này hiện chưa có hoạt động tương tác để em thử sức.</p>
          </section>}
          <footer className="student-lesson-actions">
            <Link className="ui-button" to={backTo} replace>{requestedStepId ? 'Về lộ trình của em' : 'Xem các bài học'}</Link>
            {practiceState === 'ready' && <Link className="ui-button ui-button--primary" to={`/exercises/steps/${exerciseStepId}`}>Làm bài luyện tập</Link>}
            {requestedStepId && practiceState === 'loading' && <p role="status">Đang xem bài luyện tập của bước này…</p>}
            {requestedStepId && practiceState === 'empty' && <p>Thầy cô chưa giao bài luyện tập cho bước này. Em có thể xem lại bài học.</p>}
            {requestedStepId && practiceState === 'unavailable' && <p>Bài luyện tập chỉ mở khi em đến bước đang học.</p>}
            {practiceState === 'error' && <div><p role="alert">Chưa xem được bài luyện tập. Em có thể thử lại.</p>
              <button type="button" className="ui-button" onClick={() => { setPracticeState('loading'); setPracticeRevision(value => value + 1) }}>Thử lại</button></div>}
          </footer>
        </div>
      </div>
    </article>
  </WorkspacePage>
}
