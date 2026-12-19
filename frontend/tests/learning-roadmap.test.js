import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

let server
let request

before(async () => {
  const storage = new Map()
  globalThis.window = {
    location: { origin: 'http://example.test' },
    sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
  }
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  ;({ mockRequest: request } = await server.ssrLoadModule('/src/shared/services/mockApi.js'))
})

after(async () => {
  delete globalThis.window
  await server?.close()
})

const login = email => request('/api/auth/login', { method: 'POST', body: { email } })

test('teacher dashboard, learner evidence and active path use the selected class', async () => {
  await login('teacher.demo@example.test')
  const [classroom] = await request('/api/classrooms')
  const [student] = await request(`/api/classrooms/${classroom.id}/students?search=An`)
  const profile = `/api/students/${student.id}`
  const dashboard = await request(`/api/mastery/classrooms/${classroom.id}/dashboard`)
  const [mastery] = await request(`${profile}/mastery`)
  assert.ok(dashboard.some(item => item.lessonId === mastery.lessonId))
  assert.ok((await request(`/api/mastery/${mastery.id}/history`)).length)
  assert.ok((await request(`${profile}/mastery/gaps`)).some(item => item.rootCause))
  const paths = `${profile}/learning-paths`
  const selectedClass = `?classroomId=${classroom.id}`
  const path = await request(`${paths}/generate${selectedClass}`, { method: 'POST' })
  assert.equal(path.classroomId, classroom.id)
  assert.ok(path.steps.some(step => step.status === 'IN_PROGRESS'))
  assert.equal(path.progress.completed, path.steps.filter(step => step.status === 'COMPLETED').length)
  await assert.rejects(request(`${paths}?classroomId=999999`), { status: 403 })

  await login('student.an@example.test')
  assert.ok((await request(`${paths}/classrooms`)).some(item => item.id === classroom.id))
  assert.ok((await request(`${paths}${selectedClass}`)).some(item => item.id === path.id))
  await assert.rejects(request(`${paths}/${path.id}`, { method: 'DELETE' }), { status: 403 })
})

test('review decisions gate practice; manual fallback and saved answers reach the graded result', async () => {
  await login('teacher.demo@example.test')
  const [pending] = await request('/api/exercises/pending-review')
  assert.ok(pending.classroomId && pending.studentName)
  const step = `/api/exercises/steps/${pending.learningStepId}`
  await assert.rejects(request(`${step}/generate`, { method: 'POST' }), { status: 503 })
  const manual = await request(`${step}/manual`, { method: 'POST', body: {
    content: 'Số liền sau 26', kind: 'SHORT_ANSWER', difficulty: 'EASY', score: 1, correctAnswer: '27',
  } })
  assert.equal(manual.isAiGenerated, false)
  const reviewUrl = `/api/exercises/questions/${pending.questionId}`
  await request(reviewUrl, { method: 'PATCH', body: {
    content: 'Điền số liền sau 31', kind: 'FILL_BLANK', difficulty: 'EASY', score: 1, blanks: [{ correctAnswer: '32' }],
  } })
  await login('student.binh@example.test')
  assert.ok(!(await request(step)).some(item => item.id === pending.questionId))
  await login('student.an@example.test')
  await assert.rejects(request(step), { status: 403 })
  await login('teacher.demo@example.test')
  await request(`${reviewUrl}/review`, { method: 'PATCH', body: { status: 'APPROVED' } })
  await assert.rejects(request(`${reviewUrl}/review`, { method: 'PATCH', body: { status: 'REJECTED' } }), { status: 409 })
  await login('student.binh@example.test')
  const approved = await request(step)
  assert.equal(approved.find(item => item.id === pending.questionId)?.content, 'Điền số liền sau 31')
  assert.ok(approved.some(item => item.id === manual.questionId))
  for (const question of approved) {
    for (const key of ['expectedAnswers', 'correctAnswer', 'correctOptionIds', 'explanation', 'studentName']) {
      assert.equal(Object.hasOwn(question, key), false, `Student question must omit ${key}`)
    }
    assert.ok(question.options.every(option => !Object.hasOwn(option, 'correct')))
  }
  const attempt = await request(`${step}/attempts`, { method: 'POST' })
  const attemptUrl = `/api/attempts/${attempt.id}`
  const assigned = await request(attemptUrl + '/questions')
  assert.equal(assigned.length, approved.length)
  assert.ok(assigned.every(item => !('expectedAnswers' in item)))
  const answer = { questionId: pending.questionId, blankAnswers: ['32'] }
  await request(`${attemptUrl}/answers`, { method: 'PUT', body: answer })
  assert.deepEqual((await request(`${attemptUrl}/draft`))[0].blankAnswers, ['32'])
  await assert.rejects(request(`${attemptUrl}/result`), { status: 409 })
  await login('student.an@example.test')
  await assert.rejects(request(`${attemptUrl}/draft`), { status: 403 })
  await assert.rejects(request(`${attemptUrl}/result`), { status: 403 })
  await login('student.binh@example.test')
  const submitted = await request(`${attemptUrl}/submit`, { method: 'POST' })
  assert.equal(submitted.status, 'SUBMITTED')
  const result = await request(`${attemptUrl}/result`)
  assert.equal(result.attempt.practiceResult.stepStatus, 'IN_PROGRESS')
  assert.equal(result.attempt.practiceResult.distinctQuestionCount, 1)
  assert.equal(result.attempt.practiceResult.sufficientEvidence, false)
  await assert.rejects(request(attemptUrl + '/submit', { method: 'POST' }), { status: 409 })
  assert.equal(result.answers.find(item => item.questionId === pending.questionId)?.correct, true)
})

test('feedback shows separate scores, provisional level and backend blockers', async () => {
  const { default: Feedback } = await server.ssrLoadModule('/src/features/mastery/components/PracticeFeedback.jsx')
  const feedback = {
    attemptScore: 90, masteryScore: 75, practiceTarget: 75, masteryLevel: 'PROFICIENT',
    evidenceCount: 1, distinctQuestionCount: 2, gapStatus: 'IN_REMEDIATION',
    stepStatus: 'IN_PROGRESS', sufficientEvidence: false, blockers: 'INSUFFICIENT_EVIDENCE,OPEN_GAP',
  }
  const html = renderToStaticMarkup(createElement(Feedback, { feedback }))
  assert.match(html, /lần này 90/)
  assert.match(html, /thành thạo 75/)
  assert.match(html, /ước lượng tạm thời/)
  assert.match(html, /Đang ôn tập/)
  assert.match(html, /Cần thêm lượt/)
  assert.doesNotMatch(html, /Đã hoàn thành/)
  assert.equal(renderToStaticMarkup(createElement(Feedback, {})), '')
})

test('admin can create, filter, paginate, edit and lock accounts while other roles are denied', async () => {
  const accounts = '/api/admin/accounts'
  await login('teacher.demo@example.test')
  await assert.rejects(request(accounts), { status: 403 })
  await login('admin.demo@example.test')
  const create = { fullName: 'Tài khoản kiểm thử', email: 'new-account@example.test', role: 'STUDENT', password: 'test-only-password' }
  const item = await request(accounts, { method: 'POST', body: create })
  assert.equal(item.status, 'ACTIVE')
  await assert.rejects(request(accounts, { method: 'POST', body: create }), { status: 409 })
  const page = await request(`${accounts}?role=STUDENT&size=1&page=0`)
  assert.equal(page.items[0].id, item.id)
  assert.ok(page.totalPages > 1)
  assert.notEqual((await request(`${accounts}?role=STUDENT&size=1&page=1`)).items[0].id, item.id)
  const endpoint = `${accounts}/${item.id}`
  await request(endpoint, { method: 'PUT', body: { ...create, fullName: 'Tên đã cập nhật' } })
  await request(`${endpoint}/status`, { method: 'PATCH', body: { locked: true } })
  const query = new URLSearchParams({ keyword: 'Tên đã cập nhật', status: 'LOCKED' })
  assert.deepEqual((await request(`${accounts}?${query}`)).items.map(item => item.id), [item.id])
  assert.equal((await request(`${endpoint}/status`, { method: 'PATCH', body: { locked: false } })).status, 'ACTIVE')
})

test('auth requests preserve remember-me, OTP field errors, session lookup and reset grant', async () => {
  window.sessionStorage.removeItem('edulearn.mock.enabled')
  const { loginAccount, getRegistrationSession, registerAccount, verifyRegistrationOtp, resendRegistrationOtp,
    requestPasswordReset, verifyPasswordResetOtp, resetPassword } = await server.ssrLoadModule('/src/features/auth/services/authApi.js')
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (path, options) => {
    const body = options.body ? JSON.parse(options.body) : undefined
    requests.push({ path, options, body })
    if (path.endsWith('/csrf')) return Response.json({ headerName: 'X-CSRF', token: 'test-token' })
    if (path.endsWith('/verify-otp') && body.otp === '000000') {
      return Response.json({ message: 'Mã đã hết hạn', fieldErrors: { otp: 'Yêu cầu mã mới' } }, { status: 400 })
    }
    if (path.endsWith('/verify-reset-otp')) return Response.json({ resetToken: 'test-grant' })
    return Response.json({ email: 'auth-test@example.test', role: 'STUDENT' })
  }
  try {
    const email = 'auth-test@example.test'
    await registerAccount({ email, role: 'STUDENT' })
    await assert.rejects(verifyRegistrationOtp({ email, otp: '000000' }), { fieldErrors: { otp: 'Yêu cầu mã mới' } })
    await resendRegistrationOtp({ email })
    await verifyRegistrationOtp({ email, otp: '123456' })
    assert.equal((await getRegistrationSession()).role, 'STUDENT')
    await loginAccount({ email, password: 'test-password', rememberMe: true })
    await requestPasswordReset(email)
    const { resetToken } = await verifyPasswordResetOtp({ email, otp: '123456' })
    await resetPassword({ resetToken, newPassword: 'new-test-password', confirmPassword: 'new-test-password' })
    const sentLogin = requests.find(item => item.path === '/api/auth/login')
    assert.equal(sentLogin.body.rememberMe, true)
    assert.equal(sentLogin.options.headers['X-CSRF'], 'test-token')
    assert.equal(sentLogin.options.credentials, 'include')
    assert.equal(requests.at(-1).body.resetToken, 'test-grant')
  } finally {
    globalThis.fetch = originalFetch
  }
})
