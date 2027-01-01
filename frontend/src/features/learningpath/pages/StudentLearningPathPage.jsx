import { masteryDefaults } from '../../../shared/utils/mastery'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Field from '../../../shared/components/ui/Field'
import SystemState from '../../../shared/components/ui/SystemState'
import { getLearningPaths, getMySession, getStudentClassrooms } from '../services/learningPathApi'
import { getStepExercises } from '../../exercises/services/exerciseApi'
import { getLesson } from '../../academic/services/academicApi'
import LessonActivities from '../../academic/components/LessonActivities'
import { groupStepsByTopic } from '../utils/groupStepsByTopic'
import '../styles/learningpath.css'

const stepLabels = { COMPLETED: 'Đã học xong', IN_PROGRESS: 'Đang học', LOCKED: 'Chưa mở' }

export default function StudentLearningPathPage({ WorkspacePage, SystemPage }) {
  const [params] = useSearchParams()
  const [student, setStudent] = useState(null)
  const [paths, setPaths] = useState([])
  const [classrooms, setClassrooms] = useState([])
  const [exercisesByStep, setExercisesByStep] = useState({})
  const [selectedClassroomId, setSelectedClassroomId] = useState(params.get('classroomId') || '')
  const [state, setState] = useState('loading')
  const [revision, setRevision] = useState(0)
  const [exerciseRevision, setExerciseRevision] = useState(0)

  useEffect(() => {
    document.title = 'Lộ trình của em · EduLearn'
    let active = true
    getMySession().then(async session => {
      if (!active) return
      if (session.role !== 'STUDENT') { setState('forbidden'); return }
      setStudent(session)
      try {
        const [result, memberships] = await Promise.all([
          getLearningPaths(session.id), getStudentClassrooms(session.id),
        ])
        if (active) {
          setPaths(result)
          setClassrooms(memberships)
          const current = result.find(path => path.status === 'ACTIVE')
          setSelectedClassroomId(previous => memberships.some(item => String(item.id) === previous)
            ? previous : String(current?.classroomId ?? memberships[0]?.id ?? ''))
          setState('ready')
        }
      }
      catch { if (active) setState('error') }
    }).catch(error => {
      if (active) setState(error.status === 401 ? 'signed-out' : 'error')
    })
    return () => { active = false }
  }, [revision])

  const classPaths = selectedClassroomId ? paths.filter(path => String(path.classroomId) === selectedClassroomId) : paths
  const currentPath = classPaths.find(path => path.status === 'ACTIVE')
  const nextStep = currentPath?.steps.find(step => step.status === 'IN_PROGRESS')
  const nextStepId = nextStep?.id
  useEffect(() => {
    if (!nextStepId) return
    let active = true
    getStepExercises(nextStepId)
      .then(items => { if (active) setExercisesByStep(previous => ({ ...previous, [nextStepId]: { items } })) })
      .catch(() => { if (active) setExercisesByStep(previous => ({ ...previous, [nextStepId]: { error: true } })) })
    return () => { active = false }
  }, [nextStepId, revision, exerciseRevision])

  function retry() {
    setState('loading')
    setRevision(value => value + 1)
  }

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở lộ trình học tập…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để xem lộ trình" description="Dùng tài khoản học sinh để xem em cần học gì." returnTo="/my-learning-path" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho học sinh" description="Hãy dùng tài khoản học sinh để mở lộ trình của em." />
  if (state === 'error' && !student) return <SystemPage variant="error" title="Chưa tải được lộ trình" description="Em có thể thử tải lại ngay tại đây." retry={retry} />

  const completedPath = classPaths.some(path => path.status === 'COMPLETED')
  const topicGroups = groupStepsByTopic(currentPath?.steps)
  const selectedClassroom = classrooms.find(item => String(item.id) === selectedClassroomId)
  return <WorkspacePage className="student-learning-shell" user={student} onLogout={() => setStudent(null)}>
    <section className="student-learning-hero"><h1>Lộ trình của em</h1><p>Xem bước đang học và mở bài luyện tập của em.</p></section>
    {classrooms.length > 0 && <div className="student-learning-class-picker">
      <Field label="Lớp học" name="learning-path-classroom" aria-label="Chọn lớp xem lộ trình"
        value={selectedClassroomId} onChange={event => setSelectedClassroomId(event.target.value)}>
        {classrooms.map(classroom => <option key={classroom.id} value={classroom.id}>{classroom.name} · {classroom.schoolYear}</option>)}
      </Field>
    </div>}
    {selectedClassroom && <p className="student-learning-class-context">Lộ trình của lớp <strong>{selectedClassroom.name}</strong></p>}
    {nextStep && <section className="student-next-step" aria-labelledby="student-next-title">
      <div><p>Bước đang học</p><h2 id="student-next-title">{nextStep.lessonName}</h2>
        {nextStep.targetScore != null && <p>Mục tiêu luyện tập {nextStep.targetScore}%</p>}
      </div>
      {nextStep.lessonId && <Link className="ui-button ui-button--primary" to={`/curriculum/lessons/${nextStep.lessonId}?stepId=${nextStep.id}`}>Mở bài học</Link>}
    </section>}
    {state === 'error' && <div className="ui-card student-learning-card">
      <SystemState variant="error" title="Chưa tải được lộ trình" description="Em có thể thử tải lại ngay tại đây."
        actions={<button className="ui-button ui-button--primary" type="button" onClick={retry}>Thử tải lại</button>} />
    </div>}
    {currentPath && <section className="ui-card student-learning-card" aria-labelledby="student-progress-title">
      <h2 id="student-progress-title">Em đã học xong {currentPath.progress.completed} trên {currentPath.progress.total} bước</h2>
      <div className="learning-path-progress student-progress" role="progressbar" aria-labelledby="student-progress-title" aria-valuenow={currentPath.progress.percentage}>
        <span style={{ width: `${currentPath.progress.percentage}%` }} />
      </div>
      <p>Các bước dưới đây được xếp theo thứ tự ôn tập của em.</p>
      <div className="student-learning-topics" aria-label="Các chủ đề cần học lại">
        {topicGroups.map((group, index) => <details className="student-learning-topic" key={group.id}
          open={group.steps.some(step => step.status === 'IN_PROGRESS') || (!currentPath.steps.some(step => step.status === 'IN_PROGRESS') && index === 0)}>
          <summary><span>{group.name}</span><small>{group.steps.length} bài cần ôn</small></summary>
          <ol className="student-learning-steps">
        {group.steps.map(step => (
          <li key={step.id} id={`learning-step-${step.id}`} tabIndex={-1} className={`step-${step.status.toLowerCase()}`} aria-current={step.status === 'IN_PROGRESS' ? 'step' : undefined}>
            <span className="student-step-marker" aria-hidden="true">{step.status === 'COMPLETED' ? '✓' : step.order}</span>
            <article>
              <div className="student-step-heading">
                <div>
                  <span className="student-step-order">Bước {step.order}</span>
                  <span className="ui-badge" data-tone={step.status === 'COMPLETED' ? 'success' : undefined}>{stepLabels[step.status] ?? stepLabels.LOCKED}</span>
                  <h3>{step.lessonName}</h3>
                </div>
              </div>
              {step.lessonDescription && <p>{step.lessonDescription}</p>}
              {step.status === 'LOCKED' && <p>Bài luyện tập mở sau khi em học xong bước trước. Em vẫn có thể xem nội dung để ôn bài.</p>}
              {step.lessonId && <div className="student-step-actions">
                <Link className="ui-button" to={`/curriculum/lessons/${step.lessonId}?stepId=${step.id}`}>Mở bài học</Link>
              </div>}
              {step.status === 'IN_PROGRESS' && <>
                {step.lessonId && <StepActivities key={step.id} lessonId={step.lessonId} stepId={step.id} />}
                {step.targetScore != null && <p>Mục tiêu của bài này là đạt {step.targetScore}%.</p>}
                <p>Để xác nhận, em cần ít nhất {step.minValidAttempts ?? masteryDefaults.minValidAttempts} lượt đánh giá và trả lời {step.minDistinctQuestions ?? masteryDefaults.minDistinctQuestions} câu khác nhau trong bài học này.</p>
                {exercisesByStep[step.id]?.items?.length === 0 && <p>Thầy cô chưa giao bài luyện tập cho bước này. Em có thể xem lại bài học.</p>}
                {!exercisesByStep[step.id] && <p role="status">Đang xem bài luyện tập…</p>}
                {exercisesByStep[step.id]?.error && <p role="alert">Chưa xem được bài luyện tập.</p>}
                <div className="student-step-actions">
                  {exercisesByStep[step.id]?.items?.length > 0 && <Link className="ui-button ui-button--primary" to={`/exercises/steps/${step.id}`}>Mở bài luyện tập</Link>}
                  {exercisesByStep[step.id]?.error && <button className="ui-button" type="button" onClick={() => {
                    setExercisesByStep(previous => ({ ...previous, [step.id]: null }))
                    setExerciseRevision(value => value + 1)
                  }}>Thử lại</button>}
                </div>
              </>}
            </article>
          </li>
        ))}
          </ol>
        </details>)}
      </div>
    </section>}
    {state === 'ready' && !currentPath && <div className="ui-card student-learning-card">
      <SystemState variant="empty" title={completedPath ? 'Em đã hoàn thành lộ trình!' : 'Em chưa có lộ trình học'}
        description={completedPath ? 'Em có thể xem bài kiểm tra thầy cô đã giao.' : selectedClassroom
          ? `Khi thầy cô tạo lộ trình cho lớp ${selectedClassroom.name}, các bước học của em sẽ hiện ở đây.`
          : 'Lộ trình sẽ xuất hiện sau khi thầy cô thêm em vào lớp và giao bài ôn tập.'}
        actions={<Link className="ui-button ui-button--primary" to="/assessments">Xem bài kiểm tra</Link>} />
    </div>}
  </WorkspacePage>
}

function StepActivities({ lessonId, stepId }) {
  const [state, setState] = useState({ status: 'loading', activities: [] })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    getLesson(lessonId, stepId).then(lesson => {
      if (active) setState({ status: 'ready', activities: lesson.activities || [] })
    }).catch(() => { if (active) setState({ status: 'error', activities: [] }) })
    return () => { active = false }
  }, [lessonId, stepId, revision])
  if (state.status === 'loading') return <p role="status">Đang tải hoạt động tương tác…</p>
  if (state.status === 'error') return <div><p role="alert">Chưa tải được hoạt động tương tác.</p>
    <button type="button" className="ui-button" onClick={() => { setState({ status: 'loading', activities: [] }); setRevision(value => value + 1) }}>Thử lại</button></div>
  if (!state.activities.length) return <p>Bài học này chưa có hoạt động tương tác.</p>
  return <div className="student-step-activities"><LessonActivities activities={state.activities} /></div>
}
