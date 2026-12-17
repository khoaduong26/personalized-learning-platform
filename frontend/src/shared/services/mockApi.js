import fixture from '../../../tests/fixtures/mock-data.json'
import { aggregateLessonMastery, masteryDefaults } from '../utils/mastery.js'

const MODE_KEY = 'edulearn.mock.enabled'
const ACTOR_KEY = 'edulearn.mock.actor'
const clone = value => value == null ? value : structuredClone(value)
const state = clone(fixture)
const studentClassroomIds = studentId => state.classrooms.filter(item => item.studentIds.includes(studentId)).map(item => item.id)
const initialClassroom = studentId => {
  const ids = studentClassroomIds(studentId)
  return ids.length === 1 ? ids[0] : null
}
for (const profile of state.masteryProfiles) {
  for (const record of profile.records) record.classroomId ??= initialClassroom(profile.studentId)
}
for (const record of [...state.knowledgeGaps, ...state.studentErrors]) record.classroomId ??= initialClassroom(record.studentId)
const questionBank = new Map(state.assessments.flatMap(item => item.questions).map(question => [question.id, question]))
for (const exercise of state.generatedExercises) exercise.kind ??= 'MULTIPLE_CHOICE'
let nextId = 9900

function fail(status, message, code = 'MOCK_ERROR') {
  const error = new Error(message)
  error.status = status
  error.code = code
  error.fieldErrors = {}
  throw error
}

function actor() {
  const id = Number(window.sessionStorage.getItem(ACTOR_KEY))
  return state.actors.find(item => item.id === id) || null
}

function requireActor(roles = ['ADMIN', 'TEACHER', 'STUDENT']) {
  const current = actor()
  if (!current) fail(401, 'Hãy chọn một tài khoản demo để tiếp tục.', 'UNAUTHORIZED')
  if (!roles.includes(current.role)) fail(403, 'Tài khoản demo này không có quyền truy cập.', 'FORBIDDEN')
  return current
}

function withProfile(user) {
  return user && { ...user, avatarUrl: user.avatarUrl || '', phone: user.phone || '', address: user.address || '', city: user.city || '', passwordChangeAllowed: true }
}

function accountView({ id, fullName, email, phone = null, role, status, createdAt = null }) {
  return { id, fullName, email, phone, role, status, createdAt }
}

function manageAccounts(route, params, method, body) {
  const admin = requireActor(['ADMIN'])
  const [, , , , accountId, action] = route.split('/')
  if (!accountId && method === 'GET') {
    const keyword = (params.get('keyword') || '').toLowerCase()
    const role = params.get('role')
    const status = params.get('status')
    const page = Number(params.get('page') || 0)
    const size = Number(params.get('size') || 20)
    const matches = state.actors.filter(item => (
      (!role || item.role === role) && (!status || item.status === status)
      && [item.fullName, item.email].some(value => value.toLowerCase().includes(keyword))
    )).sort((first, second) => second.id - first.id)
    return { items: matches.slice(page * size, (page + 1) * size).map(accountView), page, size,
      totalElements: matches.length, totalPages: Math.ceil(matches.length / size) }
  }

  const account = accountId ? state.actors.find(item => item.id === Number(accountId)) : null
  if (accountId && !account) fail(404, 'Không tìm thấy tài khoản.', 'ACCOUNT_NOT_FOUND')
  if (account && !action && method === 'GET') return accountView(account)
  if (account && action === 'status' && method === 'PATCH') {
    if (account.id === admin.id && body.locked) fail(409, 'Bạn không thể tự khóa tài khoản.', 'SELF_LOCK')
    if (body.locked && account.status !== 'LOCKED') {
      account.statusBeforeLock = account.status
      account.status = 'LOCKED'
    } else if (!body.locked && account.status === 'LOCKED') {
      account.status = account.statusBeforeLock || 'ACTIVE'
      delete account.statusBeforeLock
    }
    return accountView(account)
  }
  if ((!accountId && method === 'POST') || (account && !action && method === 'PUT')) {
    const { fullName, phone, role } = body
    const email = body.email.trim().toLowerCase()
    if (state.actors.some(item => item.id !== account?.id && item.email === email)) {
      fail(409, 'Email đã được sử dụng.', 'EMAIL_EXISTS')
    }
    const fields = { fullName, email, phone, role }
    if (account) {
      if (account.role !== role) {
        if (account.id === admin.id) fail(409, 'Bạn không thể tự đổi vai trò quản trị.', 'SELF_ROLE_CHANGE')
        const assigned = state.classrooms.some(item => item.teacherId === account.id || item.studentIds.includes(account.id))
        if (assigned) fail(409, 'Không thể đổi vai trò khi tài khoản còn liên kết với lớp học.', 'ROLE_IN_USE')
      }
      Object.assign(account, fields)
      return accountView(account)
    }
    const created = { ...fields, id: nextId++, status: 'ACTIVE', createdAt: new Date().toISOString() }
    state.actors.push(created)
    return accountView(created)
  }
  fail(404, 'Không tìm thấy thao tác tài khoản.')
}

function lessonById(id) {
  return state.academic.lessons.find(item => item.id === Number(id))
}

function subjectView(subject) {
  return { ...subject, ownerId: subject.ownerId ?? null, shared: subject.ownerId == null,
    topicCount: state.academic.topics.filter(topic => topic.subjectId === subject.id).length }
}

function topicView(topic) {
  const subject = state.academic.subjects.find(item => item.id === topic.subjectId)
  return { ...topic, subjectName: subject?.name || '', lessonCount: state.academic.lessons.filter(item => item.topicId === topic.id).length }
}

function lessonView(lesson) {
  const topic = state.academic.topics.find(item => item.id === lesson.topicId)
  return { ...lesson, topicName: topic?.name || '', subjectName: topic ? topicView(topic).subjectName : '' }
}

function requireVisibleMockSubject(subjectId, current) {
  const subject = state.academic.subjects.find(item => item.id === Number(subjectId))
  const assignedToStudent = subject?.ownerId != null && state.classrooms.some(
    item => item.studentIds.includes(current.id) && item.subjectIds?.includes(subject.id)
  )
  if (!subject || (current.role === 'STUDENT' ? !assignedToStudent :
    current.role !== 'ADMIN' && subject.ownerId != null && subject.ownerId !== current.id)) {
    fail(404, 'Không tìm thấy chương trình học.')
  }
  return subject
}

function requireEditableMockSubject(subjectId, current) {
  const subject = requireVisibleMockSubject(subjectId, current)
  if (current.role !== 'ADMIN' && subject.ownerId == null) fail(409, 'Chương trình chung chỉ đọc. Hãy lưu về bản riêng để chỉnh sửa.')
  return subject
}

function questionView(question) {
  return {
    id: question.id,
    content: question.content,
    difficulty: question.difficulty,
    score: question.score,
    lessonId: question.lessonId,
    kind: question.kind,
    allowMultiple: Boolean(question.allowMultiple),
    options: (question.options || []).map(({ id, name, displayOrder }) => ({ id, name, displayOrder })),
    blankCount: question.blankCount || question.expectedAnswers?.length || 0,
  }
}

function assessmentView(assessment) {
  const classrooms = state.classrooms.filter(item => assessment.classroomIds.includes(item.id))
  const teacher = state.actors.find(item => item.id === assessment.teacherId)
  return {
    ...assessment,
    teacherName: teacher?.fullName || '',
    classroomNames: classrooms.map(item => item.name),
    questions: assessment.questions.map(questionView),
  }
}

function pathView(path) {
  const steps = path.steps.map(step => ({
    ...step,
    order: step.stepOrder,
    lessonDescription: lessonById(step.lessonId)?.description || '',
  }))
  const completed = steps.filter(step => step.status === 'COMPLETED').length
  return { ...path, steps, progress: { completed, total: steps.length, percentage: steps.length ? Math.round(completed * 100 / steps.length) : 0 } }
}

function teacherClassroomIds(user) {
  return user.role === 'ADMIN'
    ? state.classrooms.map(item => item.id)
    : state.classrooms.filter(item => item.teacherId === user.id).map(item => item.id)
}

function studentsFor(classroomId) {
  const classroom = state.classrooms.find(item => item.id === Number(classroomId))
  return state.students.filter(item => classroom?.studentIds.includes(item.id))
}

function exerciseQuestion(item) {
  return { ...item, id: item.questionId, kind: item.kind || 'MULTIPLE_CHOICE' }
}

function attemptSummary(attempt) {
  const assessment = state.assessments.find(item => item.id === attempt.assessmentId)
  const exercise = state.generatedExercises.find(item => item.questionId === attempt.exerciseQuestionIds?.[0])
  const questions = assignedQuestions(attempt)
  return {
    id: attempt.id,
    practiceResult: attempt.practiceResult ?? null,
    assessmentId: attempt.assessmentId ?? null,
    assessmentTitle: assessment?.title || (exercise ? 'Bài tập ôn luyện' : ''),
    learningStepId: attempt.learningStepId ?? null,
    studentId: attempt.studentId,
    studentName: state.actors.find(item => item.id === attempt.studentId)?.fullName || '',
    status: attempt.status,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt || null,
    totalScore: attempt.status === 'SUBMITTED' ? attempt.totalScore : 0,
    maxScore: questions.reduce((sum, question) => sum + Number(question.score || 0), 0),
  }
}

function answerExpected(question) {
  if (question.kind === 'MULTIPLE_CHOICE') return question.options.filter(option => option.correct || question.correctOptionIds?.includes(option.id)).sort((a, b) => a.displayOrder - b.displayOrder).map(option => option.name)
  return question.expectedAnswers || (question.correctAnswer ? [question.correctAnswer] : [])
}

function assignedQuestions(attempt) {
  if (attempt.assigned) return attempt.assigned
  if (attempt.assessmentId) return state.assessments.find(item => item.id === attempt.assessmentId)?.questions || []
  return state.generatedExercises.filter(item => attempt.exerciseQuestionIds?.includes(item.questionId)).map(exerciseQuestion)
}

function questionForAttempt(attempt, questionId) {
  return assignedQuestions(attempt).find(question => question.id === Number(questionId))
}

function answerDraftView(answer) {
  return { questionId: answer.questionId, selectedOptionIds: answer.selectedOptionIds || [], blankAnswers: answer.blankAnswers || [], content: answer.content ?? null }
}

function resultView(attempt) {
  const summary = attemptSummary(attempt)
  const questions = assignedQuestions(attempt)
  const assessment = state.assessments.find(item => item.id === attempt.assessmentId)
  const submittedCount = state.attempts.filter(item => item.assessmentId === attempt.assessmentId
    && item.studentId === attempt.studentId && item.status === 'SUBMITTED').length
  const reveal = actor()?.role !== 'STUDENT' || !assessment
    || (assessment.maxAttempts != null && submittedCount >= assessment.maxAttempts)
  return {
    attempt: summary,
    answersRevealed: reveal,
    answers: questions.map(question => {
      const answer = attempt.answers.find(item => item.questionId === question.id)
      const selected = (answer?.selectedOptionIds || []).map(id => question.options?.find(option => option.id === id)?.name).filter(Boolean)
      const submitted = question.kind === 'MULTIPLE_CHOICE' ? selected : question.kind === 'FILL_BLANK' ? answer?.blankAnswers || [] : answer?.content ? [answer.content] : []
      return {
        questionId: question.id,
        questionContent: question.content,
        kind: question.kind,
        correct: Boolean(answer?.correct),
        score: question.score,
        awardedScore: answer?.awardedScore || 0,
        submitted,
        expected: reveal ? answerExpected(question) : [],
        explanation: reveal ? question.explanation || '' : '',
      }
    }),
  }
}

function publishAttempt(attempt) {
  const questions = assignedQuestions(attempt)
  attempt.totalScore = 0
  for (const question of questions) {
    const answer = attempt.answers.find(item => item.questionId === question.id)
    const expected = question.kind === 'MULTIPLE_CHOICE'
      ? question.options.filter(option => option.correct || question.correctOptionIds?.includes(option.id)).map(option => option.id)
      : answerExpected(question).map(value => String(value).trim().toLocaleLowerCase())
    const actual = question.kind === 'MULTIPLE_CHOICE'
      ? answer?.selectedOptionIds || []
      : (question.kind === 'FILL_BLANK' ? answer?.blankAnswers || [] : answer?.content ? [answer.content] : []).map(value => String(value).trim().toLocaleLowerCase())
    const correct = expected.length > 0 && expected.length === actual.length && expected.every((value, index) =>
      question.kind === 'MULTIPLE_CHOICE' ? actual.includes(value) : value !== '' && actual[index] === value)
    if (answer) {
      answer.correct = correct
      answer.awardedScore = correct ? question.score : 0
    }
    attempt.totalScore += correct ? Number(question.score || 0) : 0
  }
  attempt.status = 'SUBMITTED'
  attempt.submittedAt = new Date().toISOString()
  return attempt
}

function masteryLevelForScore(score) {
  if (score >= 90) return 'MASTERED'
  if (score >= masteryDefaults.gapThreshold) return 'PROFICIENT'
  if (score >= 50) return 'DEVELOPING'
  return 'BEGINNING'
}

function updateMockLearningData(attempt) {
  const questions = assignedQuestions(attempt)
  const byLesson = new Map()
  for (const question of questions) {
    const lessonQuestions = byLesson.get(question.lessonId) || []
    lessonQuestions.push(question)
    byLesson.set(question.lessonId, lessonQuestions)
  }

  const studentId = attempt.studentId
  const classroomId = attemptClassroomIds(attempt)[0] ?? null
  const recordedAt = attempt.submittedAt
  for (const [lessonId, lessonQuestions] of byLesson) {
    const correct = lessonQuestions.filter(question => attempt.answers.find(answer => answer.questionId === question.id)?.correct).length
    const attemptScore = 100 * correct / lessonQuestions.length
    let profile = state.masteryProfiles.find(item => item.studentId === studentId)
    if (!profile) {
      profile = { studentId, records: [] }
      state.masteryProfiles.push(profile)
    }
    let record = profile.records.find(item => item.lessonId === lessonId && item.classroomId === classroomId)
    const existed = Boolean(record)
    if (!record) {
      record = { id: nextId++, studentId, classroomId, lessonId, score: 0, level: 'NOT_STARTED', confidence: 0 }
      profile.records.push(record)
    }
    const triggerSource = attempt.assessmentId
      ? `ASSESSMENT_${attempt.id}`
      : `LEARNING_STEP_${attempt.learningStepId}_ATTEMPT_${attempt.id}`
    if (state.masteryHistory.some(item => item.masteryId === record.id && item.triggerSource === triggerSource)) continue

    const oldScore = existed ? Number(record.score) : null
    const newScore = existed ? (oldScore + attemptScore) / 2 : attemptScore
    const previousEvidence = state.masteryHistory.filter(item => item.masteryId === record.id).length
    record.score = newScore
    record.level = masteryLevelForScore(newScore)
    record.confidence = Math.min(1, (previousEvidence + 1) / 5)
    const answered = new Set(record.answeredIds || [])
    for (const answer of attempt.answers) {
      if (!lessonQuestions.some(question => question.id === answer.questionId)) continue
      if (answer.content?.trim() || answer.selectedOptionIds?.length || answer.blankAnswers?.some(value => value.trim())) {
        answered.add(answer.questionId)
      }
    }
    record.answeredIds = [...answered]
    record.evidenceCount = (record.evidenceCount ?? 0) + 1
    record.distinctQuestionCount = answered.size
    record.sufficientEvidence = record.evidenceCount >= masteryDefaults.minValidAttempts
      && answered.size >= masteryDefaults.minDistinctQuestions
    record.lastUpdated = recordedAt
    state.masteryHistory.push({
      id: nextId++, masteryId: record.id, oldScore, newScore, recordedAt, triggerSource,
    })

    const incorrectAnswers = lessonQuestions
      .map(question => ({ question, answer: attempt.answers.find(item => item.questionId === question.id) }))
      .filter(item => item.answer && !item.answer.correct)
    for (const { answer } of incorrectAnswers) {
      if (state.studentErrors.some(item => item.answerId === answer.id)) continue
      answer.id ||= nextId++
      state.studentErrors.push({
        id: nextId++, studentId, classroomId, lessonId, answerId: answer.id,
        errorType: 'Câu trả lời chưa chính xác',
        description: 'Câu trả lời chưa đạt đáp án chuẩn. Cần giáo viên xem lại cách làm để xác định nguyên nhân cụ thể.',
        createdAt: recordedAt,
      })
    }

    let gap = state.knowledgeGaps.find(item => item.studentId === studentId && item.lessonId === lessonId && item.classroomId === classroomId)
    const active = state.learningPaths.filter(path => !path.deleted && path.studentId === studentId
      && path.classroomId === classroomId && path.status === 'ACTIVE')
    if (newScore < masteryDefaults.gapThreshold) {
      if (!gap) {
        gap = { id: nextId++, studentId, classroomId, lessonId, identifiedAt: recordedAt }
        state.knowledgeGaps.push(gap)
      }
      gap.priority = newScore < 40 ? 'HIGH' : newScore < 60 ? 'MEDIUM' : 'LOW'
      gap.rootCause = 'Điểm thành thạo dưới ' + masteryDefaults.gapThreshold + '/100.'
      gap.status = active.some(path => path.steps.some(step => step.lessonId === lessonId && step.status !== 'COMPLETED'))
        ? 'IN_REMEDIATION' : 'IDENTIFIED'
    } else if (gap && gap.status !== 'RESOLVED') {
      if (record.sufficientEvidence) gap.status = 'RESOLVED'
      gap.rootCause = record.sufficientEvidence ? 'Đã đạt ngưỡng và đủ bằng chứng.' : 'Cần thêm bài đánh giá để xác nhận.'
    }

    const path = active.find(item => item.steps.some(step => step.id === attempt.learningStepId))
    const step = path?.steps.find(item => item.id === attempt.learningStepId && item.lessonId === lessonId)
    if (!step || step.status !== 'IN_PROGRESS') continue
    const practiceTarget = step.targetScore ?? masteryDefaults.gapThreshold
    const blockers = []
    if (attemptScore < practiceTarget) blockers.push('LOW_ATTEMPT')
    if (newScore < masteryDefaults.gapThreshold) blockers.push('LOW_MASTERY')
    if (!record.sufficientEvidence) blockers.push('INSUFFICIENT_EVIDENCE')
    if (gap && gap.status !== 'RESOLVED') blockers.push('OPEN_GAP')
    const pending = path.steps.filter(item => item.status !== 'COMPLETED').sort((a, b) => a.stepOrder - b.stepOrder)
    if (pending[0] !== step) blockers.push('EARLIER_STEP')
    if (!blockers.length) {
      step.status = 'COMPLETED'
      if (pending.length === 1) path.status = 'COMPLETED'
      else if (pending[1].status === 'LOCKED') pending[1].status = 'IN_PROGRESS'
      path.version += 1
      path.updatedAt = recordedAt
    }
    attempt.practiceResult = {
      attemptScore, practiceTarget, masteryScore: newScore, masteryLevel: record.level,
      evidenceCount: record.evidenceCount, distinctQuestionCount: record.distinctQuestionCount,
      sufficientEvidence: record.sufficientEvidence, gapStatus: gap?.status ?? null,
      stepStatus: step.status, blockers: blockers.join(','),
    }
  }
  if (attempt.assessmentId != null && classroomId != null && !state.knowledgeGaps.some(gap =>
    gap.studentId === studentId && gap.classroomId === classroomId && gap.status !== 'RESOLVED')) {
    for (const path of state.learningPaths) {
      if (path.studentId === studentId && path.classroomId === classroomId && path.status === 'ACTIVE') {
        path.status = 'ARCHIVED'; path.updatedAt = recordedAt
      }
    }
  }
}

function mockQuestion(input) {
  const options = (input.options || []).map((option, index) => ({ ...option, id: nextId++, displayOrder: option.displayOrder ?? index }))
  return {
    ...input,
    id: nextId++,
    lessonId: Number(input.lessonId),
    options,
    blankCount: input.blanks?.length || 0,
    expectedAnswers: input.kind === 'FILL_BLANK' ? (input.blanks || []).map(item => item.correctAnswer) : input.correctAnswer ? [input.correctAnswer] : [],
    isAiGenerated: false,
    approvalStatus: null,
  }
}

function requireQuestionLesson(lessonId, user) {
  const lesson = lessonById(lessonId)
  if (!lesson) fail(404, 'Không tìm thấy bài học.')
  const topic = state.academic.topics.find(item => item.id === lesson.topicId)
  const subject = state.academic.subjects.find(item => item.id === topic?.subjectId)
  const allowed = subject && (user.role === 'ADMIN' ? subject.ownerId == null : subject.ownerId === user.id)
  if (!allowed) fail(403, 'Bạn không có quyền quản lý câu hỏi của bài học này.')
}

function addAssessmentCopy(master, classroomId) {
  const copy = { ...master, id: nextId++, sourceAssessmentId: master.id, classroomIds: [classroomId], published: false }
  state.assessments.unshift(copy)
  return assessmentView(copy)
}

function assessmentClassroomIds(ids, user) {
  const selected = [...new Set(ids || [])]
  const allowed = teacherClassroomIds(user)
  if (selected.some(id => !allowed.includes(id))) fail(403, 'Bạn không có quyền giao đề cho lớp đã chọn.')
  return selected
}

function attemptClassroomIds(attempt) {
  if (attempt.classroomId != null) return [attempt.classroomId]
  if (attempt.assessmentId != null) return state.assessments.find(item => item.id === attempt.assessmentId)?.classroomIds || []
  const path = state.learningPaths.find(item => item.steps.some(step => step.id === attempt.learningStepId))
  return path?.classroomId == null ? [] : [path.classroomId]
}

function exerciseView(item) {
  const path = state.learningPaths.find(path => path.steps.some(step => step.id === item.learningStepId))
  return {
    id: item.questionId,
    questionId: item.questionId,
    learningStepId: item.learningStepId,
    lessonId: item.lessonId,
    content: item.content,
    difficulty: item.difficulty,
    score: item.score,
    kind: item.kind,
    allowMultiple: Boolean(item.allowMultiple),
    options: clone(item.options || []),
    blankCount: item.blankCount || 0,
    expectedAnswers: clone(item.expectedAnswers || []),
    explanation: item.explanation || '',
    studentId: path?.studentId,
    studentName: state.students.find(student => student.id === path?.studentId)?.fullName,
    classroomId: path?.classroomId,
    classroomName: state.classrooms.find(classroom => classroom.id === path?.classroomId)?.name,
    isAiGenerated: item.isAiGenerated ?? true,
    aiGenerated: item.isAiGenerated ?? true,
    approvalStatus: item.approvalStatus,
    status: item.approvalStatus,
  }
}

function requireDistinctExercise(stepId, content) {
  const normalize = text => text.trim().replace(/\s+/g, ' ').toLowerCase()
  if (state.generatedExercises.some(item => item.learningStepId === stepId
    && item.approvalStatus === 'APPROVED' && normalize(item.content) === normalize(content))) {
    fail(400, 'Bước học đã có câu hỏi này. Hãy thay đổi nội dung trước khi giao.')
  }
}

function getMockExerciseStep(stepId, user) {
  const path = state.learningPaths.find(item => !item.deleted && item.steps.some(step => step.id === stepId))
  const step = path?.steps.find(item => item.id === stepId)
  if (!step) fail(404, 'Không tìm thấy bước học.')
  if (user.role === 'STUDENT' && path.studentId !== user.id
    || user.role === 'TEACHER' && !teacherClassroomIds(user).includes(path.classroomId)) fail(403, 'Bạn không có quyền mở bước học này.')
  return step
}

export async function mockRequest(path, { method = 'GET', body, signal } = {}) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  const url = new URL(path, window.location.origin)
  const route = url.pathname
  const current = actor()

  if (route === '/api/auth/csrf' || route === '/api/csrf') return { headerName: 'X-CSRF-TOKEN', token: 'mock-csrf-token' }
  if (route === '/api/auth/options') return { googleEnabled: false, emailEnabled: true }
  if (route === '/api/auth/login' && method === 'POST') {
    const selected = state.actors.find(item => item.email.toLowerCase() === String(body?.email || '').trim().toLowerCase())
    if (!selected) fail(401, 'Không tìm thấy tài khoản demo.', 'INVALID_CREDENTIALS')
    if (selected.status === 'LOCKED') fail(403, 'Tài khoản đã bị khóa.', 'ACCOUNT_LOCKED')
    window.sessionStorage.setItem(MODE_KEY, '1')
    window.sessionStorage.setItem(ACTOR_KEY, String(selected.id))
    return withProfile(selected)
  }
  if (route === '/api/auth/logout' && method === 'POST') { window.sessionStorage.removeItem(ACTOR_KEY); return null }
  if (method === 'GET' && (route === '/api/auth/me' || route === '/api/auth/session' || route === '/api/auth/registration-session' || route === '/api/users/me')) {
    if (!current) fail(401, 'Hãy chọn một tài khoản demo để tiếp tục.', 'UNAUTHORIZED')
    return withProfile(current)
  }
  if (route.startsWith('/api/auth/register') || route.startsWith('/api/auth/verify-otp') || route.startsWith('/api/auth/resend-otp')) fail(400, 'Đăng ký/OTP chưa được mô phỏng trong chế độ demo.')
  if (route === '/api/auth/forgot-password' || route === '/api/auth/verify-reset-otp' || route === '/api/auth/reset-password') {
    fail(400, 'Chức năng quên mật khẩu cần kết nối backend và dịch vụ email.')
  }
  if (!current) fail(401, 'Hãy chọn một tài khoản demo để tiếp tục.', 'UNAUTHORIZED')

  if (/^\/api\/admin\/accounts(?:\/\d+(?:\/status)?)?$/.test(route)) {
    return manageAccounts(route, url.searchParams, method, body)
  }

  if (route === '/api/users/me' && method === 'PUT') {
    Object.assign(current, body)
    return withProfile(current)
  }
  if (route === '/api/users/me/password' && method === 'PUT') return null
  if (route === '/api/users/me/avatar' && method === 'POST') {
    current.avatarUrl = '/math-bunny.svg'
    return { avatarUrl: current.avatarUrl }
  }

  if (route === '/api/classrooms/teachers') {
    requireActor(['ADMIN'])
    return state.actors.filter(item => item.role === 'TEACHER').map(({ id, fullName, email }) => ({ id, fullName, email }))
  }
  if (route === '/api/classrooms' && method === 'GET') {
    requireActor(['ADMIN', 'TEACHER'])
    return state.classrooms.filter(item => teacherClassroomIds(current).includes(item.id)).map(item => ({ ...item, studentCount: item.studentIds.length }))
  }
  if (route === '/api/classrooms' && method === 'POST') {
    const user = requireActor(['ADMIN', 'TEACHER'])
    const teacherId = user.role === 'ADMIN' ? Number(body.teacherId) : user.id
    const newClass = { id: nextId++, name: body.name, schoolYear: body.schoolYear, teacherId, teacherName: state.actors.find(item => item.id === teacherId)?.fullName || user.fullName, studentIds: [], studentCount: 0, subjectIds: body.subjectIds || [] }
    state.classrooms.push(newClass)
    return clone(newClass)
  }
  let match = route.match(/^\/api\/classrooms\/(\d+)$/)
  if (match && (method === 'PUT' || method === 'DELETE')) {
    const user = requireActor(['ADMIN', 'TEACHER'])
    const classroom = state.classrooms.find(item => item.id === Number(match[1]) && teacherClassroomIds(user).includes(item.id))
    if (!classroom) fail(404, 'Không tìm thấy lớp học.')
    if (method === 'DELETE') {
      state.classrooms = state.classrooms.filter(item => item.id !== classroom.id)
      for (const student of state.students) {
        if (student.classroomId === classroom.id) student.classroomId = null
      }
      return null
    }
    Object.assign(classroom, body)
    return { ...classroom, studentCount: classroom.studentIds.length }
  }
  match = route.match(/^\/api\/classrooms\/(\d+)\/students$/)
  if (match && method === 'GET') {
    const user = requireActor(['ADMIN', 'TEACHER'])
    if (!teacherClassroomIds(user).includes(Number(match[1]))) fail(403, 'Bạn không có quyền xem lớp này.')
    const needle = (url.searchParams.get('search') || '').toLocaleLowerCase()
    return studentsFor(match[1]).filter(item => `${item.fullName} ${item.email}`.toLocaleLowerCase().includes(needle))
  }
  if (match && method === 'POST') {
    const user = requireActor(['ADMIN', 'TEACHER'])
    const classroom = state.classrooms.find(item => item.id === Number(match[1]) && teacherClassroomIds(user).includes(item.id))
    const student = state.students.find(item => item.id === Number(body.studentId))
    if (!classroom || !student) fail(404, 'Không tìm thấy lớp hoặc học sinh.')
    if (!classroom.studentIds.includes(student.id)) classroom.studentIds.push(student.id)
    student.classroomId = classroom.id
    return clone(student)
  }
  match = route.match(/^\/api\/classrooms\/(\d+)\/students\/(\d+)$/)
  if (match && method === 'DELETE') {
    requireActor(['ADMIN', 'TEACHER'])
    const classroom = state.classrooms.find(item => item.id === Number(match[1]))
    if (classroom) classroom.studentIds = classroom.studentIds.filter(id => id !== Number(match[2]))
    const student = state.students.find(item => item.id === Number(match[2]))
    if (student) student.classroomId = null
    return null
  }
  if (route === '/api/students/candidates') {
    requireActor(['ADMIN', 'TEACHER'])
    const email = (url.searchParams.get('email') || '').toLocaleLowerCase()
    return state.students.filter(item => item.email.toLocaleLowerCase() === email && item.classroomId == null)
  }
  match = route.match(/^\/api\/students\/(\d+)$/)
  if (match && method === 'PATCH') {
    requireActor(['ADMIN', 'TEACHER'])
    const student = state.students.find(item => item.id === Number(match[1]))
    if (!student) fail(404, 'Không tìm thấy học sinh.')
    Object.assign(student, body)
    return clone(student)
  }

  if (route === '/api/subjects') {
    const current = requireActor()
    if (method === 'GET') return state.academic.subjects
      .filter(item => current.role === 'ADMIN' || item.ownerId == null || item.ownerId === current.id)
      .map(subjectView)
    requireActor(['ADMIN', 'TEACHER'])
    const item = { id: nextId++, name: body.name, ownerId: current.role === 'ADMIN' ? null : current.id }
    state.academic.subjects.push(item)
    return subjectView(item)
  }
  if (route === '/api/subjects/student/classrooms' && method === 'GET') {
    const student = requireActor(['STUDENT'])
    return state.classrooms.filter(item => item.studentIds.includes(student.id)).map(item => ({
      classroomId: item.id, classroomName: item.name, schoolYear: item.schoolYear,
      programs: state.academic.subjects.filter(subject => subject.ownerId != null && item.subjectIds?.includes(subject.id)).map(subjectView),
    }))
  }
  match = route.match(/^\/api\/subjects\/(\d+)\/classrooms$/)
  if (match && ['GET', 'PUT'].includes(method)) {
    const teacher = requireActor(['TEACHER'])
    const id = Number(match[1])
    const subject = state.academic.subjects.find(item => item.id === id && item.ownerId === teacher.id)
    if (!subject) fail(404, 'Không tìm thấy chương trình riêng.')
    const owned = state.classrooms.filter(item => item.teacherId === teacher.id)
    if (method === 'PUT') {
      const ids = new Set(body.classroomIds)
      if ([...ids].some(classroomId => !owned.some(item => item.id === classroomId))) fail(404, 'Không tìm thấy lớp đã chọn.')
      for (const classroom of owned) {
        classroom.subjectIds = (classroom.subjectIds || []).filter(value => value !== id)
        if (ids.has(classroom.id)) classroom.subjectIds.push(id)
      }
    }
    return owned.map(item => ({
      classroomId: item.id, classroomName: item.name, schoolYear: item.schoolYear, assigned: Boolean(item.subjectIds?.includes(id)),
    }))
  }
  match = route.match(/^\/api\/subjects\/(\d+)\/copy$/)
  if (match && method === 'POST') {
    const current = requireActor(['TEACHER'])
    const source = state.academic.subjects.find(value => value.id === Number(match[1]))
    if (!source || source.ownerId != null) fail(404, 'Không tìm thấy chương trình chung.')
    if (state.academic.subjects.some(value => value.ownerId === current.id && value.name === source.name)) fail(409, 'Bạn đã có bản riêng của môn học này.')
    const copy = { id: nextId++, name: source.name, ownerId: current.id }
    state.academic.subjects.push(copy)
    state.academic.topics.filter(value => value.subjectId === source.id).forEach(value => {
      const topic = { ...value, id: nextId++, subjectId: copy.id }
      state.academic.topics.push(topic)
      state.academic.lessons.filter(lesson => lesson.topicId === value.id).forEach(lesson => state.academic.lessons.push({
        ...lesson, id: nextId++, topicId: topic.id, subjectId: copy.id,
      }))
    })
    return subjectView(copy)
  }
  match = route.match(/^\/api\/subjects\/(\d+)$/)
  if (match) {
    const current = requireActor(['ADMIN', 'TEACHER'])
    const item = state.academic.subjects.find(value => value.id === Number(match[1]))
    if (!item) fail(404, 'Không tìm thấy môn học.')
    if (current.role !== 'ADMIN' && item.ownerId !== current.id) fail(409, 'Chương trình chung chỉ đọc. Hãy lưu về bản riêng để chỉnh sửa.')
    if (method === 'PUT') { item.name = body.name; return subjectView(item) }
    if (method === 'DELETE') {
      const topicIds = state.academic.topics.filter(value => value.subjectId === item.id).map(value => value.id)
      state.academic.subjects = state.academic.subjects.filter(value => value.id !== item.id)
      state.academic.topics = state.academic.topics.filter(value => value.subjectId !== item.id)
      state.academic.lessons = state.academic.lessons.filter(value => !topicIds.includes(value.topicId))
      return null
    }
  }
  if (route === '/api/topics') {
    const current = requireActor()
    if (method === 'GET') {
      const subjectId = Number(url.searchParams.get('subjectId'))
      requireVisibleMockSubject(subjectId, current)
      return state.academic.topics.filter(item => item.subjectId === subjectId).map(topicView)
    }
    requireActor(['ADMIN', 'TEACHER'])
    requireEditableMockSubject(body.subjectId, current)
    const item = { id: nextId++, name: body.name, subjectId: Number(body.subjectId) }
    state.academic.topics.push(item)
    return topicView(item)
  }
  match = route.match(/^\/api\/topics\/(\d+)$/)
  if (match) {
    const current = requireActor(['ADMIN', 'TEACHER'])
    const item = state.academic.topics.find(value => value.id === Number(match[1]))
    if (!item) fail(404, 'Không tìm thấy chủ đề.')
    requireEditableMockSubject(item.subjectId, current)
    if (method === 'PUT') { requireEditableMockSubject(body.subjectId, current); Object.assign(item, body, { subjectId: Number(body.subjectId) }); return topicView(item) }
    if (method === 'DELETE') { state.academic.topics = state.academic.topics.filter(value => value.id !== item.id); state.academic.lessons = state.academic.lessons.filter(value => value.topicId !== item.id); return null }
  }
  if (route === '/api/lessons') {
    const current = requireActor()
    if (method === 'GET') {
      const topicId = Number(url.searchParams.get('topicId'))
      const topic = state.academic.topics.find(item => item.id === topicId)
      if (!topic) fail(404, 'Không tìm thấy chủ đề.')
      requireVisibleMockSubject(topic.subjectId, current)
      return state.academic.lessons.filter(item => item.topicId === topicId).map(lessonView)
    }
    requireActor(['ADMIN', 'TEACHER'])
    const targetTopic = state.academic.topics.find(item => item.id === Number(body.topicId))
    if (!targetTopic) fail(404, 'Không tìm thấy chủ đề.')
    requireEditableMockSubject(targetTopic.subjectId, current)
    const item = {
      id: nextId++,
      name: body.name,
      description: body.description || '',
      learningContent: body.learningContent || '',
      images: body.images || [],
      topicId: Number(body.topicId),
      subjectId: state.academic.topics.find(topic => topic.id === Number(body.topicId))?.subjectId,
    }
    state.academic.lessons.push(item)
    return lessonView(item)
  }
  match = route.match(/^\/api\/lessons\/(\d+)\/images$/)
  if (match && method === 'POST') {
    const current = requireActor(['ADMIN', 'TEACHER'])
    const item = state.academic.lessons.find(value => value.id === Number(match[1]))
    if (!item) fail(404, 'Không tìm thấy bài học.')
    const topic = state.academic.topics.find(value => value.id === item.topicId)
    if (!topic) fail(404, 'Không tìm thấy chủ đề.')
    requireEditableMockSubject(topic.subjectId, current)
    return { url: '/math-bunny.svg' }
  }
  match = route.match(/^\/api\/lessons\/(\d+)$/)
  if (match) {
    const current = method === 'GET' ? requireActor() : requireActor(['ADMIN', 'TEACHER'])
    const item = state.academic.lessons.find(value => value.id === Number(match[1]))
    if (!item) fail(404, 'Không tìm thấy bài học.')
    const oldTopic = state.academic.topics.find(value => value.id === item.topicId)
    if (!oldTopic) fail(404, 'Không tìm thấy chủ đề.')
    if (method === 'GET') {
      requireVisibleMockSubject(oldTopic.subjectId, current)
      return lessonView(item)
    }
    requireEditableMockSubject(oldTopic.subjectId, current)
    if (method === 'PUT') {
      const newTopic = state.academic.topics.find(value => value.id === Number(body.topicId))
      if (!newTopic) fail(404, 'Không tìm thấy chủ đề.')
      requireEditableMockSubject(newTopic.subjectId, current)
      Object.assign(item, body, { topicId: Number(body.topicId) }); return lessonView(item)
    }
    if (method === 'DELETE') { state.academic.lessons = state.academic.lessons.filter(value => value.id !== item.id); return null }
  }

  if (route === '/api/assessments/classrooms') {
    const user = requireActor(['ADMIN', 'TEACHER'])
    return state.classrooms.filter(item => teacherClassroomIds(user).includes(item.id)).map(({ id, name, schoolYear }) => ({ id, name, schoolYear }))
  }
  if (route === '/api/assessments/questions' && method === 'GET') {
    const user = requireActor(['ADMIN', 'TEACHER'])
    const lessonId = Number(url.searchParams.get('lessonId'))
    requireQuestionLesson(lessonId, user)
    return [...questionBank.values()].filter(question => question.lessonId === lessonId).map(questionView)
  }
  if (route === '/api/assessments/questions' && method === 'POST') {
    const user = requireActor(['ADMIN', 'TEACHER'])
    requireQuestionLesson(body.lessonId, user)
    const item = mockQuestion(body)
    questionBank.set(item.id, item)
    return questionView(item)
  }
  match = route.match(/^\/api\/assessments\/questions\/(\d+)(\/editor)?$/)
  if (match) {
    const user = requireActor(['ADMIN', 'TEACHER'])
    const item = questionBank.get(Number(match[1]))
    if (!item) fail(404, 'Không tìm thấy câu hỏi.')
    requireQuestionLesson(item.lessonId, user)
    if (method === 'GET' && match[2]) return {
      ...questionView(item),
      options: item.options.map(option => ({ name: option.name, displayOrder: option.displayOrder, correct: option.correct ?? item.correctOptionIds?.includes(option.id) ?? false })),
      blanks: item.blanks || [],
      correctAnswer: item.correctAnswer || '',
      caseSensitive: Boolean(item.caseSensitive),
      explanation: item.explanation || '',
    }
    if (method === 'PUT') {
      requireQuestionLesson(body.lessonId, user)
      const updated = mockQuestion(body)
      const used = state.assessments.some(assessment => assessment.questions.some(question => question.id === item.id))
      if (used || item.kind !== updated.kind) questionBank.delete(item.id)
      else updated.id = item.id
      questionBank.set(updated.id, updated)
      return questionView(updated)
    }
    if (method === 'DELETE') { questionBank.delete(item.id); return null }
  }
  if (route === '/api/assessments' && method === 'GET') {
    const user = requireActor()
    const allowed = user.role === 'STUDENT'
      ? state.assessments.filter(item => item.published && item.classroomIds.some(id => studentClassroomIds(user.id).includes(id)))
      : state.assessments.filter(item => user.role === 'ADMIN' || item.teacherId === user.id)
    return allowed.map(assessmentView)
  }
  if (['/api/assessments', '/api/assessments/bank'].includes(route) && method === 'POST') {
    const user = requireActor(['ADMIN', 'TEACHER'])
    const classrooms = assessmentClassroomIds(body.classroomIds, user)
    const questions = [...new Set(body.questionIds || [])].map(id => {
      const question = questionBank.get(id)
      if (!question) fail(404, 'Không tìm thấy câu hỏi.')
      requireQuestionLesson(question.lessonId, user)
      return question
    })
    if (!questions.length) fail(400, 'Chọn ít nhất một câu hỏi để lưu đề.')
    const inBank = route.endsWith('/bank')
    const item = { id: nextId++, title: body.title, type: body.type, durationMinutes: body.durationMinutes, maxAttempts: body.maxAttempts ?? null, published: false, teacherId: user.id, createdAt: new Date().toISOString(), classroomIds: inBank ? [] : classrooms, questions }
    state.assessments.unshift(item)
    if (inBank) return { master: assessmentView(item), assignments: classrooms.map(id => addAssessmentCopy(item, id)) }
    return assessmentView(item)
  }
  match = route.match(/^\/api\/assessments\/(\d+)(?:\/(publish|copies))?$/)
  if (match) {
    const user = requireActor()
    const item = state.assessments.find(value => value.id === Number(match[1]))
    if (!item) fail(404, 'Không tìm thấy bài kiểm tra.')
    if (user.role === 'STUDENT' && (!item.published || !item.classroomIds.some(id => studentClassroomIds(user.id).includes(id)))) fail(403, 'Bài kiểm tra này chưa được giao cho em.')
    if (user.role === 'TEACHER' && item.teacherId !== user.id) fail(403, 'Bạn không có quyền với bài kiểm tra này.')
    if (method !== 'GET') requireActor(['ADMIN', 'TEACHER'])
    if (method === 'POST' && match[2] === 'publish') {
      if (!item.classroomIds.length || !item.questions.length) fail(400, 'Chọn lớp và thêm câu hỏi trước khi công bố.')
      item.published = true
      return assessmentView(item)
    }
    if (method === 'POST' && match[2] === 'copies') {
      const ids = assessmentClassroomIds(body.classroomIds, user)
      if (!ids.length) fail(400, 'Hãy chọn ít nhất một lớp để tạo bản giao.')
      if (item.sourceAssessmentId || ids.some(id => state.assessments.some(copy => copy.sourceAssessmentId === item.id && copy.classroomIds.includes(id)))) {
        fail(409, 'Không thể tạo bản giao trùng cho lớp đã chọn.')
      }
      return ids.map(id => addAssessmentCopy(item, id))
    }
    if (method === 'DELETE') {
      if (item.sourceAssessmentId || item.classroomIds.length) fail(409, 'Chỉ có thể xóa đề gốc không gắn lớp khỏi kho.')
      for (const copy of state.assessments) if (copy.sourceAssessmentId === item.id) copy.sourceAssessmentId = null
      state.assessments = state.assessments.filter(assessment => assessment.id !== item.id)
      return null
    }
    if (method === 'GET') return assessmentView(item)
  }

  match = route.match(/^\/api\/students\/(\d+)\/mastery(?:\/(errors|gaps))?$/)
  if (match) {
    const studentId = Number(match[1])
    const requested = url.searchParams.get('classroomId')
    const memberships = studentClassroomIds(studentId)
    if (current.role === 'TEACHER' && !state.classrooms.some(item => item.teacherId === current.id && item.studentIds.includes(studentId))) fail(403, 'Bạn không có quyền xem hồ sơ này.')
    if (!['ADMIN', 'TEACHER'].includes(current.role) && current.id !== studentId) fail(403, 'Bạn không có quyền xem hồ sơ này.')
    if (requested != null && (!memberships.includes(Number(requested))
      || (current.role === 'TEACHER' && !teacherClassroomIds(current).includes(Number(requested))))) fail(403, 'Bạn không có quyền xem lớp này.')
    const visible = item => (requested == null || item.classroomId === Number(requested))
      && (current.role !== 'TEACHER' || (memberships.includes(item.classroomId) && teacherClassroomIds(current).includes(item.classroomId)))
    if (match[2] === 'errors') return state.studentErrors.filter(item => item.studentId === studentId && visible(item)).map(item => ({ ...item, lessonName: lessonById(item.lessonId)?.name || '' }))
    if (match[2] === 'gaps') return state.knowledgeGaps.filter(item => item.studentId === studentId && visible(item)).map(item => ({ ...item, lessonName: lessonById(item.lessonId)?.name || '' }))
    return (state.masteryProfiles.find(item => item.studentId === studentId)?.records || []).filter(visible)
  }
  match = route.match(/^\/api\/mastery\/classrooms\/(\d+)\/dashboard$/)
  if (match) {
    const classroomId = Number(match[1])
    const classroom = state.classrooms.find(item => item.id === classroomId)
    if (!classroom) fail(404, 'Không tìm thấy lớp học.')
    if (current.role !== 'ADMIN' && (current.role !== 'TEACHER' || classroom.teacherId !== current.id)) fail(403, 'Bạn không có quyền xem dashboard lớp này.')
    const studentIds = new Set(studentsFor(classroomId).map(student => student.id))
    const lessonRecords = state.masteryProfiles
      .filter(profile => studentIds.has(profile.studentId))
      .flatMap(profile => profile.records.filter(record => record.classroomId === classroomId))
    return aggregateLessonMastery(lessonRecords.map(record => ({
      ...record,
      lessonName: record.lessonName || lessonById(record.lessonId)?.name || '',
    })))
  }
  match = route.match(/^\/api\/mastery\/(\d+)\/history$/)
  if (match) {
    const masteryId = Number(match[1])
    const profile = state.masteryProfiles.find(profile => profile.records.some(record => record.id === masteryId))
    const owner = profile?.studentId
    if (owner == null) fail(404, 'Không tìm thấy hồ sơ năng lực.')
    if (current.role === 'STUDENT' && current.id !== owner) fail(403, 'Bạn không có quyền xem hồ sơ này.')
    const record = profile.records.find(item => item.id === masteryId)
    if (current.role === 'TEACHER' && (!teacherClassroomIds(current).includes(record.classroomId)
      || !studentClassroomIds(owner).includes(record.classroomId))) fail(403, 'Bạn không có quyền xem hồ sơ này.')
    if (!['ADMIN', 'TEACHER', 'STUDENT'].includes(current.role)) fail(403, 'Bạn không có quyền xem hồ sơ này.')
    return state.masteryHistory.filter(item => item.masteryId === masteryId)
  }

  match = route.match(/^\/api\/students\/(\d+)\/learning-paths\/classrooms$/)
  if (match && method === 'GET') {
    const student = requireActor(['STUDENT'])
    if (student.id !== Number(match[1])) fail(403, 'Chỉ học sinh mới xem được danh sách lớp của mình.')
    return state.classrooms.filter(item => item.studentIds.includes(student.id))
      .map(({ id, name, schoolYear }) => ({ id, name, schoolYear }))
      .sort((first, second) => first.name.localeCompare(second.name, 'vi'))
  }

  match = route.match(/^\/api\/students\/(\d+)\/learning-paths(?:\/(\d+)(?:\/steps\/(\d+))?|\/(generate))?$/)
  if (match) {
    const studentId = Number(match[1])
    const requestedClass = url.searchParams.get('classroomId')
    const belongsToStudent = item => item.studentId === studentId
    const matchesClass = item => requestedClass == null || item.classroomId === Number(requestedClass)
    const visiblePaths = state.learningPaths.filter(item => belongsToStudent(item) && matchesClass(item) && !item.deleted
      && (current.role !== 'TEACHER' || teacherClassroomIds(current).includes(item.classroomId)))
    if (current.role === 'STUDENT' && current.id !== studentId) fail(403, 'Bạn chỉ có thể xem lộ trình của mình.')
    if (current.role === 'TEACHER' && !state.classrooms.some(item => item.teacherId === current.id && item.studentIds.includes(studentId)
      && (requestedClass == null || item.id === Number(requestedClass)))) fail(403, 'Bạn không có quyền xem lộ trình này.')
    if (method === 'DELETE' && match[2] && !match[3]) {
      requireActor(['ADMIN', 'TEACHER'])
      const path = visiblePaths.find(item => item.id === Number(match[2]))
      if (!path) fail(404, 'Không tìm thấy lộ trình.')
      if (current.role === 'TEACHER' && !teacherClassroomIds(current).includes(path.classroomId)) fail(403, 'Bạn không có quyền xóa lộ trình này.')
      path.deleted = true
      return null
    }
    if (match[4] && method === 'POST') {
      requireActor(['ADMIN', 'TEACHER'])
      const available = studentClassroomIds(studentId).filter(id => teacherClassroomIds(current).includes(id)
        && (requestedClass == null || id === Number(requestedClass)))
      if (available.length !== 1) fail(400, 'Vui lòng chọn một lớp để tạo lộ trình.')
      const classroomId = available[0]
      const gaps = state.knowledgeGaps.filter(item => item.studentId === studentId && item.classroomId === classroomId && item.status !== 'RESOLVED')
      const classPaths = visiblePaths.filter(item => item.classroomId === classroomId)
      const activePath = classPaths.find(item => item.status === 'ACTIVE')
      if (!gaps.length) {
        if (activePath) { activePath.status = 'ARCHIVED'; activePath.updatedAt = new Date().toISOString() }
        fail(409, 'Học sinh hiện không có khoảng trống cần ôn.')
      }
      const activeLessonIds = (activePath?.steps || []).map(step => Number(step.lessonId)).sort((a, b) => a - b)
      const currentLessonIds = gaps.map(gap => Number(gap.lessonId)).sort((a, b) => a - b)
      if (activePath && !activePath.steps.some(step => step.status === 'COMPLETED') && activeLessonIds.length === currentLessonIds.length
        && activeLessonIds.every((id, index) => id === currentLessonIds[index])) {
        return pathView(activePath)
      }
      classPaths.filter(item => item.status === 'ACTIVE')
        .forEach(item => { item.status = 'ARCHIVED'; item.updatedAt = new Date().toISOString() })
      const version = Math.max(0, ...state.learningPaths.filter(item => item.studentId === studentId
        && item.classroomId === classroomId).map(item => Number(item.version) || 0)) + 1
      const pathItem = { id: nextId++, studentId, classroomId, status: 'ACTIVE', version, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), steps: gaps.map((gap, index) => ({ id: nextId++, stepOrder: index + 1, status: index === 0 ? 'IN_PROGRESS' : 'LOCKED', targetScore: masteryDefaults.gapThreshold, lessonId: gap.lessonId, lessonName: lessonById(gap.lessonId)?.name || '' })) }
      state.learningPaths.unshift(pathItem)
      gaps.forEach(item => { item.status = 'IN_REMEDIATION' })
      return pathView(pathItem)
    }
    if (match[2] && match[3] && method === 'PATCH') {
      if (current.role !== 'STUDENT') fail(403, 'Chỉ học sinh mới có thể cập nhật tiến độ của mình.')
      const pathItem = visiblePaths.find(item => item.id === Number(match[2]))
      const step = pathItem?.steps.find(item => item.id === Number(match[3]))
      if (!step) fail(404, 'Không tìm thấy bước học.')
      if (body.status === 'COMPLETED') fail(409, 'Bước chỉ hoàn thành sau khi nộp bài và đạt mục tiêu.')
      if (pathItem.status !== 'ACTIVE' || step.status !== 'IN_PROGRESS' || body.status !== 'IN_PROGRESS') fail(409, 'Bước học này chưa được mở.')
      return pathView(pathItem)
    }
    return visiblePaths.map(pathView)
  }

  if (route === '/api/exercises/pending-review') {
    const user = requireActor(['ADMIN', 'TEACHER'])
    return state.generatedExercises.filter(item => item.approvalStatus === 'PENDING').map(exerciseView)
      .filter(item => user.role === 'ADMIN' || teacherClassroomIds(user).includes(item.classroomId))
  }
  match = route.match(/^\/api\/exercises\/steps\/(\d+)(?:\/(manual|generate))?$/)
  if (match) {
    const user = requireActor(method === 'POST' ? ['ADMIN', 'TEACHER'] : undefined)
    const step = getMockExerciseStep(Number(match[1]), user)
    if (method === 'POST' && match[2] === 'generate') fail(503, 'Bản demo chưa kết nối dịch vụ AI.')
    if (method === 'POST' && match[2] === 'manual') {
      requireDistinctExercise(step.id, body.content)
      const question = mockQuestion({ ...body, lessonId: step.lessonId })
      const item = { ...question, questionId: question.id, learningStepId: step.id, approvalStatus: 'APPROVED' }
      state.generatedExercises.push(item)
      return exerciseView(item)
    }
    const approvedOnly = user.role === 'STUDENT'
    if (approvedOnly && step.status !== 'IN_PROGRESS') return []
    return state.generatedExercises
      .filter(item => item.learningStepId === Number(match[1]) && (!approvedOnly || item.approvalStatus === 'APPROVED'))
      .map(item => approvedOnly ? questionView({ ...item, id: item.questionId }) : exerciseView(item))
  }
  match = route.match(/^\/api\/exercises\/questions\/(\d+)(?:\/(review))?$/)
  if (match) {
    const user = requireActor(['ADMIN', 'TEACHER'])
    const item = state.generatedExercises.find(value => value.questionId === Number(match[1]))
    if (!item) fail(404, 'Không tìm thấy bài tập.')
    getMockExerciseStep(item.learningStepId, user)
    if (item.approvalStatus !== 'PENDING') fail(409, 'Bài tập đã được xử lý.')
    if (match[2] && method === 'PATCH') {
      if (body.status === 'APPROVED') requireDistinctExercise(item.learningStepId, item.content)
      item.approvalStatus = body.status
      return exerciseView(item)
    }
    if (method === 'PATCH') {
      const updated = mockQuestion({ ...body, lessonId: item.lessonId })
      Object.assign(item, { ...updated, id: item.questionId, isAiGenerated: item.isAiGenerated ?? true, approvalStatus: 'PENDING' })
      return exerciseView(item)
    }
  }

  match = route.match(/^\/api\/(?:assessments\/(\d+)\/attempts|exercises\/steps\/(\d+)\/attempts)$/)
  if (match && method === 'POST') {
    const user = requireActor(['STUDENT'])
    const isExercise = Boolean(match[2])
    const exerciseStepId = isExercise ? Number(match[2]) : null
    const stepContext = isExercise && state.learningPaths
      .filter(pathItem => pathItem.studentId === user.id)
      .flatMap(pathItem => pathItem.steps.map(step => ({ pathItem, step })))
      .find(item => item.step.id === exerciseStepId)
    if (isExercise && !stepContext) fail(404, 'Không tìm thấy bước học.')
    if (isExercise && (stepContext.pathItem.deleted || stepContext.pathItem.status !== 'ACTIVE' || stepContext.step.status !== 'IN_PROGRESS')) fail(409, 'Bước học này chưa được mở hoặc đã hoàn thành.')
    const exerciseIds = isExercise ? state.generatedExercises.filter(item => item.learningStepId === exerciseStepId && item.approvalStatus === 'APPROVED').map(item => item.questionId) : []
    if (isExercise && !exerciseIds.length) fail(409, 'Bước học chưa có bài tập được duyệt.')
    const assessmentId = isExercise ? null : Number(match[1])
    const assessment = state.assessments.find(item => item.id === assessmentId)
    const matchingClasses = isExercise ? [stepContext.pathItem.classroomId] : (assessment?.classroomIds || []).filter(id => studentClassroomIds(user.id).includes(id))
    if (!isExercise && (!assessment?.published || !matchingClasses.length)) fail(403, 'Bài kiểm tra chưa được giao cho em.')
    if (matchingClasses.length !== 1 || !studentClassroomIds(user.id).includes(matchingClasses[0])) fail(409, 'Không xác định được lớp của bài làm.')
    if (!isExercise) {
      const attempts = state.attempts.filter(item => item.assessmentId === assessmentId && item.studentId === user.id)
      const draft = attempts.find(item => item.status === 'IN_PROGRESS')
      if (draft) return attemptSummary(draft)
      if (assessment.maxAttempts != null && attempts.length >= assessment.maxAttempts) fail(409, 'Em đã dùng hết lượt làm bài.')
    }
    const created = { id: nextId++, assessmentId, classroomId: matchingClasses[0], learningStepId: isExercise ? Number(match[2]) : null, exerciseQuestionIds: isExercise ? exerciseIds : [], studentId: user.id, status: 'IN_PROGRESS', startedAt: new Date().toISOString(), submittedAt: null, totalScore: 0, answers: [] }
    if (isExercise) {
      const draft = state.attempts.find(item => item.studentId === user.id && item.learningStepId === exerciseStepId && item.status === 'IN_PROGRESS')
      if (draft) return attemptSummary(draft)
    }
    created.assigned = structuredClone(assignedQuestions(created))
    if (!created.assigned.length) fail(409, 'Chưa có câu hỏi hợp lệ.')
    state.attempts.unshift(created)
    return attemptSummary(created)
  }
  match = route.match(/^\/api\/attempts\/student\/(\d+)$/)
  if (match) {
    const studentId = Number(match[1])
    if (current.role === 'STUDENT' && current.id !== studentId) fail(403, 'Bạn không có quyền xem lịch sử này.')
    const classroomId = url.searchParams.get('classroomId')
    const restrictToClass = current.role === 'TEACHER' || (current.role === 'ADMIN' && classroomId != null)
    const classrooms = state.classrooms.filter(item => teacherClassroomIds(current).includes(item.id)
      && item.studentIds.includes(studentId) && (classroomId == null || item.id === Number(classroomId)))
    if (restrictToClass && !classrooms.length) fail(403, 'Bạn không có quyền xem lịch sử này.')
    return state.attempts.filter(item => item.studentId === studentId && (!restrictToClass
      || classrooms.some(classroom => attemptClassroomIds(item).includes(classroom.id)))).map(attemptSummary)
  }
  match = route.match(/^\/api\/attempts\/(\d+)(?:\/(draft|submit|result|questions))?(\/answers)?$/)
  if (match) {
    const attempt = state.attempts.find(item => item.id === Number(match[1]))
    if (!attempt) fail(404, 'Không tìm thấy lượt làm bài.')
    if (current.role === 'STUDENT' && current.id !== attempt.studentId) fail(403, 'Bạn không có quyền xem lượt làm này.')
    if (current.role === 'TEACHER' && !teacherClassroomIds(current).some(id => attemptClassroomIds(attempt).includes(id))) {
      fail(403, 'Bạn không có quyền xem lượt làm này.')
    }
    if (method !== 'GET') requireActor(['STUDENT'])
    if (match[3] || ['submit', 'questions', 'draft'].includes(match[2])) {
      requireActor(['STUDENT'])
      if (attempt.status !== 'IN_PROGRESS') fail(409, 'Bài làm đã được nộp.')
      if (attempt.learningStepId && !state.learningPaths.some(path => path.studentId === current.id && !path.deleted
        && path.status === 'ACTIVE' && path.steps.some(step => step.id === attempt.learningStepId && step.status === 'IN_PROGRESS'))) {
        fail(409, 'Bước học không còn mở.')
      }
    }
    if (match[2] === 'questions' && method === 'GET') return assignedQuestions(attempt).map(questionView)
    if (match[2] === 'draft' && method === 'GET') return attempt.answers.map(answerDraftView)
    if (match[2] === 'result' && method === 'GET') {
      if (attempt.status !== 'SUBMITTED') fail(409, 'Kết quả sẽ hiển thị sau khi nộp bài.')
      return resultView(attempt)
    }
    if (match[2] === 'submit' && method === 'POST') {
      if (attempt.status !== 'IN_PROGRESS') fail(409, 'Bài làm đã được nộp.')
      publishAttempt(attempt)
      updateMockLearningData(attempt)
      return attemptSummary(attempt)
    }
    if (match[3] && method === 'PUT') {
      if (attempt.status !== 'IN_PROGRESS') fail(409, 'Bài làm đã được nộp.')
      const duration = state.assessments.find(item => item.id === attempt.assessmentId)?.durationMinutes
      if (duration != null && Date.now() > new Date(attempt.startedAt).getTime() + duration * 60000) fail(409, 'Đã hết thời gian làm bài.')
      const question = questionForAttempt(attempt, body.questionId)
      if (!question) fail(400, 'Câu hỏi không thuộc lượt làm này.')
      const draft = { questionId: Number(body.questionId), selectedOptionIds: body.selectedOptionIds || [], blankAnswers: body.blankAnswers || [], content: body.content ?? null, correct: false, awardedScore: null }
      const index = attempt.answers.findIndex(item => item.questionId === draft.questionId)
      if (index < 0) attempt.answers.push(draft); else attempt.answers[index] = draft
      return { status: 'SAVED' }
    }
    if (method === 'GET') return attemptSummary(attempt)
  }

  fail(404, `Mock API chưa hỗ trợ ${method} ${route}.`)
}
