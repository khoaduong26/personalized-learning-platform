import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import WorkspacePage from '../../../app/layouts/WorkspacePage'
import SystemPage from '../../../app/layouts/SystemPage'
import LessonCurriculumToc from '../components/LessonCurriculumToc'
import { getAcademicSession, getLesson } from '../services/academicApi'
import { getLearningPaths } from '../../learningpath/services/learningPathApi'
import { parseLearningSections } from '../utils/lessonContent'
import '../styles/academic-lesson.css'
import '../styles/student-curriculum.css'

export default function StudentLessonPage() {
  const { lessonId } = useParams()
  const [searchParams] = useSearchParams()
  const requestedStepId = searchParams.get('stepId')
  const backTo = requestedStepId ? '/my-learning-path' : '/curriculum'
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
    }).catch(error => { if (active) setState(error.status === 401 ? 'signed-out' : 'error') })
    return () => { active = false }
  }, [lessonId, requestedStepId])

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở bài học…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để mở bài học" description="Dùng tài khoản học sinh để tiếp tục." returnTo="/curriculum" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Em không có quyền xem bài này"
    backTo={backTo} backLabel={backLabel} />
  if (state === 'not-found') return <SystemPage variant="not-found" title="Không tìm thấy bài học" backTo={backTo} backLabel={backLabel} />
  if (state === 'error') return <SystemPage variant="error" title="Chưa tải được bài học" description="Em có thể thử tải lại trang." retry={() => window.location.reload()} backTo={backTo} backLabel={backLabel} />

  const sections = parseLearningSections(lesson.learningContent)
  return <WorkspacePage className="student-curriculum-shell" user={student} onLogout={() => setStudent(null)} backTo={backTo} backLabel={backLabel}>
    <div className="student-lesson-layout">
    <LessonCurriculumToc subjectId={lesson.subjectId} subjectName={lesson.subjectName} currentLessonId={lesson.id} lessonPathPrefix="/curriculum/lessons" />
    <article className="student-lesson-page">
      <nav className="student-lesson-breadcrumb" aria-label="Đường dẫn bài học"><Link to="/curriculum">Chương trình học</Link><span>›</span><span>{lesson.subjectName}</span><span>›</span><span>{lesson.topicName}</span></nav>
      <header className="student-lesson-heading"><p className="student-curriculum-kicker">BÀI HỌC</p><h1>{lesson.name}</h1>{lesson.description && <p>{lesson.description}</p>}</header>
      <LessonImages images={(lesson.images || []).filter(image => image.placement === 'BEFORE_CONTENT')} />
      {lesson.learningContent?.trim() ? <section className="student-lesson-content" aria-label="Nội dung ôn tập"><div className="student-lesson-sections">{sections.map((section, index) => <article className="student-lesson-content-section" key={`lesson-section-${index}`}><h2>{section.title}</h2><div>{section.content}</div></article>)}</div></section> : <section className="student-curriculum-empty student-lesson-missing"><h2>Nội dung ôn tập đang được cập nhật</h2><p>Bài học này chưa có phần kiến thức chi tiết. Em có thể xem các câu hỏi đã lưu hoặc quay lại chọn bài khác.</p></section>}
      <LessonImages images={(lesson.images || []).filter(image => image.placement === 'AFTER_CONTENT')} />
      <footer className="student-lesson-actions"><Link to="/curriculum">← Xem các bài học</Link>{exerciseStepId && <Link className="student-lesson-exercise-action" to={`/exercises/steps/${exerciseStepId}`}>Tiếp theo: làm bài tập →</Link>}<Link to="/my-learning-path">Lộ trình của em</Link></footer>
    </article>
    </div>
  </WorkspacePage>
}

function LessonImages({ images }) {
  if (!images.length) return null
  return <div className="student-lesson-images">{images.map((image, index) => <figure key={`${image.url}-${index}`} className={`is-${image.alignment.toLowerCase()} is-${image.displaySize.toLowerCase()}`}>
    <img src={image.url} alt={image.altText || image.caption || 'Hình minh họa bài học'} loading="lazy" />
    {image.caption && <figcaption>{image.caption}</figcaption>}
  </figure>)}</div>
}
