import { masteryDefaults } from '../../../shared/utils/mastery'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteLearningPath, generateLearningPath, getLearningPaths } from '../services/learningPathApi'
import { createManualStepExercise, generateStepExercise, getStepExercises } from '../../exercises/services/exerciseApi'
import ManualExerciseForm from './ManualExerciseForm'
import { groupStepsByTopic } from '../utils/groupStepsByTopic'
import '../styles/learningpath.css'

export default function LearningPathPanel({ students, classroomId, classroomName }) {
  const [studentId, setStudentId] = useState('')
  const [paths, setPaths] = useState([])
  const [state, setState] = useState('idle')
  const [message, setMessage] = useState('')
  const [loadedStudentId, setLoadedStudentId] = useState('')
  const [loadedClassroomId, setLoadedClassroomId] = useState(null)
  const [generatingStepId, setGeneratingStepId] = useState(null)
  const [generatedExercise, setGeneratedExercise] = useState(null)
  const [generationError, setGenerationError] = useState('')
  const [failedStepId, setFailedStepId] = useState(null)
  const [manualStepId, setManualStepId] = useState(null)
  const [savingManualStepId, setSavingManualStepId] = useState(null)
  const [manualExerciseNotice, setManualExerciseNotice] = useState('')
  const [manualExerciseError, setManualExerciseError] = useState('')
  const [exercisesByStep, setExercisesByStep] = useState({})
  const [deletingPathId, setDeletingPathId] = useState(null)
  const [revision, setRevision] = useState(0)

  const selectedStudentId = students.some(student => String(student.id) === studentId)
    ? studentId
    : String(students[0]?.id ?? '')

  useEffect(() => {
    if (!selectedStudentId) return
    let active = true
    getLearningPaths(selectedStudentId, classroomId)
      .then(async result => {
        const currentPath = result.find(path => path.status === 'ACTIVE')
        const exerciseEntries = await Promise.all((currentPath?.steps || []).map(async step => [step.id, await getStepExercises(step.id).catch(() => [])]))
        if (active) {
          setPaths(result)
          setExercisesByStep(Object.fromEntries(exerciseEntries))
          setMessage('')
          setState('ready')
          setLoadedStudentId(selectedStudentId)
          setLoadedClassroomId(classroomId)
        }
      })
      .catch(error => { if (active) { setMessage(error.message); setState('error'); setLoadedStudentId(selectedStudentId); setLoadedClassroomId(classroomId) } })
    return () => { active = false }
  }, [selectedStudentId, classroomId, revision])

  const createPath = async () => {
    setState('saving'); setMessage('')
    try {
      const created = await generateLearningPath(selectedStudentId, classroomId)
      const unchanged = paths.some(path => path.status === 'ACTIVE' && String(path.id) === String(created.id))
      setPaths(current => current.some(path => String(path.id) === String(created.id))
        ? current.map(path => String(path.id) === String(created.id) ? created : path)
        : [created, ...current.map(path => path.status === 'ACTIVE' ? { ...path, status: 'ARCHIVED' } : path)])
      if (!unchanged) setExercisesByStep(Object.fromEntries(created.steps.map(step => [step.id, []])))
      setMessage(unchanged
        ? 'Lộ trình không thay đổi; không tạo phiên bản mới.'
        : 'Đã tạo lộ trình mới từ các kiến thức cần củng cố.')
      setState('ready')
    } catch (error) { setMessage(error.message); setState('error') }
  }

  const createExercise = async step => {
    setGeneratingStepId(step.id)
    setGeneratedExercise(null)
    setGenerationError('')
    setFailedStepId(null)
    try {
      const result = await generateStepExercise(step.id)
      setGeneratedExercise({ stepId: step.id, ...result })
      const questions = await getStepExercises(step.id)
      setExercisesByStep(current => ({ ...current, [step.id]: questions }))
    } catch (error) {
      setGenerationError(error.message)
      setFailedStepId(step.id)
      setManualStepId(step.id)
    } finally {
      setGeneratingStepId(null)
    }
  }

  const saveManualExercise = async (step, body) => {
    setSavingManualStepId(step.id)
    setManualExerciseError('')
    setManualExerciseNotice('')
    try {
      await createManualStepExercise(step.id, body)
      const questions = await getStepExercises(step.id)
      setExercisesByStep(current => ({ ...current, [step.id]: questions }))
      setManualExerciseNotice(`Đã lưu bài tập cho “${step.lessonName}”; học sinh có thể mở làm ngay.`)
      setGenerationError('')
      setFailedStepId(null)
      setManualStepId(null)
    } catch (error) {
      setManualExerciseError(error.message)
    } finally {
      setSavingManualStepId(null)
    }
  }

  const removePath = async path => {
    if (!window.confirm(`Xóa lộ trình phiên bản ${path.version} của ${selected?.fullName || 'học sinh này'} khỏi danh sách? Học sinh sẽ không còn thấy lộ trình này; lịch sử bài làm và kết quả vẫn được giữ.`)) return
    setDeletingPathId(path.id)
    setMessage('')
    try {
      await deleteLearningPath(selectedStudentId, path.id)
      const refreshed = await getLearningPaths(selectedStudentId, classroomId)
      setPaths(refreshed)
      setState('ready')
      setMessage('Đã xóa lộ trình khỏi danh sách. Lịch sử bài làm và kết quả vẫn được giữ.')
    } catch (error) {
      setMessage(error.message)
      setState('error')
    } finally {
      setDeletingPathId(null)
    }
  }

  const selected = students.find(student => String(student.id) === selectedStudentId)
  const isLoading = Boolean(selectedStudentId) && (loadedStudentId !== selectedStudentId || loadedClassroomId !== classroomId)
  const visiblePaths = loadedStudentId === selectedStudentId && loadedClassroomId === classroomId ? paths : []
  const activePath = visiblePaths.find(path => path.status === 'ACTIVE')

  return <section className="learning-path-panel" aria-labelledby="learning-path-title">
    <div className="learning-path-heading">
      <div><h3 id="learning-path-title">Kế hoạch củng cố</h3><p>Các bước ôn tập của lớp {classroomName} được xếp theo mức độ ưu tiên của kiến thức cần củng cố.</p></div>
      <div className="learning-path-student-tools">
        <label>Chọn học sinh<select aria-label="Chọn học sinh xem lộ trình" value={selectedStudentId} onChange={event => { setStudentId(event.target.value); setPaths([]); setGeneratedExercise(null); setGenerationError(''); setFailedStepId(null); setManualStepId(null); setManualExerciseNotice(''); setManualExerciseError('') }}>
          {students.map(student => <option key={student.id} value={student.id}>{student.fullName}</option>)}
        </select></label>
        {selectedStudentId && <Link className="learning-path-results-link"
          to={`/assessments?classroomId=${classroomId}&studentId=${selectedStudentId}`}>
          Xem kết quả kiểm tra <span aria-hidden="true">→</span>
        </Link>}
      </div>
    </div>
    {!students.length ? <p className="learning-path-empty">Thêm học sinh vào lớp để tạo lộ trình cá nhân.</p>
      : isLoading ? <p className="learning-path-empty" role="status">Đang tải lộ trình của {selected?.fullName}…</p>
        : <>
          {message && <p className={state === 'error' ? 'learning-path-error' : 'learning-path-message'} role={state === 'error' ? 'alert' : 'status'}>{message}</p>}
          {state === 'error' && <button type="button" className="ui-button" onClick={() => { setLoadedStudentId(''); setRevision(value => value + 1) }}>Thử tải lại lộ trình</button>}
          <div className="learning-path-toolbar"><p>{activePath ? `Phiên bản ${activePath.version} · ${activePath.progress?.percentage ?? 0}% hoàn thành` : 'Chưa có lộ trình đang học.'}</p><button type="button" disabled={state === 'saving'} onClick={createPath}>{state === 'saving' ? 'Đang tạo lộ trình…' : 'Tạo lộ trình từ khoảng trống'}</button></div>
          {state === 'saving' && <p className="learning-path-message" role="status">Backend đang sắp xếp theo mức độ ưu tiên; AI chỉ đề xuất thứ tự khi khả dụng.</p>}
          {activePath ? <PathSummary path={activePath} exercisesByStep={exercisesByStep} onDelete={removePath} deletingPathId={deletingPathId} onGenerate={createExercise} generatingStepId={generatingStepId}
            failedStepId={failedStepId} manualStepId={manualStepId} onToggleManual={stepId => { setManualExerciseError(''); setManualStepId(current => current === stepId ? null : stepId) }}
            onCreateManual={saveManualExercise} savingManualStepId={savingManualStepId} manualExerciseError={manualExerciseError} />
            : <p className="learning-path-empty">Tạo lộ trình để sắp xếp các kiến thức cần ôn theo thứ tự ưu tiên.</p>}
          {generatingStepId !== null && <p className="learning-path-message" role="status">AI đang soạn bài tập. Nội dung sẽ được lưu ở trạng thái chờ thầy cô duyệt.</p>}
          {generationError && <p className="learning-path-error" role="alert">AI chưa tạo được bài tập: {generationError} Thầy cô có thể soạn thủ công ngay tại bước học.</p>}
          {generatedExercise && <div className="learning-path-ai-result" role="status">
            <div><strong>{generatedExercise.demo ? 'Bài minh họa' : `Đã gọi ${generatedExercise.provider}`}</strong><span>{generatedExercise.notice}</span></div>
            <p>{generatedExercise.question.content}</p>
            <Link to="/exercises/review">Mở hàng chờ duyệt</Link>
          </div>}
          {manualExerciseNotice && <p className="learning-path-message" role="status">{manualExerciseNotice}</p>}
          {visiblePaths.filter(path => path.status !== 'ACTIVE').length > 0 && <details className="learning-path-history"><summary>Lộ trình trước đây</summary>{visiblePaths.filter(path => path.status !== 'ACTIVE').map(path => <PathSummary key={path.id} path={path} onDelete={removePath} deletingPathId={deletingPathId} />)}</details>}
        </>}
  </section>
}

function PathSummary({ path, exercisesByStep = {}, onDelete, deletingPathId, onGenerate, generatingStepId, failedStepId, manualStepId, onToggleManual, onCreateManual, savingManualStepId, manualExerciseError }) {
  const progress = path.progress || { completed: 0, total: path.steps.length, percentage: 0 }
  const topicGroups = groupStepsByTopic(path.steps)
  return <article className="learning-path-card">
    <div className="learning-path-card-heading"><strong>Phiên bản {path.version} · {path.classroomName || 'Chưa gắn lớp'}</strong><span>{path.status === 'COMPLETED' ? 'Đã hoàn thành' : path.status === 'ARCHIVED' ? 'Đã lưu trữ' : 'Đang học'}</span>{onDelete && <button type="button" className="learning-path-delete-button" disabled={deletingPathId !== null} onClick={() => onDelete(path)}>{deletingPathId === path.id ? 'Đang xóa…' : 'Xóa lộ trình'}</button>}</div>
    <div className="learning-path-progress" role="progressbar" aria-label={`Tiến độ lộ trình phiên bản ${path.version}`} aria-valuenow={progress.percentage}><span style={{ width: `${progress.percentage}%` }} /></div>
    <p>{progress.completed}/{progress.total} bước · {progress.percentage}%</p>
    <div className="learning-path-topics" aria-label="Các chủ đề cần củng cố">
      {topicGroups.map((group, index) => <details className="learning-path-topic" key={group.id}
        open={group.steps.some(step => step.status === 'IN_PROGRESS') || (!path.steps.some(step => step.status === 'IN_PROGRESS') && index === 0)}>
        <summary><span>{group.name}</span><small>{group.steps.length} bài cần ôn</small></summary>
        <ol className="learning-path-steps">{group.steps.map(step => <li key={step.id} className={`step-${step.status.toLowerCase()}`}>
          <span className="learning-path-step-icon">{step.status === 'COMPLETED' ? '✓' : step.order}</span>
          <div>
            <strong>{step.lessonName}</strong>
            <small>{step.lessonDescription || 'Ôn tập kiến thức này'}</small>
            <em>{step.status === 'COMPLETED' ? 'Đã hoàn thành' : step.status === 'IN_PROGRESS' ? 'Đang học' : 'Chưa mở'} · Mục tiêu {step.targetScore}%</em>
            {onGenerate && step.status !== 'COMPLETED' && exercisesByStep[step.id]
              && exercisesByStep[step.id].filter(item => item.approvalStatus === 'APPROVED').length < (step.minDistinctQuestions ?? masteryDefaults.minDistinctQuestions)
              && <small>Để đủ bằng chứng từ riêng bước này, hãy soạn hoặc duyệt thêm cho đủ {step.minDistinctQuestions ?? masteryDefaults.minDistinctQuestions} câu khác nhau. Các lượt đánh giá trước cùng bài học cũng được tính.</small>}
            <div className="learning-path-step-actions">
              {step.lessonId && <Link className="learning-path-lesson-link" to={`/academic/lessons/${step.lessonId}`}>Xem bài học chi tiết <span aria-hidden="true">→</span></Link>}
              {onGenerate && <>
                <button type="button" className="learning-path-ai-button" disabled={generatingStepId !== null || savingManualStepId !== null} onClick={() => onGenerate(step)}>{generatingStepId === step.id ? 'Đang gọi AI…' : 'Sinh bài tập AI'}</button>
                <button type="button" className="learning-path-manual-button" disabled={generatingStepId !== null || savingManualStepId !== null} onClick={() => onToggleManual(step.id)}>{manualStepId === step.id ? 'Đóng biểu mẫu' : failedStepId === step.id ? 'Soạn thủ công thay thế' : 'Tự soạn bài tập'}</button>
              </>}
            </div>
            {onCreateManual && manualStepId === step.id && <ManualExerciseForm step={step} saving={savingManualStepId === step.id}
              error={manualExerciseError} onCancel={() => onToggleManual(step.id)} onSubmit={body => onCreateManual(step, body)} />}
            <StepExerciseList exercises={exercisesByStep[step.id] || []} />
          </div>
        </li>)}</ol>
      </details>)}
    </div>
  </article>
}

function StepExerciseList({ exercises }) {
  if (!exercises.length) return null
  return <section className="learning-path-step-exercises" aria-label="Bài tập của bài học">
    <strong>Bài tập đã tạo <span>({exercises.length})</span></strong>
    <ol>{exercises.map((exercise, index) => <li key={exercise.id}>
      <span>{index + 1}.</span>
      <div><p>{exercise.content}</p><small>{(exercise.aiGenerated ?? exercise.isAiGenerated) ? 'AI' : 'Thủ công'} · {exercise.score} điểm</small>
        <span className="ui-badge" data-tone={exercise.approvalStatus === 'APPROVED' ? 'success' : exercise.approvalStatus === 'REJECTED' ? 'danger' : 'warning'}>
          {exercise.approvalStatus === 'APPROVED' ? 'Đã duyệt' : exercise.approvalStatus === 'REJECTED' ? 'Đã từ chối' : 'Chờ duyệt'}
        </span>
      </div>
    </li>)}</ol>
  </section>
}
