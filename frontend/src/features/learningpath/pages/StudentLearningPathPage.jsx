import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import WorkspacePage from '../../../app/layouts/WorkspacePage'
import SystemPage from '../../../app/layouts/SystemPage'
import Field from '../../../shared/components/ui/Field'
import SystemState from '../../../shared/components/ui/SystemState'
import { getLearningPaths, getMySession, getStudentClassrooms } from '../services/learningPathApi'
import { getStepExercises } from '../../exercises/services/exerciseApi'
import { groupStepsByTopic } from '../utils/groupStepsByTopic'
import '../styles/learningpath.css'

const stepLabels = { COMPLETED: 'Đã học xong', IN_PROGRESS: 'Đang học', LOCKED: 'Chưa mở' }

export default function StudentLearningPathPage() {
  const [student, setStudent] = useState(null)
  const [paths, setPaths] = useState([])
  const [classrooms, setClassrooms] = useState([])
  const [exercisesByStep, setExercisesByStep] = useState({})
  const [selectedClassroomId, setSelectedClassroomId] = useState('')
  const [state, setState] = useState('loading')
  const [revision, setRevision] = useState(0)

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
          setSelectedClassroomId(String(current?.classroomId ?? memberships[0]?.id ?? ''))
          setState('ready')
          const accessibleSteps = (result.find(path => path.status === 'ACTIVE')?.steps || [])
            .filter(step => step.status === 'IN_PROGRESS')
          Promise.all(accessibleSteps.map(async step => [step.id, await getStepExercises(step.id).catch(() => [])]))
            .then(entries => { if (active) setExercisesByStep(Object.fromEntries(entries)) })
        }
      }
      catch { if (active) setState('error') }
    }).catch(error => {
      if (active) setState(error.status === 401 ? 'signed-out' : 'error')
    })
    return () => { active = false }
  }, [revision])

  function retry() {
    setState('loading')
    setRevision(value => value + 1)
  }

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở lộ trình học tập…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để xem lộ trình" description="Dùng tài khoản học sinh để xem em cần học gì." returnTo="/my-learning-path" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho học sinh" description="Hãy dùng tài khoản học sinh để mở lộ trình của em." />
  if (state === 'error' && !student) return <SystemPage variant="error" title="Chưa tải được lộ trình" description="Em có thể thử tải lại ngay tại đây." retry={retry} />

  const classPaths = selectedClassroomId ? paths.filter(path => String(path.classroomId) === selectedClassroomId) : paths
  const currentPath = classPaths.find(path => path.status === 'ACTIVE')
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
    {state === 'error' && <div className="ui-card student-learning-card">
      <SystemState variant="error" title="Chưa tải được lộ trình" description="Em có thể thử tải lại ngay tại đây."
        actions={<button className="ui-button ui-button--primary" type="button" onClick={retry}>Thử tải lại</button>} />
    </div>}
    {currentPath && <section className="ui-card student-learning-card" aria-labelledby="student-progress-title">
      <h2 id="student-progress-title">Em đã học xong {currentPath.progress.completed} trên {currentPath.progress.total} bước</h2>
      <div className="learning-path-progress student-progress" role="progressbar" aria-labelledby="student-progress-title" aria-valuenow={currentPath.progress.percentage}>
        <span style={{ width: `${currentPath.progress.percentage}%` }} />
      </div>
      <div className="student-learning-topics" aria-label="Các chủ đề cần học lại">
        {topicGroups.map((group, index) => <details className="student-learning-topic" key={group.id}
          open={group.steps.some(step => step.status === 'IN_PROGRESS') || (!currentPath.steps.some(step => step.status === 'IN_PROGRESS') && index === 0)}>
          <summary><span>{group.name}</span><small>{group.steps.length} bài cần ôn</small></summary>
          <ol className="student-learning-steps">
        {group.steps.map(step => (
          <li key={step.id} className={`step-${step.status.toLowerCase()}`} aria-current={step.status === 'IN_PROGRESS' ? 'step' : undefined}>
            <span className="student-step-marker" aria-hidden="true">{step.status === 'COMPLETED' ? '✓' : step.order}</span>
            <article>
              <div className="student-step-heading">
                <div>
                  <span className="ui-badge" data-tone={step.status === 'COMPLETED' ? 'success' : undefined}>{stepLabels[step.status] ?? stepLabels.LOCKED}</span>
                  <h3>{step.lessonName}</h3>
                </div>
              </div>
              {step.lessonDescription && <p>{step.lessonDescription}</p>}
              {step.status === 'LOCKED' && <p>Bài luyện tập mở sau khi em học xong bước trước. Em vẫn có thể xem nội dung để ôn bài.</p>}
              {step.lessonId && <div className="student-step-actions">
                <Link className="ui-button" to={`/curriculum/lessons/${step.lessonId}?stepId=${step.id}`}>Xem bài học chi tiết</Link>
              </div>}
              {step.status === 'IN_PROGRESS' && <>
                <p>Mục tiêu của bài này là đạt {step.targetScore}%.</p>
                <p>Hoàn thành bước sau khi nộp bài luyện tập và đạt mục tiêu.</p>
                <div className="student-step-actions">
                  <Link className="ui-button ui-button--primary" to={`/exercises/steps/${step.id}`}>Mở bài luyện tập</Link>
                </div>
                {(exercisesByStep[step.id] || []).length > 0 && <section className="student-step-exercises" aria-label="Bài tập đã tạo cho bài học này">
                  <h4>Bài tập đã tạo <span>({exercisesByStep[step.id].length})</span></h4>
                  <ol>{exercisesByStep[step.id].map((exercise, index) => <li key={exercise.id}><span>{index + 1}.</span><p>{exercise.content}</p></li>)}</ol>
                </section>}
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
