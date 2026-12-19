import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createMemoryRouter, MemoryRouter, Outlet, Route, RouterProvider, Routes } from 'react-router-dom'
import { createServer } from 'vite'

let server
let AppRoutes
let ProfileForm
let PasswordForm
let LessonReading
let mockRequest

before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  AppRoutes = (await server.ssrLoadModule('/src/app/routes/AppRoutes.jsx')).default
  ProfileForm = (await server.ssrLoadModule('/src/features/profile/components/ProfileForm.jsx')).default
  PasswordForm = (await server.ssrLoadModule('/src/features/profile/components/PasswordForm.jsx')).default
  LessonReading = (await server.ssrLoadModule('/src/features/academic/components/LessonReading.jsx')).default
  ;({ mockRequest } = await server.ssrLoadModule('/src/shared/services/mockApi.js'))
})

after(async () => { await server?.close() })

const routes = [
  ['/', 'Cùng em học Toán lớp 2', 'home-header'],
  ['/register', 'Bắt đầu hành trình mới', 'registration-roles'],
  ['/register?google=exists', 'Email Google này đã có tài khoản', 'role="alert"'],
  ['/register?google=error', 'Chưa đăng ký được bằng Google', 'role="alert"'],
  ['/register?google=success', 'Đang kiểm tra tài khoản', 'id="auth-title"'],
  ['/register/complete', 'Tài khoản đã sẵn sàng!', 'Đến trang đăng nhập'],
  ['/login', 'Đăng nhập', 'Đăng nhập với Google'],
  ['/classrooms', 'Đang mở lớp học', 'role="status"'],
  ['/academic', 'Đang mở chương trình học', 'role="status"'],
  ['/academic/lessons/42', 'Đang mở bài học', 'role="status"'],
  ['/curriculum', 'Đang mở chương trình học', 'role="status"'],
  ['/curriculum/lessons/42', 'Đang mở bài học', 'role="status"'],
  ['/assessments', 'Đang mở trang kiểm tra', 'role="status"'],
  ['/assessments/42', 'Đang tải bài kiểm tra', 'role="status"'],
  ['/forgot-password', 'Quên mật khẩu', 'Gửi mã xác thực'],
  ['/profile', 'Tài khoản của bạn', 'Đang tải thông tin tài khoản'],
  ['/profile/teacher', 'Hồ sơ giáo viên', 'TÀI KHOẢN GIÁO VIÊN'],
  ['/profile/student', 'Tài khoản của bạn', 'Đang tải thông tin tài khoản'],
  ['/admin', 'Đang tải tổng quan quản trị', 'role="status"'],
  ['/admin/accounts?status=PENDING_OTP', 'Đang kiểm tra phiên đăng nhập', 'role="status"'],
  ['/learning-paths', 'Đang mở trang quản lý lộ trình', 'role="status"'],
  ['/exercises/review', 'Đang mở bài tập…', 'role="status"'],
  ['/exercises/steps/123', 'Đang mở bài tập…', 'role="status"'],
  ['/my-learning-path', 'Đang mở lộ trình học tập…', 'role="status"'],
  ['/does-not-exist', 'Không tìm thấy trang', 'home-header'],
]

test('home shortcuts and practice select the right content for each signed-in role', async () => {
  const { default: HomePage } = await server.ssrLoadModule('/src/features/home/pages/HomePage.jsx')
  for (const [role, expected, absent] of [
    ['STUDENT', '/my-learning-path', '/admin/accounts'],
    ['TEACHER', '/exercises/review', '/admin/accounts'],
    ['ADMIN', '/admin/accounts', '/exercises/review'],
  ]) {
    const route = createElement(Route, { element: createElement(Outlet, { context: { role } }) },
      createElement(Route, { index: true, element: createElement(HomePage) }))
    const html = renderToString(createElement(MemoryRouter, null, createElement(Routes, null, route)))
    assert.ok(html.includes(`href="${expected}"`))
    assert.ok(!html.includes(`href="${absent}"`))
    assert.match(html, /Chọn chủ đề bài tập/)
    assert.match(html, /Xem gợi ý/)
  }
})

test('notification bell announces unread items in its collapsed state', async () => {
  const { default: NotificationCenter } = await server.ssrLoadModule('/src/shared/components/notifications/NotificationCenter.jsx')
  const { NotificationContext } = await server.ssrLoadModule('/src/shared/components/notifications/context.js')
  const value = { notifications: [], unreadCount: 2, connected: true, toast: null }
  const html = renderToString(createElement(MemoryRouter, null, createElement(NotificationContext.Provider, { value }, createElement(NotificationCenter))))
  assert.match(html, /Thông báo, 2 chưa đọc/)
  assert.match(html, /aria-expanded="false"/)
})

test('student assessment states distinguish loading, empty, retry and completed attempts', async () => {
  const { default: Overview } = await server.ssrLoadModule('/src/features/assessments/components/StudentAssessmentOverview.jsx')
  const render = props => renderToString(createElement(MemoryRouter, null, createElement(Overview, props)))

  const loading = render({ assessments: null, history: null })
  assert.match(loading, /role="status">[^]*Đang tải bài được giao/)
  assert.match(loading, /Đang tải các lượt làm/)

  const empty = render({ assessments: [], history: [] })
  assert.match(empty, /Em chưa có bài kiểm tra/)
  assert.match(empty, /Em chưa có lượt làm nào/)

  const failed = render({ assessmentsError: true, history: [] })
  assert.match(failed, /role="alert">[^]*Chưa tải được bài được giao/)
  assert.match(failed, /<button[^>]*>Thử tải lại<\/button>/)

  const submitted = render({ busy: true, assessments: [{ id: 4, title: 'Ôn phép cộng', questions: [{ id: 1 }], maxAttempts: 1 }], history: [{
    id: 8, assessmentId: 4, assessmentTitle: 'Ôn phép cộng', status: 'SUBMITTED', submittedAt: '2026-12-11T08:00:00Z', totalScore: 5, maxScore: 5,
  }] })
  assert.match(submitted, /Đã hết lượt làm/)
  assert.match(submitted, /Đã nộp[^<]*5\/5 điểm/)
  assert.match(submitted, /<button[^>]*disabled=""[^>]*>Xem kết quả<\/button>/)
  assert.doesNotMatch(submitted, /Bắt đầu làm bài|Làm lượt mới/)
})

test('review tab styles retain arrow, Home and End navigation and a single tab stop', async () => {
  const { default: Tabs } = await server.ssrLoadModule('/src/shared/components/ui/Tabs.jsx')
  const items = [{ id: 'a', label: 'Lớp 2A' }, { id: 'b', label: 'Lớp 2B' }]
  const changes = []
  const focused = []
  const props = { className: 'exercise-student-tabs', idPrefix: 'exercise-class', label: 'Chọn lớp', items, onChange: id => changes.push(id) }
  const currentTarget = { querySelectorAll: () => items.map(item => ({ focus: () => focused.push(item.id) })) }
  for (const [value, key] of [['a', 'ArrowRight'], ['a', 'ArrowLeft'], ['b', 'Home'], ['a', 'End']]) {
    const tablist = Tabs({ ...props, value })
    let handled = false
    tablist.props.onKeyDown({ key, currentTarget, preventDefault: () => { handled = true } })
    assert.ok(handled)
  }
  assert.deepEqual(changes, ['b', 'b', 'a', 'b'])
  assert.deepEqual(focused, changes)
  const html = renderToString(createElement(Tabs, { ...props, value: 'a' }))
  assert.match(html, /class="exercise-student-tabs"/)
  assert.match(html, /aria-controls="exercise-class-panel-a" aria-selected="true" tabindex="0"/)
  assert.match(html, /aria-controls="exercise-class-panel-b" aria-selected="false" tabindex="-1"/)
})

test('demo question authoring, publication, draft and graded history work across roles', async () => {
  const storage = new Map()
  const originalWindow = globalThis.window
  globalThis.window = { location: { origin: 'http://example.test' }, sessionStorage: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
  } }
  try {
    const post = (url, body) => mockRequest(url, { method: 'POST', body })
    const put = (url, body) => mockRequest(url, { method: 'PUT', body })
    const logIn = email => post('/api/auth/login', { email })
    const questionsUrl = '/api/assessments/questions'
    await logIn('teacher.demo@example.test')
    const [classroom] = await mockRequest('/api/assessments/classrooms')
    const program = await post('/api/subjects', { name: 'Toán kiểm tra' })
    const topic = await post('/api/topics', { name: 'Các phép tính', subjectId: program.id })
    const lesson = await post('/api/lessons', { name: 'Tính trong phạm vi 20', topicId: topic.id })
    const base = { lessonId: lesson.id, score: 1, difficulty: 'EASY' }
    const choice = await post(questionsUrl, { ...base, content: '2 + 3 bằng bao nhiêu?', kind: 'MULTIPLE_CHOICE',
      options: [{ name: '5', correct: true }, { name: '6', correct: false }], explanation: 'Đếm thêm 3.' })
    const blanks = await post(questionsUrl, { ...base, content: 'Viết hai số sau số 5.', kind: 'FILL_BLANK',
      blanks: [{ correctAnswer: '6', position: 0 }, { correctAnswer: '7', position: 1 }] })
    const short = await post(questionsUrl, { ...base, content: '9 trừ 2 bằng bao nhiêu?', kind: 'SHORT_ANSWER', correctAnswer: '7' })
    assert.deepEqual((await mockRequest(`${questionsUrl}?lessonId=${lesson.id}`)).map(item => item.id), [choice.id, blanks.id, short.id])
    const editor = await mockRequest(`${questionsUrl}/${short.id}/editor`)
    assert.equal(editor.correctAnswer, '7')
    const { master, assignments } = await post('/api/assessments/bank', {
      title: 'Đề đợt 3', type: 'PRACTICE', durationMinutes: 20, maxAttempts: 1,
      questionIds: [choice.id, blanks.id, short.id], classroomIds: [],
    })
    assert.deepEqual(assignments, [])
    const [copy] = await post(`/api/assessments/${master.id}/copies`, { classroomIds: [classroom.id] })
    assert.equal(copy.sourceAssessmentId, master.id)
    assert.equal(copy.published, false)
    const edited = await put(`${questionsUrl}/${short.id}`, { ...editor, content: '10 trừ 2 bằng bao nhiêu?', correctAnswer: '8' })
    assert.notEqual(edited.id, short.id)
    assert.equal((await mockRequest(`/api/assessments/${copy.id}`)).questions[2].content, short.content)

    await logIn('student.an@example.test')
    await assert.rejects(mockRequest(`/api/assessments/${copy.id}`), { status: 403 })
    await logIn('teacher.demo@example.test')
    assert.equal((await post(`/api/assessments/${copy.id}/publish`)).published, true)
    await logIn('student.an@example.test')
    const assigned = (await mockRequest('/api/assessments')).find(item => item.id === copy.id)
    assert.equal(assigned.questions.length, 3)
    assert.equal(Object.hasOwn(assigned.questions[0].options[0], 'correct'), false)
    const { id, studentId } = await post(`/api/assessments/${copy.id}/attempts`)
    const attemptUrl = `/api/attempts/${id}`
    const drafts = [
      { questionId: choice.id, selectedOptionIds: [choice.options[0].id] },
      { questionId: blanks.id, blankAnswers: ['6', '7'] },
      { questionId: short.id, content: '6' },
    ]
    for (const draft of drafts) await put(`${attemptUrl}/answers`, draft)
    assert.deepEqual((await mockRequest(`${attemptUrl}/draft`)).map(item => item.questionId), drafts.map(item => item.questionId))
    await assert.rejects(mockRequest(`${attemptUrl}/result`), { status: 409 })
    assert.equal((await post(`${attemptUrl}/submit`)).status, 'SUBMITTED')
    const result = await mockRequest(`${attemptUrl}/result`)
    assert.equal(result.attempt.totalScore, 2)
    assert.deepEqual(result.answers.map(item => item.correct), [true, true, false])
    await assert.rejects(post(`/api/assessments/${copy.id}/attempts`), { status: 409 })
    await logIn('student.binh@example.test')
    await assert.rejects(mockRequest(`${attemptUrl}/result`), { status: 403 })
    await logIn('teacher.demo@example.test')
    const historyPath = `/api/attempts/student/${studentId}`
    const history = await mockRequest(`${historyPath}?classroomId=${classroom.id}`)
    assert.equal(history.find(item => item.id === id)?.totalScore, 2)
    assert.equal((await mockRequest(`${attemptUrl}/result`)).answers[0].explanation, 'Đếm thêm 3.')
    await assert.rejects(mockRequest(`${historyPath}?classroomId=999999`), { status: 403 })
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

test('lesson reader places captioned illustrations around the content and explains an empty lesson', () => {
  const html = renderToString(createElement(LessonReading, { lesson: {
    learningContent: '# Cộng có nhớ\nVí dụ',
    images: [{ url: '/before.png', placement: 'BEFORE_CONTENT', caption: 'Hình cái bảng' }, { url: '/after.png', placement: 'AFTER_CONTENT' }],
  } }))
  assert.ok(html.indexOf('Hình minh họa đầu bài') < html.indexOf('Cộng có nhớ'))
  assert.ok(html.indexOf('Cộng có nhớ') < html.indexOf('Hình minh họa cuối bài'))
  assert.match(html, /alt="Hình cái bảng"/)
  const empty = renderToString(createElement(LessonReading, { lesson: { learningContent: '' }, emptyTitle: 'Chưa có nội dung' }))
  assert.match(empty, /Chưa có nội dung/)
})

test('demo curriculum includes only programs assigned to an enrolled student', async () => {
  const storage = new Map()
  const originalWindow = globalThis.window
  globalThis.window = { location: { origin: 'http://example.test' }, sessionStorage: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
  } }
  try {
    await mockRequest('/api/auth/login', { method: 'POST', body: { email: 'teacher.demo@example.test' } })
    const [classroom] = await mockRequest('/api/classrooms')
    const [shared] = (await mockRequest('/api/subjects')).filter(item => item.shared)
    const program = await mockRequest(`/api/subjects/${shared.id}/copy`, { method: 'POST' })
    await mockRequest(`/api/subjects/${program.id}/classrooms`, { method: 'PUT', body: { classroomIds: [classroom.id] } })
    await mockRequest('/api/auth/login', { method: 'POST', body: { email: 'student.binh@example.test' } })
    const list = await mockRequest('/api/subjects/student/classrooms')
    assert.deepEqual(list[0].programs.map(item => item.id), [program.id])
    const [topic] = await mockRequest(`/api/topics?subjectId=${program.id}`)
    const [lesson] = await mockRequest(`/api/lessons?topicId=${topic.id}`)
    assert.equal((await mockRequest(`/api/lessons/${lesson.id}`)).subjectId, program.id)
    await assert.rejects(mockRequest('/api/lessons/999999'), { status: 404 })
    await assert.rejects(mockRequest(`/api/topics?subjectId=${shared.id}`), { status: 404 })

    await mockRequest('/api/auth/login', { method: 'POST', body: { email: 'teacher.demo@example.test' } })
    const createdLesson = await mockRequest('/api/lessons', {
      method: 'POST',
      body: { name: 'Bài mới demo', description: 'Mô tả', learningContent: '# Mục 1\nNội dung', images: [], topicId: topic.id },
    })
    assert.equal(createdLesson.learningContent, '# Mục 1\nNội dung')
    const uploaded = await mockRequest(`/api/lessons/${createdLesson.id}/images`, { method: 'POST', body: {} })
    assert.equal(uploaded.url, '/math-bunny.svg')
    const createdClass = await mockRequest('/api/classrooms', { method: 'POST', body: { name: 'Lớp 2B - Demo', schoolYear: '2026-2027' } })
    assert.equal((await mockRequest('/api/classrooms')).some(item => item.id === createdClass.id), true)
    await mockRequest(`/api/classrooms/${createdClass.id}`, { method: 'DELETE' })
    assert.equal((await mockRequest('/api/classrooms')).some(item => item.id === createdClass.id), false)
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

for (const [url, heading, content] of routes) {
  test(`route ${url} renders its intended page`, () => {
    const router = createMemoryRouter([{ path: '/*', element: createElement(AppRoutes) }], { initialEntries: [url] })
    const html = renderToString(createElement(RouterProvider, { router }))
    assert.ok(html.includes(heading), `Expected ${heading}`)
    assert.ok(html.includes(content), `Expected ${content}`)
    if (url === '/') assert.ok(html.includes('id="thu-suc"'))
    if (url.startsWith('/register') || url === '/login') assert.ok(!html.includes('home-header'))
    if (url === '/login') assert.ok(html.includes('href="/forgot-password"'))
    if (url === '/does-not-exist') assert.ok(!html.includes('id="thu-suc"'))
  })
}

test('only student profiles expose gender and date of birth controls', () => {
  for (const role of ['STUDENT', 'TEACHER', 'ADMIN']) {
    const html = renderToString(createElement(ProfileForm, { user: { fullName: 'Tên mẫu', email: 'sample@example.invalid', role }, busy: false }))
    assert.equal(html.includes('id="profile-sex"'), role === 'STUDENT')
    assert.equal(html.includes('id="profile-dateOfBirth"'), role === 'STUDENT')
    assert.equal((html.match(/type="radio"/g) || []).length, role === 'STUDENT' ? 2 : 0)
    assert.ok(html.includes('id="profile-email"'))
    assert.ok(html.includes('readOnly'))
    assert.ok(!html.includes('>Khác</option>'))
    assert.ok(html.includes('pattern="[0-9]{10}"'))
    assert.ok(html.includes('maxLength="10"'))
  }
})

test('Google profiles show Google security settings instead of a local password form', () => {
  const html = renderToString(createElement(PasswordForm, { allowed: false, busy: false }))
  assert.ok(html.includes('https://myaccount.google.com/security'))
  assert.ok(!html.includes('id="profile-currentPassword"'))
})

test('profile address controls keep unmatched legacy text visible and disable wards until a province is selected', () => {
  const html = renderToString(createElement(ProfileForm, {
    user: { fullName: 'Tên mẫu', email: 'sample@example.invalid', role: 'TEACHER', city: 'Tỉnh cũ', address: 'Số 12, Xã cũ, Huyện cũ' },
    busy: false,
  }))
  assert.equal((html.match(/role="combobox"/g) || []).length, 2)
  assert.ok(html.includes('>Tỉnh cũ</span>'))
  assert.ok(html.includes('value="Số 12, Xã cũ, Huyện cũ"'))
  assert.match(html, /id="profile-ward"[^>]*disabled/)
})
