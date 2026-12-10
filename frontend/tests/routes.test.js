import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

let server
let AppRoutes
let ProfileForm
let PasswordForm
let LessonReading
let mockRequest

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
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
  ['/forgot-password', 'Quên mật khẩu', 'Gửi mã xác thực'],
  ['/profile', 'Tài khoản của bạn', 'Đang tải thông tin tài khoản'],
  ['/profile/teacher', 'Hồ sơ giáo viên', 'TÀI KHOẢN GIÁO VIÊN'],
  ['/profile/student', 'Tài khoản của bạn', 'Đang tải thông tin tài khoản'],
  ['/exercises/review', 'Đang mở bài tập…', 'role="status"'],
  ['/exercises/steps/123', 'Đang mở bài tập…', 'role="status"'],
  ['/my-learning-path', 'Đang mở lộ trình học tập…', 'role="status"'],
  ['/does-not-exist', 'Không tìm thấy trang', 'home-header'],
]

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
    const html = renderToString(createElement(MemoryRouter, { initialEntries: [url] }, createElement(AppRoutes)))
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
