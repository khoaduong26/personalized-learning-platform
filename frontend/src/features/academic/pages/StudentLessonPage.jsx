import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import WorkspacePage from '../../../app/layouts/WorkspacePage'
import SystemPage from '../../../app/layouts/SystemPage'
import LessonCurriculumToc from '../components/LessonCurriculumToc'
import LessonReading from '../components/LessonReading'
import { getAcademicSession, getLesson } from '../services/academicApi'
import { getLearningPaths } from '../../learningpath/services/learningPathApi'
import '../styles/academic-lesson.css'
import '../styles/student-curriculum.css'

export default function StudentLessonPage() {
  const { lessonId } = useParams()
  const [searchParams] = useSearchParams()
  const requestedStepId = searchParams.get('stepId')
  const curriculumParams = new URLSearchParams()
  for (const name of ['classroom', 'program']) {
    const value = searchParams.get(name)
    if (value && /^\d+$/.test(value)) curriculumParams.set(name, value)
  }
  const curriculumQuery = curriculumParams.size ? `?${curriculumParams}` : ''
  return <StudentLesson key={`${lessonId}:${requestedStepId ?? ''}`} lessonId={lessonId} requestedStepId={requestedStepId}
    curriculumQuery={curriculumQuery} />
}

function StudentLesson({ lessonId, requestedStepId, curriculumQuery }) {
  const curriculumUrl = `/curriculum${curriculumQuery}`
  const backTo = requestedStepId ? '/my-learning-path' : curriculumUrl
  const backLabel = requestedStepId ? 'Về lộ trình của em' : 'Về chương trình học'
  const [student, setStudent] = useState(null)
  const [lesson, setLesson] = useState(null)
  const [exerciseStepId, setExerciseStepId] = useState(null)
  const [state, setState] = useState('loading')

  useEffect(() => {
    document.title = 'Bài học · EduLearn'
    let active = true
    getAcademicSession().then(async session => {
      if (!active) return
      if (session.role !== 'STUDENT') { setState('forbidden'); return }
      setStudent(session)
      try {
        const item = await getLesson(lessonId)
        let activeStepId = null
        if (requestedStepId) {
          const paths = await getLearningPaths(session.id).catch(() => [])
          const step = paths.filter(path => path.status === 'ACTIVE').flatMap(path => path.steps)
            .find(candidate => String(candidate.id) === requestedStepId
              && String(candidate.lessonId) === String(item.id)
              && candidate.status === 'IN_PROGRESS')
          activeStepId = step?.id ?? null
        }
        if (active) { setLesson(item); setExerciseStepId(activeStepId); document.title = `${item.name} · EduLearn`; setState('ready') }
      } catch (error) {
        if (active) setState(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : error.status === 404 ? 'not-found' : 'error')
      }
    }).catch(error => { if (active) setState(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : 'error') })
    return () => { active = false }
  }, [lessonId, requestedStepId])

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở bài học…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để mở bài học" description="Dùng tài khoản học sinh để tiếp tục." returnTo="/curriculum" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Em không có quyền xem bài này"
    backTo={backTo} backLabel={backLabel} />
  if (state === 'not-found') return <SystemPage variant="not-found" title="Không tìm thấy bài học" backTo={backTo} backLabel={backLabel} />
  if (state === 'error') return <SystemPage variant="error" title="Chưa tải được bài học" description="Em có thể thử tải lại trang." retry={() => window.location.reload()} backTo={backTo} backLabel={backLabel} />

  return <WorkspacePage className="student-curriculum-shell" user={student} onLogout={() => setStudent(null)} backTo={backTo} backLabel={backLabel}>
    <article className="student-lesson-reader">
      <header className="student-lesson-heading">
        <nav className="student-lesson-breadcrumb" aria-label="Đường dẫn bài học">
          <Link to={curriculumUrl}>Chương trình học</Link><span aria-hidden="true">›</span><span>{lesson.topicName}</span>
        </nav>
        <h1>{lesson.name}</h1>
        {lesson.description && <p>{lesson.description}</p>}
        <a className="ui-button student-lesson-jump" href="#student-lesson-content">Đến nội dung bài học</a>
      </header>
      <div className="student-lesson-layout">
        <LessonCurriculumToc subjectId={lesson.subjectId} subjectName={lesson.subjectName} currentLessonId={lesson.id}
          lessonPathPrefix="/curriculum/lessons" lessonQuery={curriculumQuery} />
        <div id="student-lesson-content" className="student-lesson-page" tabIndex={-1}>
          <LessonReading lesson={lesson} emptyTitle="Nội dung ôn tập đang được cập nhật"
            emptyDescription="Em có thể quay lại chương trình và chọn bài khác để ôn." />
          <footer className="student-lesson-actions">
            <Link className="ui-button" to={curriculumUrl}>Xem các bài học</Link>
            {exerciseStepId && <Link className="ui-button ui-button--primary" to={`/exercises/steps/${exerciseStepId}`}>Làm bài luyện tập</Link>}
          </footer>
        </div>
      </div>
    </article>
  </WorkspacePage>
}
