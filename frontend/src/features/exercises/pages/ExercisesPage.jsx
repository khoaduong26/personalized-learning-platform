import PracticeFeedback from '../../mastery/components/PracticeFeedback'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { masteryDefaults } from '../../../shared/utils/mastery'
import { scoreOnTen } from '../../../shared/utils/assessmentScore'
import Tabs from '../../../shared/components/ui/Tabs'
import { getAssessmentSession, getAttemptDraft, getAttemptQuestions, getAttemptHistory } from '../../assessments/services/assessmentApi'
import { getClassrooms } from '../../classrooms/services/classroomApi'
import {
  getExerciseResult, getPendingExercises, getStepExercises, reviewExercise, saveExerciseAnswer,
  startExerciseAttempt, submitExerciseAttempt, updateExercise,
} from '../services/exerciseApi'
import { createExerciseDraft, toExerciseUpdate, validateExerciseUpdate } from '../services/exerciseDraft'
import { restoreExerciseAnswers, toExerciseAnswerPayload } from '../services/exerciseAttempt'
import { ACCOUNT_LOGOUT_FAILED, BEFORE_ACCOUNT_LOGOUT } from '../../../shared/services/accountEvents'
import '../styles/exercises.css'
import '../styles/review-navigation.css'

const kindName = { MULTIPLE_CHOICE: 'Trắc nghiệm', FILL_BLANK: 'Điền khuyết', SHORT_ANSWER: 'Trả lời ngắn' }
const blankAnswers = question => question.blankCount ? Array(question.blankCount).fill('') : ['']

function UnsavedAnswersDialog({ busy, error, onStay, onLeave, onSave }) {
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])
  return <dialog ref={dialog} className="exercise-leave-dialog" aria-labelledby="exercise-leave-title"
    onCancel={event => { event.preventDefault(); if (!busy) onStay() }}>
    <h2 id="exercise-leave-title">Em muốn rời bài?</h2>
    <p>Câu trả lời mới chưa được lưu. Em có thể ở lại, lưu rồi rời bài, hoặc bỏ các thay đổi này.</p>
    {error && <p className="exercise-error" role="alert">{error}</p>}
    <div className="exercise-actions">
      <button type="button" className="exercise-primary" disabled={busy} autoFocus onClick={onStay}>Ở lại làm bài</button>
      <button type="button" className="exercise-secondary" disabled={busy} onClick={onSave}>{busy ? 'Đang lưu…' : 'Lưu rồi rời bài'}</button>
      <button type="button" className="exercise-secondary" disabled={busy} onClick={onLeave}>Bỏ thay đổi và rời bài</button>
    </div>
  </dialog>
}

export default function ExercisesPage({ WorkspacePage, SystemPage }) {
  const { stepId } = useParams()
  return <ExerciseWorkspace key={stepId ?? 'review'} stepId={stepId} WorkspacePage={WorkspacePage} SystemPage={SystemPage} />
}

function ExerciseWorkspace({ stepId, WorkspacePage, SystemPage }) {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [access, setAccess] = useState('loading')
  const [questions, setQuestions] = useState([])
  const [pending, setPending] = useState([])
  const [reviewClassrooms, setReviewClassrooms] = useState([])
  const [pendingStudentId, setPendingStudentId] = useState(null)
  const [pendingClassroomId, setPendingClassroomId] = useState(null)
  const [answers, setAnswers] = useState({})
  const [savedSnapshot, setSavedSnapshot] = useState('{}')
  const dirtyRef = useRef(false)
  const leavingRef = useRef(false)
  const [attempt, setAttempt] = useState(null)
  const [draftAttempt, setDraftAttempt] = useState(null)
  const [submittedId, setSubmittedId] = useState(null)
  const [result, setResult] = useState(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const pendingAction = useRef(false)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [reviewQuestionId, setReviewQuestionId] = useState(null)
  const [draft, setDraft] = useState(null)
  const questionHeading = useRef(null)
  const resultHeading = useRef(null)
  const question = questions[questionIndex]
  const isTeacher = user?.role === 'TEACHER'
  const dirty = Boolean(attempt) && JSON.stringify(answers) !== savedSnapshot
  useLayoutEffect(() => { dirtyRef.current = dirty && !leavingRef.current })
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && currentLocation.pathname !== nextLocation.pathname)

  useEffect(() => {
    if (!dirty) return
    function beforeUnload(event) {
      if (!dirtyRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    function beforeLogout(event) {
      if (!dirtyRef.current) return
      if (!window.confirm('Câu trả lời chưa được lưu. Em vẫn muốn đăng xuất?')) { event.preventDefault(); return }
      leavingRef.current = true
      dirtyRef.current = false
    }
    function logoutFailed() { leavingRef.current = false; dirtyRef.current = true }
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener(BEFORE_ACCOUNT_LOGOUT, beforeLogout)
    window.addEventListener(ACCOUNT_LOGOUT_FAILED, logoutFailed)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      window.removeEventListener(BEFORE_ACCOUNT_LOGOUT, beforeLogout)
      window.removeEventListener(ACCOUNT_LOGOUT_FAILED, logoutFailed)
    }
  }, [dirty])
  const reviewClassroomGroups = reviewClassrooms.reduce((groups, classroom) => {
    const id = String(classroom.id)
    groups[id] = { id, name: classroom.name, items: [] }
    return groups
  }, {})
  const pendingByClassroom = Object.values(pending.reduce((groups, item) => {
    const id = item.classroomId == null ? 'unassigned' : String(item.classroomId)
    if (!groups[id]) groups[id] = { id, name: item.classroomName || 'Chưa gắn lớp', items: [] }
    groups[id].items.push(item)
    return groups
  }, reviewClassroomGroups)).sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  const activePendingClassroom = pendingByClassroom.find(group => group.id === pendingClassroomId) || pendingByClassroom[0]
  const classroomPending = activePendingClassroom?.items || []
  const pendingByStudent = Object.values(classroomPending.reduce((groups, item) => {
    const id = item.studentId == null ? 'unknown' : String(item.studentId)
    if (!groups[id]) groups[id] = { id, name: item.studentName || 'Học sinh chưa xác định', items: [] }
    groups[id].items.push(item)
    return groups
  }, {})).sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  const activePendingStudent = pendingByStudent.find(group => group.id === pendingStudentId) || pendingByStudent[0]
  const reviewItems = activePendingStudent?.items || []
  const reviewIndex = Math.max(0, reviewItems.findIndex(item => item.questionId === reviewQuestionId))
  const reviewQuestion = reviewItems[reviewIndex]

  function selectReviewQuestion(index) {
    if (!reviewItems[index] || index === reviewIndex) return
    if (editingId && !window.confirm('Bỏ thay đổi chưa lưu của câu đang sửa?')) return
    setEditingId(null); setDraft(null); setReviewQuestionId(reviewItems[index].questionId)
  }

  function changeReviewClassroom(id) {
    if (id === activePendingClassroom?.id) return
    if (editingId && !window.confirm('Bỏ thay đổi chưa lưu của câu đang sửa?')) return
    const firstStudentId = pendingByClassroom.find(group => group.id === id)?.items[0]?.studentId
    setPendingClassroomId(id)
    setPendingStudentId(firstStudentId == null ? null : String(firstStudentId))
    setEditingId(null)
    setDraft(null)
    setReviewQuestionId(null)
  }

  function changeReviewStudent(id) {
    if (id === activePendingStudent?.id) return
    if (editingId && !window.confirm('Bỏ thay đổi chưa lưu của câu đang sửa?')) return
    setPendingStudentId(id)
    setEditingId(null)
    setDraft(null)
    setReviewQuestionId(null)
  }

  useEffect(() => {
    document.title = stepId ? 'Bài luyện tập · EduLearn' : 'Duyệt bài tập · EduLearn'
    let active = true
    getAssessmentSession().then(async session => {
      if (!active) return
      setUser(session)
      if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(session?.role)) { setAccess('forbidden'); return }
      if (stepId && session.role !== 'STUDENT') { setAccess('forbidden'); return }
      if (!stepId && session.role !== 'TEACHER') { setAccess('forbidden'); return }
      try {
        const items = await (stepId ? getStepExercises(stepId) : getPendingExercises())
        if (!active) return
        if (stepId) {
          const history = await getAttemptHistory(session.id)
          if (!active) return
          setQuestions(items)
          setDraftAttempt(history.find(item => String(item.learningStepId) === stepId && item.status === 'IN_PROGRESS') ?? null)
        }
        else {
          const classes = await getClassrooms().catch(() => [])
          if (!active) return
          setReviewClassrooms(classes)
          setPending(items)
          setPendingClassroomId(items[0]?.classroomId == null
            ? String(classes[0]?.id ?? 'unassigned')
            : String(items[0].classroomId))
          setPendingStudentId(items[0]?.studentId == null ? null : String(items[0].studentId))
        }
      } catch {
        if (active) setLoadError('Chưa tải được bài tập. Hãy tải lại trang để thử lại.')
      }
      if (active) setAccess('allowed')
    }).catch(error => { if (active) setAccess(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : 'error') })
    return () => { active = false }
  }, [stepId])

  useEffect(() => {
    if (attempt) questionHeading.current?.focus()
    if (result) resultHeading.current?.focus()
  }, [attempt, questionIndex, result])

  const run = async action => {
    if (pendingAction.current) return
    pendingAction.current = true
    setBusy(true); setNotice(''); setActionError('')
    try { await action() } catch (error) { setActionError(error.message) } finally { pendingAction.current = false; setBusy(false) }
  }

  const change = (id, update) => setAnswers(current => ({ ...current, [id]: { ...current[id], ...update } }))
  const start = () => run(async () => {
    const active = draftAttempt ?? await startExerciseAttempt(stepId)
    setDraftAttempt(active)
    const assigned = await getAttemptQuestions(active.id)
    if (!assigned.length) throw new Error('Chưa có câu hỏi được giao cho lượt này.')
    setQuestions(assigned)
    const saved = draftAttempt ? restoreExerciseAnswers(await getAttemptDraft(active.id)) : {}
    setAttempt(active); setResult(null); setAnswers(saved); setSavedSnapshot(JSON.stringify(saved)); setQuestionIndex(0)
  })
  const saveDraft = async () => {
    for (const question of questions) {
      const answer = answers[question.id] || {}
      await saveExerciseAnswer(attempt.id, toExerciseAnswerPayload(question, answer))
    }
    setSavedSnapshot(JSON.stringify(answers))
    dirtyRef.current = false
  }
  const submit = () => run(async () => {
    await saveDraft()
    const submitted = await submitExerciseAttempt(attempt.id)
    setSubmittedId(submitted.id)
    setAttempt(null)
    setResult(await getExerciseResult(submitted.id))
  })

  const beginEdit = question => {
    setEditingId(question.questionId)
    setDraft(createExerciseDraft(question))
    setNotice('')
  }

  const saveEdit = question => run(async () => {
    const payload = toExerciseUpdate(question, draft)
    const validationError = validateExerciseUpdate(question, payload)
    if (validationError) throw new Error(validationError)
    const updated = await updateExercise(question.questionId, payload)
    setPending(items => items.map(item => item.questionId === question.questionId
      ? { ...updated, studentId: item.studentId, studentName: item.studentName }
      : item))
    setEditingId(null)
    setDraft(null)
    setNotice('Đã lưu chỉnh sửa. Bài tập vẫn đang chờ duyệt.')
  })
  const saveReviewedQuestion = () => saveEdit(reviewQuestion)

  const review = (questionId, status) => run(async () => {
    let updated
    try { updated = await reviewExercise(questionId, status) }
    catch (error) {
      if ([404, 409].includes(error.status)) setPending(await getPendingExercises())
      throw error
    }
    setPending(items => items.filter(item => item.questionId !== questionId))
    setReviewQuestionId((reviewItems[reviewIndex + 1] || reviewItems[reviewIndex - 1])?.questionId ?? null)
    if (editingId === questionId) { setEditingId(null); setDraft(null) }
    setNotice(updated.status === 'APPROVED' ? 'Đã duyệt bài tập.' : 'Đã từ chối bài tập.')
  })

  if (access === 'loading') return <SystemPage variant="loading" title="Đang mở bài tập…" />
  if (access === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để mở bài tập" returnTo={stepId ? '/my-learning-path' : '/exercises/review'} />
  if (access === 'missing-step') return <SystemPage variant="not-found" title="Mở bài từ lộ trình của em" description="Quay về lộ trình và chọn một bước đang mở." backTo="/my-learning-path" backLabel="Về lộ trình của em" />
  if (access === 'forbidden') return <SystemPage variant="forbidden" title="Bạn không có quyền mở trang bài tập" description="Hãy quay về trang chủ để xem các mục dành cho tài khoản của bạn." />
  if (access === 'error') return <SystemPage variant="error" title="Chưa mở được bài tập" description="Hãy thử tải lại trang." retry={() => window.location.reload()} />

  return <WorkspacePage className={stepId ? 'exercise-page exercise-student' : 'exercise-page exercise-review-page'} user={user} onLogout={() => setUser(null)}
    backTo={stepId ? '/my-learning-path' : undefined} backLabel={stepId ? 'Về lộ trình của em' : undefined}>
    <section className="exercise-heading">
      <h1>{stepId ? 'Bài luyện tập của em' : 'Duyệt bài tập'}</h1>
      <p>{stepId ? 'Em làm từng câu rồi nộp bài để xem kết quả nhé.' : 'Kiểm tra và duyệt từng câu do AI tạo. Thầy cô có thể bổ sung câu khác trong lộ trình ôn tập.'}</p>
    </section>
    {isTeacher && <Link className="ui-button" to="/learning-paths">Bổ sung bài tập theo bước</Link>}
    {notice && <p className="exercise-notice" role="status">{notice}</p>}
    {actionError && <p className="exercise-error" role="alert">{actionError}</p>}
    {loadError && <><p className="exercise-error" role="alert">{loadError}</p><button type="button" className="ui-button" onClick={() => window.location.reload()}>Thử tải lại</button></>}

    {isTeacher && !loadError && <section className="exercise-review-workspace" aria-label="Duyệt bài tập theo lớp và học sinh">
      {pending.length === 0 && reviewClassrooms.length === 0 ? <p className="exercise-empty">Không có bài tập nào đang chờ duyệt.</p> : <>
        {pendingByClassroom.length > 0 && <Tabs className="exercise-student-tabs" label="Lớp có bài tập chờ duyệt"
          idPrefix="exercise-class" value={activePendingClassroom?.id} onChange={changeReviewClassroom}
          items={pendingByClassroom.map(group => ({ id: group.id, label: <><span>{group.name}</span><small>{group.items.length} bài tập</small></> }))} />}
        {activePendingClassroom && <div id={`exercise-class-panel-${activePendingClassroom.id}`} role="tabpanel"
          aria-labelledby={`exercise-class-tab-${activePendingClassroom.id}`} tabIndex={0}>
        <div className="exercise-review-class-heading"><span>LỚP ĐANG DUYỆT</span><h2>{activePendingClassroom.name}</h2></div>
        {classroomPending.length === 0 ? <p className="exercise-empty">Lớp này hiện không có bài tập chờ duyệt.</p> : <>
        <Tabs className="exercise-student-tabs" label="Học sinh có bài tập chờ duyệt trong lớp"
          idPrefix="exercise-student" value={activePendingStudent?.id} onChange={changeReviewStudent}
          items={pendingByStudent.map(group => ({ id: group.id, label: <><span>{group.name}</span><small>{group.items.length} chờ duyệt</small></> }))} />
        {activePendingStudent && <section className="exercise-list" role="tabpanel"
          id={`exercise-student-panel-${activePendingStudent.id}`}
          aria-labelledby={`exercise-student-tab-${activePendingStudent.id}`}>
          <div className="exercise-student-queue-heading"><div><span>HỒ SƠ ĐANG DUYỆT</span><h2>{activePendingStudent.name}</h2></div><small>{activePendingStudent.items.length} bài tập đang chờ</small></div>
          {reviewQuestion && <nav className="exercise-review-navigation" aria-label="Chọn câu chờ duyệt">
            <span>Câu {reviewIndex + 1} / {reviewItems.length}</span>
            <div>{reviewItems.map((item, index) => <button type="button" key={item.questionId}
              aria-current={index === reviewIndex ? 'step' : undefined} onClick={() => selectReviewQuestion(index)}>{index + 1}</button>)}</div>
          </nav>}
          {reviewQuestion && [reviewQuestion].map(question => <article className="exercise-card" key={question.questionId}>
            <div className="exercise-card-meta"><span>{question.aiGenerated ? 'AI tạo' : 'Giáo viên tự soạn'} · {kindName[question.kind]}</span><span>{question.difficulty} · {question.score} điểm</span></div>
            {editingId === question.questionId && draft ? <div className="exercise-edit-form">
              <label>Nội dung câu hỏi<textarea rows="3" value={draft.content} onChange={event => setDraft(current => ({ ...current, content: event.target.value }))} /></label>
              <div className="exercise-edit-row"><label>Mức độ<select value={draft.difficulty} onChange={event => setDraft(current => ({ ...current, difficulty: event.target.value }))}><option value="EASY">Dễ</option><option value="MEDIUM">Vừa</option><option value="HARD">Khó</option></select></label><label>Điểm<input type="number" min="0.1" step="0.1" value={draft.score} onChange={event => setDraft(current => ({ ...current, score: event.target.value }))} /></label></div>
              {question.kind === 'MULTIPLE_CHOICE' ? <label>Các lựa chọn (mỗi dòng một lựa chọn, thêm * trước đáp án đúng)<textarea rows="4" value={draft.choices} onChange={event => setDraft(current => ({ ...current, choices: event.target.value }))} /></label> : <label>{question.kind === 'FILL_BLANK' ? 'Đáp án cho từng ô (mỗi dòng một đáp án)' : 'Đáp án chuẩn'}<textarea rows={question.kind === 'FILL_BLANK' ? 3 : 2} value={draft.expectedAnswers} onChange={event => setDraft(current => ({ ...current, expectedAnswers: event.target.value }))} /></label>}
              <label>Lời giải<textarea rows="2" value={draft.explanation} onChange={event => setDraft(current => ({ ...current, explanation: event.target.value }))} /></label>
              <div className="exercise-actions"><button disabled={busy} onClick={() => { setEditingId(null); setDraft(null) }} className="exercise-secondary">Hủy sửa</button><button disabled={busy || !draft.content.trim() || !Number(draft.score)} onClick={saveReviewedQuestion} className="exercise-primary">Lưu chỉnh sửa</button></div>
            </div> : <>
              <h2>{question.content}</h2><p className="exercise-answer">Đáp án: {question.kind === 'MULTIPLE_CHOICE' ? question.options.filter(option => option.correct).map(option => option.name).join(', ') : question.expectedAnswers.join(', ')}</p>
              {question.explanation && <p className="exercise-explanation">{question.explanation}</p>}
              <div className="exercise-actions"><button disabled={busy} onClick={() => beginEdit(question)} className="exercise-secondary">Sửa câu hỏi</button><button disabled={busy} onClick={() => review(question.questionId, 'REJECTED')} className="exercise-secondary">Từ chối</button><button disabled={busy} onClick={() => review(question.questionId, 'APPROVED')} className="exercise-primary">Duyệt và giao</button></div>
            </>}
          </article>)}
          {reviewQuestion && <div className="exercise-review-navigation">
            <button type="button" disabled={reviewIndex === 0 || busy} onClick={() => selectReviewQuestion(reviewIndex - 1)}>← Câu trước</button>
            <button type="button" disabled={reviewIndex >= reviewItems.length - 1 || busy} onClick={() => selectReviewQuestion(reviewIndex + 1)}>Câu tiếp →</button>
          </div>}
        </section>}
        </>}
        </div>}
      </>}
    </section>}

    {stepId && !loadError && !attempt && !submittedId && <section className="exercise-list">
      {questions.length === 0 ? <>
        <p className="exercise-empty">Bước học này chưa có bài tập. Em hãy quay lại sau khi thầy cô giao bài nhé.</p>
        <Link className="exercise-secondary" to="/my-learning-path">Về lộ trình của em</Link>
      </> : <>
        <p className="exercise-count">Hiện có {questions.length} câu được duyệt.</p>
        {questions.length < masteryDefaults.minDistinctQuestions && <p>Nếu chưa đủ câu khác nhau để xác nhận, em hãy nhờ thầy cô bổ sung bài tập.</p>}
        <button type="button" className="exercise-primary" onClick={start} disabled={busy}>{busy ? 'Đang mở bài…' : draftAttempt ? 'Làm tiếp bài đang dở' : 'Bắt đầu làm bài'}</button>
      </>}
    </section>}

    {submittedId && !result && <section className="exercise-list">
      {busy ? <p className="exercise-count" role="status">Đã nộp bài. Đang tải kết quả…</p> : <>
        <p className="exercise-count">Em đã nộp bài. Hãy mở lại kết quả để xem điểm nhé.</p>
        <button type="button" className="exercise-primary" onClick={() => run(async () => setResult(await getExerciseResult(submittedId)))}>Mở lại kết quả</button>
      </>}
    </section>}

    {stepId && attempt && <section className="exercise-list">
      <p className="exercise-save-status" role="status">{dirty ? 'Có câu trả lời chưa lưu. Hãy lưu nếu em muốn làm tiếp sau.' : 'Không có thay đổi chưa lưu.'}</p>
      <article className="exercise-card" key={question.id}>
        <h2 ref={questionHeading} tabIndex={-1}><span className="exercise-question-number">Câu {questionIndex + 1} / {questions.length}</span>{question.content}</h2>
        {question.kind === 'MULTIPLE_CHOICE' && <fieldset className="exercise-options" disabled={busy}><legend>{question.allowMultiple ? 'Chọn tất cả đáp án đúng' : 'Chọn một đáp án'}</legend>{question.options.map(option => <label key={option.id}><input type={question.allowMultiple ? 'checkbox' : 'radio'} name={`question-${question.id}`} checked={(answers[question.id]?.selectedOptionIds || []).includes(option.id)} onChange={event => {
          const existing = answers[question.id]?.selectedOptionIds || []
          change(question.id, { selectedOptionIds: question.allowMultiple ? (event.target.checked ? [...existing, option.id] : existing.filter(id => id !== option.id)) : [option.id] })
        }} />{option.name}</label>)}</fieldset>}
        {question.kind === 'FILL_BLANK' && <div className="exercise-answer-fields">{blankAnswers(question).map((_, position) => <label key={position}>Ô {position + 1}<input disabled={busy} value={(answers[question.id]?.blankAnswers || blankAnswers(question))[position]} onChange={event => {
          const values = [...(answers[question.id]?.blankAnswers || blankAnswers(question))]; values[position] = event.target.value; change(question.id, { blankAnswers: values })
        }} /></label>)}</div>}
        {question.kind === 'SHORT_ANSWER' && <label className="exercise-answer-fields">Câu trả lời<input disabled={busy} value={answers[question.id]?.content || ''} onChange={event => change(question.id, { content: event.target.value })} /></label>}
      </article>
      <div className="exercise-actions">
        <button type="button" className="exercise-secondary" disabled={busy} onClick={() => run(async () => { await saveDraft(); navigate('/my-learning-path') })}>Lưu để làm sau</button>
        {questionIndex > 0 && <button type="button" className="exercise-secondary" disabled={busy} onClick={() => setQuestionIndex(index => index - 1)}>Câu trước</button>}
        {questionIndex < questions.length - 1
          ? <button type="button" className="exercise-primary" onClick={() => setQuestionIndex(index => index + 1)}>Câu tiếp theo</button>
          : <button type="button" className="exercise-primary" disabled={busy} onClick={submit}>{busy ? 'Đang nộp…' : 'Nộp bài'}</button>}
      </div>
    </section>}

    {blocker.state === 'blocked' && <UnsavedAnswersDialog busy={busy} error={actionError}
      onStay={() => { setActionError(''); blocker.reset() }}
      onLeave={() => blocker.proceed()}
      onSave={() => run(async () => { await saveDraft(); blocker.proceed() })} />}

    {result && <section className="exercise-list">
      <article className="exercise-card exercise-result">
        <div className="exercise-result-score"><h2 ref={resultHeading} tabIndex={-1}>Kết quả của em</h2><strong>{scoreOnTen(result.attempt.totalScore, result.attempt.maxScore)} / 10 điểm</strong></div>
        <PracticeFeedback feedback={result.attempt.practiceResult} />
        {result.answers.map((answer, index) => <div key={answer.questionId} className="exercise-result-item">
          <strong>Câu {index + 1} · {answer.correct ? 'Chính xác!' : 'Mình cùng ôn lại nhé.'}</strong>
          <p>{answer.questionContent}</p>
          <p>Em trả lời: {answer.submitted?.filter(value => value?.trim()).length ? answer.submitted.map(value => value || 'Bỏ trống').join(', ') : 'Chưa trả lời'}</p>
          {answer.expected?.length > 0 && <p>Đáp án: {answer.expected.join(', ')}</p>}
          {answer.explanation && <p>{answer.explanation}</p>}
        </div>)}
      </article>
      <Link className="exercise-primary" to="/my-learning-path">Về lộ trình của em</Link>
    </section>}
  </WorkspacePage>
}
