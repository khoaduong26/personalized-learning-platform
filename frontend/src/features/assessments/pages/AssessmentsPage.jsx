import PracticeFeedback from '../../mastery/components/PracticeFeedback'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Icon from '../../../shared/components/ui/Icon'
import Modal from '../../../shared/components/ui/Modal'
import { getLessons, getSubjects, getTopics } from '../../academic/services/academicApi'
import { getClassroomStudents } from '../../classrooms/services/classroomApi'
import {
  createAssessmentInBank, createQuestion, deleteAssessmentFromBank, deleteQuestion, getAssessment, getAssessmentClassrooms, getAssessmentSession,
  getAssessments, getAttemptDraft, getAttemptQuestions, getAttemptHistory, getAttemptResult, getQuestionBank, getQuestionForEditing,
  publishAssessment, saveAnswer, startAttempt, submitAttempt, updateQuestion,
} from '../services/assessmentApi'
import '../styles/assessments.css'
import StudentAssessmentOverview from '../components/StudentAssessmentOverview'

const types = { DIAGNOSTIC: 'Khảo sát đầu vào', PERIODIC: 'Định kỳ', PRACTICE: 'Luyện tập' }
const emptyOption = () => ({ name: '', correct: false })
const pendingStudentList = { items: null, failed: false }
const emptyQuestionForm = () => ({ content: '', difficulty: 'EASY', score: '1', kind: 'MULTIPLE_CHOICE', allowMultiple: false, options: [emptyOption(), emptyOption()], blanks: [{ correctAnswer: '' }], correctAnswer: '', caseSensitive: false, explanation: '' })

export default function AssessmentsPage({ WorkspacePage, SystemPage }) {
  const [searchParams] = useSearchParams()
  const requestedClassroomId = searchParams.get('classroomId') || ''
  const requestedStudentId = searchParams.get('studentId') || ''
  const [user, setUser] = useState(null)
  const [access, setAccess] = useState('loading')
  const [assessments, setAssessments] = useState([])
  const [classrooms, setClassrooms] = useState([])
  const [subjects, setSubjects] = useState([])
  const [topics, setTopics] = useState([])
  const [lessons, setLessons] = useState([])
  const [subjectId, setSubjectId] = useState('')
  const [topicId, setTopicId] = useState('')
  const [lessonId, setLessonId] = useState('')
  const [bank, setBank] = useState([])
  const [selectedQuestions, setSelectedQuestions] = useState([])
  const [selectedClasses, setSelectedClasses] = useState([])
  const [questionForm, setQuestionForm] = useState(emptyQuestionForm)
  const [editingQuestionId, setEditingQuestionId] = useState('')
  const [assessmentForm, setAssessmentForm] = useState({ title: '', type: 'DIAGNOSTIC', durationMinutes: 30, maxAttempts: '1' })
  const [activeAttempt, setActiveAttempt] = useState(null)
  const [answerDrafts, setAnswerDrafts] = useState({})
  const [result, setResult] = useState(null)
  const [submittedAttemptId, setSubmittedAttemptId] = useState(null)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const [attemptAction, setAttemptAction] = useState('')
  const [autosaveWarning, setAutosaveWarning] = useState('')
  const [studentAssessments, setStudentAssessments] = useState(pendingStudentList)
  const [studentHistory, setStudentHistory] = useState(pendingStudentList)
  const [assessmentRevision, setAssessmentRevision] = useState(0)
  const [historyRevision, setHistoryRevision] = useState(0)
  const [resultClassId, setResultClassId] = useState('')
  const [resultStudents, setResultStudents] = useState([])
  const [resultStudentId, setResultStudentId] = useState('')
  const [teacherHistory, setTeacherHistory] = useState([])
  const [settledRoster, setSettledRoster] = useState(null)
  const [settledHistory, setSettledHistory] = useState(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const actionPending = useRef(false)
  const saveQueue = useRef(Promise.resolve())
  const saveTimer = useRef(null)
  const savedDrafts = useRef(new Map())
  const studentHeading = useRef(null)
  const resultHeading = useRef(null)
  const historyHeading = useRef(null)
  const returnToHistory = useRef(false)
  const previousStudentView = useRef(null)
  const isTeacher = user?.role === 'TEACHER'
  const resultStudentsLoading = isTeacher && Boolean(resultClassId)
    && (settledRoster?.classId !== resultClassId || settledRoster.requestedStudentId !== requestedStudentId)
  const teacherHistoryLoading = isTeacher && Boolean(resultStudentId)
    && (settledHistory?.studentId !== resultStudentId || settledHistory.classId !== resultClassId)
  const canManageQuestionBank = isTeacher || user?.role === 'ADMIN'
  const isStudent = user?.role === 'STUDENT'
  const studentId = isStudent ? user.id : null
  const studentView = isStudent ? (activeAttempt ? 'attempt' : result || submittedAttemptId != null ? 'result' : 'list') : null
  const questionSubjects = user?.role === 'ADMIN'
    ? subjects.filter(subject => subject.shared)
    : subjects.filter(subject => !subject.shared)
  const groupedTeacherHistory = useMemo(() => {
    const groups = teacherHistory.reduce((result, attempt) => {
      const key = attempt.assessmentId == null
        ? `learning-step-${attempt.learningStepId ?? 'unknown'}`
        : `assessment-${attempt.assessmentId}`
      if (!result[key]) result[key] = {
        id: key,
        title: attempt.assessmentTitle || 'Bài luyện tập theo lộ trình',
        attempts: [],
      }
      result[key].attempts.push(attempt)
      return result
    }, {})
    return Object.values(groups).map(group => ({
      ...group,
      attempts: group.attempts.sort((a, b) =>
        new Date(b.submittedAt || b.startedAt) - new Date(a.submittedAt || a.startedAt)),
    })).sort((a, b) => new Date(b.attempts[0]?.submittedAt || b.attempts[0]?.startedAt)
      - new Date(a.attempts[0]?.submittedAt || a.attempts[0]?.startedAt))
  }, [teacherHistory])
  const classAssessmentGroups = useMemo(() => {
    const groups = Object.fromEntries(classrooms.map(classroom => [String(classroom.id), {
      id: String(classroom.id), name: classroom.name, schoolYear: classroom.schoolYear, assessments: [],
    }]))
    assessments.forEach(test => {
      const ids = test.classroomIds || []
      if (!ids.length) {
        if (!groups.unassigned) groups.unassigned = { id: 'unassigned', name: 'Chưa gắn lớp', assessments: [] }
        groups.unassigned.assessments.push(test)
        return
      }
      ids.forEach((classroomId, index) => {
        const key = String(classroomId)
        if (!groups[key]) groups[key] = {
          id: key, name: test.classroomNames?.[index] || 'Lớp học', assessments: [],
        }
        if (!groups[key].assessments.some(item => item.id === test.id)) groups[key].assessments.push(test)
      })
    })
    return Object.values(groups).filter(group => group.assessments.length)
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [classrooms, assessments])

  const changeResultClass = id => {
    if (id === resultClassId) return
    setResultClassId(id)
    setResultStudents([]); setResultStudentId(''); setTeacherHistory([])
    setSettledRoster(null); setSettledHistory(null)
  }
  const changeResultStudent = id => {
    if (id === resultStudentId) return
    setResultStudentId(id); setTeacherHistory([]); setSettledHistory(null)
  }
  const changeSubject = id => {
    setSubjectId(id); setTopics([]); setTopicId(''); setLessons([]); setLessonId(''); setBank([])
  }
  const changeTopic = id => { setTopicId(id); setLessons([]); setLessonId(''); setBank([]) }
  const changeLesson = id => { setLessonId(id); setBank([]) }
  const changeQuestionKind = kind => setQuestionForm(current => ({
    ...current,
    kind,
    options: kind === 'MULTIPLE_CHOICE' && current.options.length >= 2 ? current.options : [emptyOption(), emptyOption()],
    blanks: kind === 'FILL_BLANK' && current.blanks.length ? current.blanks : [{ correctAnswer: '' }],
    correctAnswer: kind === 'SHORT_ANSWER' ? current.correctAnswer : '',
  }))
  const toggleMultipleAnswers = allowMultiple => setQuestionForm(current => ({
    ...current,
    allowMultiple,
    options: allowMultiple ? current.options : current.options.map(option => ({ ...option, correct: false })),
  }))
  const markCorrectOption = (index, checked) => setQuestionForm(current => ({
    ...current,
    options: current.options.map((option, optionIndex) => {
      if (!current.allowMultiple) return { ...option, correct: optionIndex === index }
      return optionIndex === index ? { ...option, correct: checked } : option
    }),
  }))

  useEffect(() => {
    document.title = 'EduLearn'
    let active = true
    getAssessmentSession().then(async session => {
      if (!active) return
      setUser(session)
      document.title = session?.role === 'ADMIN' ? 'Ngân hàng câu hỏi · EduLearn' : 'Bài kiểm tra · EduLearn'
      if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(session?.role)) { setAccess('forbidden'); return }
      setAccess('allowed')
      if (session.role === 'STUDENT') return
      try {
        const [tests, subjectItems] = await Promise.all([
          session.role === 'ADMIN' ? Promise.resolve([]) : getAssessments(),
          getSubjects(),
        ])
        if (!active) return
        setAssessments(tests); setSubjects(subjectItems)
        const availableQuestionSubjects = session.role === 'ADMIN'
          ? subjectItems.filter(subject => subject.shared)
          : subjectItems.filter(subject => !subject.shared)
        setSubjectId(current => availableQuestionSubjects.some(subject => String(subject.id) === current)
          ? current
          : String(availableQuestionSubjects[0]?.id ?? ''))
        if (session.role === 'TEACHER') {
          const classItems = await getAssessmentClassrooms()
          if (!active) return
          setClassrooms(classItems)
          setResultClassId(current => classItems.some(item => String(item.id) === current)
            ? current
            : String(classItems.find(item => String(item.id) === requestedClassroomId)?.id ?? classItems[0]?.id ?? ''))
        }
      } catch (error) { if (active) setNotice(error.message) }
    }).catch(error => { if (active) setAccess(error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : 'error') })
    return () => { active = false }
  }, [requestedClassroomId])

  useEffect(() => {
    if (studentId == null) return
    let active = true
    getAssessments().then(items => {
      if (active) setStudentAssessments({ items, failed: false })
    }).catch(() => {
      if (active) setStudentAssessments({ items: null, failed: true })
    })
    return () => { active = false }
  }, [studentId, assessmentRevision])

  useEffect(() => {
    if (studentId == null) return
    let active = true
    getAttemptHistory(studentId).then(items => {
      if (active) setStudentHistory({ items, failed: false })
    }).catch(() => {
      if (active) setStudentHistory({ items: null, failed: true })
    })
    return () => { active = false }
  }, [studentId, historyRevision])

  useEffect(() => {
    if (studentView && previousStudentView.current && previousStudentView.current !== studentView) {
      studentHeading.current?.focus()
    }
    previousStudentView.current = studentView
  }, [studentView])

  useEffect(() => {
    if (result && !isStudent) resultHeading.current?.focus()
    if (!result && returnToHistory.current) {
      returnToHistory.current = false
      historyHeading.current?.focus()
    }
  }, [isStudent, result])

  useEffect(() => {
    if (!isTeacher || !resultClassId) return
    let active = true
    getClassroomStudents(resultClassId).then(items => {
      if (!active) return
      const options = items.map(item => ({ ...item, name: item.fullName }))
      setResultStudents(options)
      setResultStudentId(current => options.some(item => String(item.id) === current) ? current
        : String(options.find(item => String(item.id) === requestedStudentId)?.id ?? options[0]?.id ?? ''))
    }).catch(error => { if (active) setNotice(error.message) })
      .finally(() => { if (active) setSettledRoster({ classId: resultClassId, requestedStudentId }) })
    return () => { active = false }
  }, [isTeacher, resultClassId, requestedStudentId])
  useEffect(() => {
    if (!isTeacher || !resultStudentId) return
    let active = true
    getAttemptHistory(resultStudentId, resultClassId).then(items => { if (active) setTeacherHistory(items) })
      .catch(error => { if (active) setNotice(error.message) })
      .finally(() => { if (active) setSettledHistory({ classId: resultClassId, studentId: resultStudentId }) })
    return () => { active = false }
  }, [isTeacher, resultStudentId, resultClassId])

  useEffect(() => {
    if (!subjectId) return
    let active = true
    getTopics(subjectId).then(items => { if (active) { setTopics(items); setTopicId(items[0] ? String(items[0].id) : '') } }).catch(error => { if (active) setNotice(error.message) })
    return () => { active = false }
  }, [subjectId])
  useEffect(() => {
    if (!topicId) return
    let active = true
    getLessons(topicId).then(items => { if (active) { setLessons(items); setLessonId(items[0] ? String(items[0].id) : '') } }).catch(error => { if (active) setNotice(error.message) })
    return () => { active = false }
  }, [topicId])
  useEffect(() => {
    if (!lessonId || !canManageQuestionBank) return
    let active = true
    getQuestionBank(lessonId).then(items => { if (active) setBank(items) }).catch(error => { if (active) setNotice(error.message) })
    return () => { active = false }
  }, [lessonId, canManageQuestionBank])

  const safeAction = async action => {
    if (actionPending.current) return
    actionPending.current = true
    setBusy(true); setNotice(''); setActionError('')
    try { await action() } catch (error) { setActionError(error.message) } finally {
      actionPending.current = false
      setBusy(false)
    }
  }
  const saveQuestion = event => {
    event.preventDefault()
    safeAction(async () => {
      const payload = { ...questionForm, lessonId: Number(lessonId), score: Number(questionForm.score),
        options: questionForm.kind === 'MULTIPLE_CHOICE' ? questionForm.options.map((item, displayOrder) => ({ ...item, displayOrder })) : [],
        blanks: questionForm.kind === 'FILL_BLANK' ? questionForm.blanks.map((item, position) => ({ ...item, position })) : [] }
      if (editingQuestionId) {
        const previousId = Number(editingQuestionId)
        await updateQuestion(previousId, payload)
        setSelectedQuestions(current => current.filter(id => id !== previousId))
        setEditingQuestionId('')
        setQuestionForm(emptyQuestionForm())
        setNotice('Đã cập nhật câu hỏi trong ngân hàng. Bài kiểm tra đã giao vẫn giữ nguyên phiên bản cũ.')
      } else {
        await createQuestion(payload)
        setQuestionForm(current => ({ ...current, content: '', explanation: '' }))
        setNotice('Đã thêm câu hỏi vào ngân hàng.')
      }
      setBank(await getQuestionBank(lessonId))
    })
  }
  const editQuestion = id => safeAction(async () => {
    const question = await getQuestionForEditing(id)
    setEditingQuestionId(String(question.id))
    setQuestionForm({
      content: question.content, difficulty: question.difficulty, score: String(question.score), kind: question.kind,
      allowMultiple: question.allowMultiple, options: question.options.map(option => ({ ...option })),
      blanks: question.blanks.length ? question.blanks.map(blank => ({ correctAnswer: blank.correctAnswer })) : [{ correctAnswer: '' }],
      correctAnswer: question.correctAnswer || '', caseSensitive: question.caseSensitive,
      explanation: question.explanation || '',
    })
    setNotice('Đang sửa câu hỏi đã chọn. Dạng câu hỏi được giữ nguyên.')
  })
  const removeQuestion = question => {
    if (!window.confirm('Ẩn câu hỏi này khỏi ngân hàng? Các bài kiểm tra đã giao vẫn giữ nguyên nội dung.')) return
    safeAction(async () => {
      await deleteQuestion(question.id)
      if (String(question.id) === editingQuestionId) {
        setEditingQuestionId('')
        setQuestionForm(emptyQuestionForm())
      }
      setBank(await getQuestionBank(lessonId))
      setSelectedQuestions(current => current.filter(id => id !== question.id))
      setNotice('Đã xóa câu hỏi khỏi ngân hàng. Nội dung trong bài kiểm tra đã giao vẫn được giữ nguyên.')
    })
  }
  const saveAssessment = event => {
    event.preventDefault()
    safeAction(async () => {
      const created = await createAssessmentInBank({ ...assessmentForm, durationMinutes: Number(assessmentForm.durationMinutes),
        maxAttempts: assessmentForm.maxAttempts === '' ? null : Number(assessmentForm.maxAttempts),
        questionIds: selectedQuestions, classroomIds: selectedClasses })
      setAssessments(current => [created.master, ...created.assignments, ...current])
      setAssessmentForm(current => ({ ...current, title: '' }))
      setSelectedQuestions([]); setSelectedClasses([])
      setNotice(created.assignments.length
        ? `Đã lưu đề gốc vào kho và tạo ${created.assignments.length} bản nháp riêng cho lớp.`
        : 'Đã lưu đề gốc vào kho bài kiểm tra.')
    })
  }
  const toggleId = (setter, id) => setter(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])
  const openAttempt = test => safeAction(async () => {
    const isExistingAttempt = test.status === 'IN_PROGRESS'
    const attempt = isExistingAttempt ? test : await startAttempt(test.id)
    if (!isExistingAttempt) setHistoryRevision(current => current + 1)
    const [assessment, saved, questions] = await Promise.all([
      isExistingAttempt ? getAssessment(test.assessmentId) : Promise.resolve(test),
      getAttemptDraft(attempt.id),
      getAttemptQuestions(attempt.id),
    ])
    const drafts = Object.fromEntries(saved.map(item => [item.questionId, {
      selectedOptionIds: item.selectedOptionIds, blankAnswers: item.blankAnswers, content: item.content,
    }]))
    savedDrafts.current.clear()
    setAutosaveWarning('')
    setActiveAttempt({ ...attempt, assessment: { ...assessment, questions } }); setAnswerDrafts(drafts); setResult(null)
  })
  const currentQuestions = activeAttempt?.assessment?.questions || []
  const answeredCount = currentQuestions.filter(question => isQuestionAnswered(question, answerDrafts[question.id])).length
  const setDraft = (questionId, update) => setAnswerDrafts(current => ({ ...current, [questionId]: { ...current[questionId], ...update } }))
  const enqueueDrafts = useCallback((attempt, drafts) => {
    const job = saveQueue.current.catch(() => {}).then(async () => {
      for (const question of attempt.assessment.questions || []) {
        if (!drafts[question.id]) continue
        const payload = questionPayload(question, drafts)
        const key = `${attempt.id}:${question.id}`
        const signature = JSON.stringify(payload)
        if (savedDrafts.current.get(key) === signature) continue
        await saveAnswer(attempt.id, payload)
        savedDrafts.current.set(key, signature)
      }
    })
    saveQueue.current = job
    return job
  }, [])
  useEffect(() => {
    if (!activeAttempt || !Object.keys(answerDrafts).length) return
    const timer = setTimeout(() => {
      enqueueDrafts(activeAttempt, answerDrafts).then(() => setAutosaveWarning(''))
        .catch(() => setAutosaveWarning('Chưa lưu được một số câu trả lời. Hãy lưu tạm khi còn thời gian.'))
    }, 400)
    saveTimer.current = timer
    return () => clearTimeout(timer)
  }, [activeAttempt, answerDrafts, enqueueDrafts])
  const saveDraft = () => safeAction(async () => {
    setAttemptAction('save')
    try {
      clearTimeout(saveTimer.current)
      await enqueueDrafts(activeAttempt, answerDrafts)
      setNotice('Đã lưu tạm các câu trả lời.')
      setActiveAttempt(null)
    } finally { setAttemptAction('') }
  })
  const finishAttempt = () => safeAction(async () => {
    setAttemptAction('submit')
    try {
      clearTimeout(saveTimer.current)
      try {
        await enqueueDrafts(activeAttempt, answerDrafts)
      } catch (error) {
        if (error.status !== 409) throw error
        setNotice('Đã hết thời gian hoặc lượt làm thay đổi. Hệ thống sẽ nộp các câu đã lưu trên máy chủ.')
      }
      const submitted = await submitAttempt(activeAttempt.id)
      setConfirmSubmit(false)
      setSubmittedAttemptId(submitted.id)
      setActiveAttempt(null)
      setHistoryRevision(current => current + 1)
      setResult(await getAttemptResult(submitted.id))
    } finally { setAttemptAction('') }
  })
  const openResult = id => safeAction(async () => { setResult(await getAttemptResult(id)); setActiveAttempt(null) })
  const closeResult = () => {
    returnToHistory.current = isTeacher
    setResult(null); setSubmittedAttemptId(null); setActionError('')
  }
  const selectedCount = useMemo(() => selectedQuestions.length, [selectedQuestions])

  if (access === 'loading') return <SystemPage variant="loading" title="Đang mở trang kiểm tra…" />
  if (access === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để mở trang kiểm tra" description="Đăng nhập để xem bài kiểm tra và theo dõi kết quả." returnTo="/assessments" />
  if (access === 'forbidden') return <SystemPage variant="forbidden" title="Bạn không có quyền mở trang kiểm tra" description="Hãy quay về trang chủ để xem các mục dành cho tài khoản của bạn." />
  if (access === 'error') return <SystemPage variant="error" title="Chưa mở được trang kiểm tra" description="Hãy thử tải lại trang." retry={() => window.location.reload()} />

  const showStudentOverview = studentView === 'list'

  return <WorkspacePage className={`${isStudent ? 'assessment-shell assessment-student' : 'assessment-shell'}${user?.role === 'ADMIN' ? ' assessment-admin-bank' : ''}${showStudentOverview ? ' student-assessment-overview' : ''}`}
    user={user} onLogout={() => setUser(null)}
    footer={showStudentOverview
      ? <footer className="student-assessment-footer"><p>Em có thể xem điểm và đáp án sau khi nộp bài.</p></footer>
      : undefined}>
    <section className={`assessment-heading${showStudentOverview ? ' student-assessment-heading' : ''}`}>
      <div>
        <h1 ref={isStudent ? studentHeading : undefined} tabIndex={isStudent ? -1 : undefined}>
          {activeAttempt ? 'Bài làm của em' : result ? 'Kết quả bài kiểm tra' : isStudent ? 'Bài kiểm tra của em' : user?.role === 'ADMIN' ? 'Ngân hàng câu hỏi' : 'Kiểm tra và đánh giá'}
        </h1>
        {activeAttempt && <p>{activeAttempt.assessment.durationMinutes ? `Em có ${activeAttempt.assessment.durationMinutes} phút để làm bài.` : 'Bài này không giới hạn thời gian.'} Em có thể lưu bài để làm tiếp sau hoặc nộp khi đã xong.</p>}
        {!activeAttempt && !result && submittedAttemptId == null && <p>{isStudent ? 'Làm bài thầy cô đã giao hoặc xem lại bài em đã nộp.' : user?.role === 'ADMIN' ? 'Quản lý câu hỏi trong chương trình học chung theo từng chủ đề và bài học.' : 'Soạn câu hỏi, giao đề cho lớp và xem bài làm của học sinh.'}</p>}
      </div>
      <span className="assessment-heading-mark" aria-hidden="true"><Icon name="clipboard" /></span>
    </section>
    {notice && <div className="assessment-notice" role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Đóng">×</button></div>}
    {actionError && !confirmSubmit && <p className="assessment-notice is-error" role="alert">{actionError}</p>}

    {activeAttempt && <section className="assessment-panel assessment-take"><div className="assessment-panel-title"><div><h2>{activeAttempt.assessment.title}</h2><p>{types[activeAttempt.assessment.type]}</p></div></div>
      {autosaveWarning && <p className="assessment-notice is-error" role="alert">{autosaveWarning}</p>}
      {currentQuestions.length > 0 && <nav className="assessment-answer-map" aria-label="Đi đến câu hỏi">
        <p><strong>{answeredCount}/{currentQuestions.length}</strong> câu đã trả lời</p>
        <ul>{currentQuestions.map((question, index) => {
          const answered = isQuestionAnswered(question, answerDrafts[question.id])
          return <li key={question.id}><a className={answered ? 'is-answered' : undefined}
            href={`#assessment-question-${question.id}`} aria-label={`Câu ${index + 1}, ${answered ? 'đã trả lời' : 'chưa trả lời'}`}>
            {index + 1}{answered && <span aria-hidden="true"> ✓</span>}
          </a></li>
        })}</ul>
      </nav>}
      <fieldset className="assessment-question-set" disabled={busy} aria-label="Các câu hỏi">
        {currentQuestions.map((question, index) => <QuestionCard key={question.id} question={question} index={index} draft={answerDrafts[question.id] || {}} onChange={update => setDraft(question.id, update)} />)}
      </fieldset>
      {!currentQuestions.length && <Empty text="Bài kiểm tra chưa có câu hỏi." />}
      <div className="assessment-actions">
        <button className="assessment-secondary" disabled={busy} onClick={saveDraft}>{attemptAction === 'save' ? 'Đang lưu…' : 'Lưu để làm sau'}</button>
        <button className="assessment-primary" disabled={busy} onClick={() => { setActionError(''); setConfirmSubmit(true) }}>Nộp bài</button>
      </div>
    </section>}

    {confirmSubmit && <Modal labelledBy="assessment-confirm-title" initialFocus="[data-assessment-cancel]" pending={busy} onClose={() => setConfirmSubmit(false)}>
      <div className="assessment-confirm">
        <h2 id="assessment-confirm-title">Em muốn nộp bài?</h2>
        <p>{answeredCount < currentQuestions.length
          ? `Em còn ${currentQuestions.length - answeredCount} câu chưa trả lời xong. Em có thể quay lại làm tiếp.`
          : 'Em đã trả lời tất cả các câu hỏi.'} Sau khi nộp, em sẽ xem được kết quả.</p>
        {actionError && <p className="assessment-notice is-error" role="alert">{actionError}</p>}
        <div className="assessment-actions">
          <button type="button" className="assessment-secondary" data-assessment-cancel disabled={busy} onClick={() => setConfirmSubmit(false)}>Làm tiếp</button>
          <button type="button" className="assessment-primary" disabled={busy} onClick={finishAttempt}>{busy ? 'Đang nộp bài…' : 'Xác nhận nộp'}</button>
        </div>
      </div>
    </Modal>}

    {result && <ResultCard result={result} isStudent={isStudent} headingRef={resultHeading} onClose={closeResult} />}
    {!result && submittedAttemptId != null && <section className="assessment-panel assessment-result" aria-busy={busy}>
      <h2>Đã nộp bài</h2>
      <p role="status">{busy ? 'Đang tải điểm và câu trả lời…' : 'Chưa mở được kết quả. Em có thể thử lại.'}</p>
      <div className="assessment-actions">
        <button className="assessment-secondary" disabled={busy} onClick={closeResult}>Về danh sách bài</button>
        <button className="assessment-primary" disabled={busy} onClick={() => openResult(submittedAttemptId)}>Tải lại kết quả</button>
      </div>
    </section>}

    {!result && isTeacher && <AssessmentSectionNavigation />}
    {canManageQuestionBank && <div className="assessment-teacher-grid" hidden={Boolean(result)}>
      <section className="assessment-panel"><PanelTitle title={editingQuestionId ? 'Sửa câu hỏi' : 'Tạo câu hỏi'} detail="Mỗi câu hỏi gắn với một bài học để phân tích kết quả." />
        {!questionSubjects.length ? <div className="assessment-private-subject-empty">
          <strong>{user?.role === 'ADMIN' ? 'Chưa có chương trình chung để tạo câu hỏi.' : 'Chưa có chương trình riêng để tạo câu hỏi.'}</strong>
          <span>{user?.role === 'ADMIN' ? 'Hãy tạo chương trình chung trước khi thêm câu hỏi.' : 'Hãy sao chép chương trình chung hoặc tạo chương trình của riêng bạn trước.'}</span>
          <Link to="/academic">Mở Chương trình học <span aria-hidden="true">→</span></Link>
        </div> : <div className="assessment-selects">
          <Select label={user?.role === 'ADMIN' ? 'Chương trình chung' : 'Chương trình riêng'} placeholder="Chọn chương trình" value={subjectId} items={questionSubjects} onChange={changeSubject} disabled={busy || Boolean(editingQuestionId)} />
          <Select label="Chủ đề" value={topicId} items={topics} onChange={changeTopic} disabled={busy || Boolean(editingQuestionId)} />
          <Select label="Bài học / kiến thức" value={lessonId} items={lessons} onChange={changeLesson} disabled={busy || Boolean(editingQuestionId)} />
        </div>}
        {lessonId ? <form className="assessment-form" onSubmit={saveQuestion}>
          <label>Nội dung câu hỏi<textarea required maxLength="4000" value={questionForm.content} onChange={e => setQuestionForm({ ...questionForm, content: e.target.value })} placeholder="Ví dụ: 8 + 7 bằng bao nhiêu?" /></label>
          <div className="assessment-form-row"><Select label="Dạng câu hỏi" value={questionForm.kind} items={[{ id: 'MULTIPLE_CHOICE', name: 'Trắc nghiệm' }, { id: 'FILL_BLANK', name: 'Điền khuyết' }, { id: 'SHORT_ANSWER', name: 'Trả lời ngắn' }]} onChange={changeQuestionKind} disabled={busy || Boolean(editingQuestionId)} /><Select label="Độ khó" value={questionForm.difficulty} items={[{ id: 'EASY', name: 'Dễ' }, { id: 'MEDIUM', name: 'Vừa' }, { id: 'HARD', name: 'Khó' }]} onChange={difficulty => setQuestionForm({ ...questionForm, difficulty })} /><label>Điểm<input type="number" min="0.1" max="100" step="0.1" required value={questionForm.score} onChange={e => setQuestionForm({ ...questionForm, score: e.target.value })} /></label></div>
          {questionForm.kind === 'MULTIPLE_CHOICE' && <div className="assessment-choice-builder"><label className="assessment-check"><input type="checkbox" checked={questionForm.allowMultiple} onChange={e => toggleMultipleAnswers(e.target.checked)} /> Cho phép chọn nhiều đáp án</label>{questionForm.options.map((option, index) => <div className="assessment-option-edit" key={index}><input required aria-label={`Lựa chọn ${index + 1}`} value={option.name} placeholder={`Lựa chọn ${index + 1}`} onChange={e => setQuestionForm({ ...questionForm, options: questionForm.options.map((item, i) => i === index ? { ...item, name: e.target.value } : item) })} /><label className="assessment-check"><input type={questionForm.allowMultiple ? "checkbox" : "radio"} name="correct-option" checked={option.correct} onChange={e => markCorrectOption(index, e.target.checked)} /> Đúng</label>{questionForm.options.length > 2 && <button type="button" className="assessment-remove" aria-label="Xóa lựa chọn" onClick={() => setQuestionForm({ ...questionForm, options: questionForm.options.filter((_, i) => i !== index) })}>×</button>}</div>)}<button type="button" className="assessment-text-button" onClick={() => setQuestionForm({ ...questionForm, options: [...questionForm.options, emptyOption()] })}>+ Thêm lựa chọn</button></div>}
          {questionForm.kind === 'FILL_BLANK' && <div className="assessment-choice-builder"><p className="assessment-field-label">Đáp án theo thứ tự ô trống</p>{questionForm.blanks.map((blank, index) => <div className="assessment-option-edit" key={blank.position ?? index}><input required aria-label={`Đáp án ô ${index + 1}`} value={blank.correctAnswer} placeholder={`Đáp án ô ${index + 1}`} onChange={e => setQuestionForm({ ...questionForm, blanks: questionForm.blanks.map((item, i) => i === index ? { correctAnswer: e.target.value } : item) })} />{questionForm.blanks.length > 1 && <button type="button" className="assessment-remove" aria-label="Xóa ô trống" onClick={() => setQuestionForm({ ...questionForm, blanks: questionForm.blanks.filter((_, i) => i !== index) })}>×</button>}</div>)}<button type="button" className="assessment-text-button" onClick={() => setQuestionForm({ ...questionForm, blanks: [...questionForm.blanks, { correctAnswer: '' }] })}>+ Thêm ô trống</button></div>}
          {questionForm.kind === 'SHORT_ANSWER' && <label>Đáp án chuẩn<input required value={questionForm.correctAnswer} onChange={e => setQuestionForm({ ...questionForm, correctAnswer: e.target.value })} /></label>}
          {questionForm.kind !== 'MULTIPLE_CHOICE' && <label className="assessment-check"><input type="checkbox" checked={questionForm.caseSensitive} onChange={e => setQuestionForm({ ...questionForm, caseSensitive: e.target.checked })} /> Phân biệt chữ hoa và chữ thường</label>}
          <label>Lời giải / gợi ý<textarea value={questionForm.explanation} onChange={e => setQuestionForm({ ...questionForm, explanation: e.target.value })} placeholder="Hiển thị sau khi học sinh nộp bài" /></label>
          <div className="assessment-question-form-actions"><button className="assessment-primary" disabled={busy}>{editingQuestionId ? 'Lưu thay đổi' : 'Thêm vào ngân hàng'}</button>{editingQuestionId && <button type="button" className="assessment-secondary" disabled={busy} onClick={() => { setEditingQuestionId(''); setQuestionForm(emptyQuestionForm()); setNotice('Đã hủy sửa câu hỏi.') }}>Hủy sửa</button>}</div>
        </form> : <Empty text="Tạo môn học, chủ đề và bài học trước khi thêm câu hỏi." />}
      </section>
      <section id="ngan-hang-cau-hoi" tabIndex={-1} className="assessment-panel"><PanelTitle title="Câu hỏi trong bài học" detail={isTeacher ? 'Chọn câu hỏi để đưa vào đề đang soạn.' : undefined} />
        {bank.length ? <div className="assessment-bank-list">{bank.map(question => {
          const details = <span><strong>{question.content}</strong><small>{question.kind === 'MULTIPLE_CHOICE' ? 'Trắc nghiệm' : question.kind === 'FILL_BLANK' ? 'Điền khuyết' : 'Trả lời ngắn'} · {question.difficulty === 'EASY' ? 'Dễ' : question.difficulty === 'MEDIUM' ? 'Vừa' : 'Khó'} · {question.score} điểm</small></span>
          return <article className="assessment-bank-item" key={question.id}>
            {isTeacher && <input type="checkbox" aria-label={`Chọn câu hỏi: ${question.content}`} checked={selectedQuestions.includes(question.id)} onChange={() => toggleId(setSelectedQuestions, question.id)} />}
            {details}
            <div className="assessment-bank-actions"><button type="button" className="assessment-secondary" disabled={busy} onClick={() => editQuestion(question.id)}>Sửa</button><button type="button" className="assessment-secondary" disabled={busy} onClick={() => removeQuestion(question)}>Xóa</button></div>
          </article>
        })}</div> : <Empty text="Bài học này chưa có câu hỏi trong ngân hàng." />}
        {isTeacher && <form id="soan-de" tabIndex={-1} className="assessment-form assessment-create-form" onSubmit={saveAssessment}><PanelTitle title="Soạn đề kiểm tra" detail="Các câu đã chọn được giữ lại khi đổi bài học. Mỗi lớp được chọn sẽ nhận một bản nháp riêng." />
          <label>Tên bài kiểm tra<input required maxLength="180" value={assessmentForm.title} onChange={e => setAssessmentForm({ ...assessmentForm, title: e.target.value })} placeholder="Ví dụ: Ôn tập phép cộng trong phạm vi 20" /></label>
          <div className="assessment-form-row"><Select label="Loại bài" value={assessmentForm.type} items={Object.entries(types).map(([id, name]) => ({ id, name }))} onChange={type => setAssessmentForm({ ...assessmentForm, type })} /><label>Thời gian (phút)<input type="number" min="1" max="240" value={assessmentForm.durationMinutes} onChange={e => setAssessmentForm({ ...assessmentForm, durationMinutes: e.target.value })} /></label><label>Số lượt làm tối đa<input type="number" min="1" value={assessmentForm.maxAttempts} onChange={e => setAssessmentForm({ ...assessmentForm, maxAttempts: e.target.value })} placeholder="Để trống nếu không giới hạn" /><small>Để trống nếu cho phép làm không giới hạn.</small></label></div>
          <div><p className="assessment-field-label">Tạo bản giao cho lớp</p><small className="assessment-muted">Đề gốc luôn được lưu trong kho. Mỗi lớp được chọn sẽ nhận một bản sao riêng để công bố.</small><div className="assessment-class-list">{classrooms.map(item => <label className="assessment-check" key={item.id}><input type="checkbox" checked={selectedClasses.includes(item.id)} onChange={() => toggleId(setSelectedClasses, item.id)} /> {item.name} · {item.schoolYear}</label>)}</div>{!classrooms.length && <small className="assessment-muted">Chưa có lớp; bạn vẫn có thể lưu đề vào kho.</small>}</div>
          <div className="assessment-form-footer"><span>{selectedCount} câu · {selectedClasses.length} lớp</span><button className="assessment-primary" disabled={busy || !selectedCount}>Lưu vào kho</button></div>
        </form>}
      </section>
      {isTeacher && <section id="kho-de" tabIndex={-1} className="assessment-panel assessment-tests"><PanelTitle title="Kho bài kiểm tra" detail="Mỗi lớp có một bản riêng để công bố." />
        {assessments.length ? <div className="assessment-class-assessment-groups">{classAssessmentGroups.map(group => <details className="assessment-class-assessment-group" key={group.id} open={classAssessmentGroups.length === 1}>
          <summary><span><strong>{group.name}</strong>{group.schoolYear && <small>{group.schoolYear}</small>}</span><b>{group.assessments.length} đề <i aria-hidden="true">⌄</i></b></summary>
          <div className="assessment-test-list">{group.assessments.map(test => <article className="assessment-test-item" key={test.id}>
            <div><strong>{test.title}</strong><small>{types[test.type]} · {test.questions.length} câu</small></div>
            <div className="assessment-test-actions"><span className={`assessment-status ${(test.published || (!test.sourceAssessmentId && !test.classroomIds?.length)) ? 'is-published' : ''}`}>{!test.sourceAssessmentId && !test.classroomIds?.length ? 'Trong kho' : test.published ? 'Đã giao' : 'Bản nháp riêng'}</span>
              <Link className="assessment-detail-link" to={`/assessments/${test.id}`}>Xem chi tiết <span aria-hidden="true">→</span></Link>
              {!test.published && (test.sourceAssessmentId || test.classroomIds?.length) && <button disabled={busy} className="assessment-secondary" onClick={() => safeAction(async () => { const updated = await publishAssessment(test.id); setAssessments(current => current.map(item => item.id === updated.id ? updated : item)); setNotice('Đã công bố bản kiểm tra riêng cho lớp.') })}>Công bố</button>}
              {!test.sourceAssessmentId && !test.classroomIds?.length && <button type="button" className="assessment-bank-delete" disabled={busy} onClick={() => {
                if (!window.confirm(`Xóa đề gốc “${test.title}” khỏi kho? Các bản đã giao cho lớp sẽ được giữ lại độc lập.`)) return
                safeAction(async () => {
                  await deleteAssessmentFromBank(test.id)
                  setAssessments(await getAssessments())
                  setNotice('Đã xóa đề gốc khỏi kho. Các bản đã giao và lịch sử làm bài vẫn được giữ.')
                })
              }}>Xóa khỏi kho</button>}
            </div>
          </article>)}</div>
        </details>)}</div> : <Empty text="Chưa có bài kiểm tra. Hãy tạo bản nháp đầu tiên." />}
      </section>}
      {isTeacher && <section id="ket-qua-hoc-sinh" tabIndex={-1} ref={historyHeading} className="assessment-panel assessment-tests assessment-results-filter">
          <PanelTitle title="Kết quả học sinh" detail="Chọn lớp và học sinh để xem các lần làm bài, điểm số và câu trả lời." />
          <div className="assessment-form-row assessment-result-selects">
            <Select label="Lớp học" placeholder="Chọn lớp học" value={resultClassId} items={classrooms} onChange={changeResultClass} />
            <Select label="Học sinh" placeholder={resultStudentsLoading ? 'Đang tải học sinh…' : 'Chọn học sinh'}
              value={resultStudentId} items={resultStudents} disabled={!resultClassId || resultStudentsLoading || !resultStudents.length}
              onChange={changeResultStudent} />
          </div>
          {teacherHistoryLoading ? <p className="assessment-results-state" role="status">Đang tải lịch sử kiểm tra…</p>
            : groupedTeacherHistory.length ? <div className="assessment-result-groups">{groupedTeacherHistory.map(group => <details className="assessment-result-group" key={group.id}>
              <summary><strong>{group.title}</strong><span>{group.attempts.length} lượt làm <i aria-hidden="true">⌄</i></span></summary>
              <div className="assessment-result-attempts">{group.attempts.map(item => <article className="assessment-test-item" key={item.id}>
                <div><strong>{item.studentName} · {new Date(item.submittedAt || item.startedAt).toLocaleDateString('vi-VN')}</strong>
                  <small>{item.status === 'SUBMITTED' ? `${item.totalScore}/${item.maxScore} điểm` : 'Đang làm'}</small></div>
                {item.status === 'SUBMITTED' && <button className="assessment-secondary" disabled={busy} onClick={() => openResult(item.id)}>Xem câu trả lời</button>}
              </article>)}</div>
            </details>)}</div>
              : !classrooms.length ? <Empty text="Tài khoản của bạn chưa được phân công lớp học." />
                : !resultClassId ? <Empty text="Chọn một lớp để tải danh sách học sinh." />
                  : resultStudentsLoading ? <p className="assessment-results-state" role="status">Đang tải học sinh trong lớp…</p>
                    : !resultStudents.length ? <Empty text="Lớp này chưa có học sinh." />
                      : !resultStudentId ? <Empty text="Chọn học sinh để xem lịch sử kiểm tra." />
                        : <Empty text="Học sinh này chưa có kết quả kiểm tra trong lớp đã chọn." />}
      </section>}
    </div>}

    {showStudentOverview && <StudentAssessmentOverview
      assessments={studentAssessments.items} history={studentHistory.items}
      assessmentsError={studentAssessments.failed} historyError={studentHistory.failed}
      retryAssessments={() => { setStudentAssessments(pendingStudentList); setAssessmentRevision(current => current + 1) }}
      retryHistory={() => { setStudentHistory(pendingStudentList); setHistoryRevision(current => current + 1) }}
      busy={busy} onOpenAttempt={openAttempt} onOpenResult={openResult} />}
    {user?.role !== 'ADMIN' && !showStudentOverview && <footer className="assessment-footer">Câu trả lời được chấm theo đáp án và quy tắc của từng dạng câu hỏi.</footer>}
  </WorkspacePage>
}

const assessmentSections = [
  ['ngan-hang-cau-hoi', 'Ngân hàng câu hỏi'], ['soan-de', 'Soạn đề'],
  ['kho-de', 'Kho đề'], ['ket-qua-hoc-sinh', 'Kết quả học sinh'],
]

function AssessmentSectionNavigation() {
  const nav = useRef(null)
  const [current, setCurrent] = useState(assessmentSections[0][0])
  useEffect(() => {
    let frame = 0
    const navigation = nav.current
    const shell = navigation?.closest('.assessment-shell')
    function updateOffset() {
      if (navigation && shell) shell.style.setProperty('--assessment-nav-offset', `${navigation.offsetHeight + 16}px`)
    }
    function update() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const threshold = (nav.current?.offsetHeight || 0) + 24
        const passed = assessmentSections.map(([id]) => ({ id, top: document.getElementById(id)?.getBoundingClientRect().top }))
          .filter(item => item.top != null && item.top <= threshold).sort((a, b) => b.top - a.top)
        const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
        setCurrent(atBottom ? assessmentSections.at(-1)[0] : passed[0]?.id || assessmentSections[0][0])
      })
    }
    updateOffset()
    update()
    const observer = new ResizeObserver(() => { updateOffset(); update() })
    if (navigation) observer.observe(navigation)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      shell?.style.removeProperty('--assessment-nav-offset')
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
  return <nav ref={nav} className="assessment-section-nav" aria-label="Công việc kiểm tra">
    {assessmentSections.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={current === id ? 'location' : undefined}
      onClick={() => setCurrent(id)}>{label}</a>)}
  </nav>
}

function Select({ label, value, items, onChange, placeholder = 'Chọn', disabled = false }) { return <label>{label}<select value={value} disabled={disabled} onChange={event => onChange(event.target.value)}><option value="">{placeholder}</option>{items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> }
function PanelTitle({ title, detail }) { return <header className="assessment-panel-title"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div></header> }
function Empty({ text }) { return <p className="assessment-empty">{text}</p> }

function questionPayload(question, drafts) {
  const draft = drafts[question.id] || {}
  if (question.kind === 'MULTIPLE_CHOICE') return { questionId: question.id, selectedOptionIds: draft.selectedOptionIds || [] }
  if (question.kind === 'FILL_BLANK') return { questionId: question.id, blankAnswers: blankValues(question, draft) }
  return { questionId: question.id, content: draft.content || '' }
}

function blankValues(question, draft) {
  return Array.from({ length: question.blankCount }, (_, index) => draft.blankAnswers?.[index] ?? '')
}

function isQuestionAnswered(question, draft = {}) {
  if (question.kind === 'MULTIPLE_CHOICE') return Boolean(draft.selectedOptionIds?.length)
  if (question.kind === 'FILL_BLANK') return question.blankCount > 0 && blankValues(question, draft).every(value => value.trim())
  return Boolean(draft.content?.trim())
}

function QuestionCard({ question, index, draft, onChange }) {
  const selected = draft.selectedOptionIds || []
  const blanks = blankValues(question, draft)
  return <article id={`assessment-question-${question.id}`} tabIndex={-1} className="assessment-question" aria-labelledby={`assessment-question-title-${question.id}`}><div className="assessment-question-heading"><span className="assessment-question-number">{index + 1}</span><div><h3 id={`assessment-question-title-${question.id}`}>{question.content}</h3><small>{question.score} điểm {question.allowMultiple ? '· Chọn tất cả đáp án đúng' : ''}</small></div></div>
    {question.kind === 'MULTIPLE_CHOICE' && <div className="assessment-option-list">{question.options.map(option => <label className={`assessment-option ${selected.includes(option.id) ? 'is-selected' : ''}`} key={option.id}><input type={question.allowMultiple ? 'checkbox' : 'radio'} name={`question-${question.id}`} checked={selected.includes(option.id)} onChange={() => onChange({ selectedOptionIds: question.allowMultiple ? (selected.includes(option.id) ? selected.filter(id => id !== option.id) : [...selected, option.id]) : [option.id] })} /><span>{option.name}</span></label>)}</div>}
    {question.kind === 'FILL_BLANK' && <div className="assessment-input-list">{blanks.map((value, i) => <label key={i}>Ô {i + 1}<input value={value} onChange={event => onChange({ blankAnswers: blanks.map((item, n) => n === i ? event.target.value : item) })} /></label>)}</div>}
    {question.kind === 'SHORT_ANSWER' && <label className="assessment-answer-input">Câu trả lời<input value={draft.content || ''} onChange={event => onChange({ content: event.target.value })} /></label>}
  </article>
}
function ResultCard({ result, isStudent, headingRef, onClose }) {
  const { attempt, answers } = result
  return <section className="assessment-panel assessment-result">
    <header className="assessment-result-head">
      <div><h2 tabIndex={-1} ref={headingRef}>{attempt.assessmentTitle || 'Bài luyện tập'}</h2>
        <p>{isStudent ? 'Điểm của em' : attempt.studentName}</p>
      </div>
      <div className="assessment-score">{attempt.totalScore}<small>trên {attempt.maxScore} điểm</small></div>
    </header>
    <PracticeFeedback feedback={attempt.practiceResult} />
    <div className="assessment-result-answers">
      <h3>Chi tiết từng câu</h3>
      {isStudent && result.answersRevealed === false && <p>Đáp án hiển thị khi em dùng hết số lượt được phép. Bài không giới hạn lượt sẽ giữ kín đáp án.</p>}
      {answers.map((answer, index) => <article className={`assessment-result-item ${answer.correct ? 'is-correct' : 'is-wrong'}`} key={answer.questionId}>
        <strong>{index + 1}. {answer.questionContent}</strong>
        <p><span className="assessment-answer-status">{answer.correct ? 'Đúng' : 'Chưa đúng'}</span> {answer.awardedScore}/{answer.score} điểm</p>
        <div>
          <span>{isStudent ? 'Câu trả lời của em' : 'Học sinh trả lời'}: {answer.submitted?.some(value => String(value ?? '').trim()) ? answer.submitted.map(value => value || 'Bỏ trống').join(' · ') : 'Chưa trả lời'}</span>
          {answer.expected?.length > 0 && <span>Đáp án: {answer.expected.join(' · ')}</span>}
        </div>
        {answer.explanation && <small>Giải thích: {answer.explanation}</small>}
      </article>)}
      {!answers.length && <Empty text="Chưa có chi tiết câu trả lời cho lượt này." />}
    </div>
    <button className="assessment-secondary" onClick={onClose}>{isStudent ? 'Về danh sách bài' : 'Về lịch sử làm bài'}</button>
  </section>
}
