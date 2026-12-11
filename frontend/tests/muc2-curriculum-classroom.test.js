import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

let server
let WorkspaceNavigation
let LessonSectionsEditor
let LessonReading
let parseLearningSections
let serializeLearningSections
let mockRequest

function withWindowSession(fn) {
  const storage = new Map()
  const originalWindow = globalThis.window
  globalThis.window = {
    location: { origin: 'http://example.test' },
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
  }
  return Promise.resolve().then(fn).finally(() => {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  })
}

before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  WorkspaceNavigation = (await server.ssrLoadModule('/src/shared/components/navigation/WorkspaceNavigation.jsx')).default
  LessonSectionsEditor = (await server.ssrLoadModule('/src/features/academic/components/LessonSectionsEditor.jsx')).default
  LessonReading = (await server.ssrLoadModule('/src/features/academic/components/LessonReading.jsx')).default
  ;({ parseLearningSections, serializeLearningSections } = await server.ssrLoadModule('/src/features/academic/utils/lessonContent.js'))
  ;({ mockRequest } = await server.ssrLoadModule('/src/shared/services/mockApi.js'))
})

after(async () => { await server?.close() })

test('workspace navigation keeps parent destination marked on Mục 2 detail routes', () => {
  const academicDetailHtml = renderToString(
    createElement(MemoryRouter, { initialEntries: ['/academic/lessons/9321'] },
      createElement(WorkspaceNavigation, { role: 'TEACHER' })),
  )
  assert.match(academicDetailHtml, /<a aria-current="location" href="\/academic"/)

  const studentDetailHtml = renderToString(
    createElement(MemoryRouter, { initialEntries: ['/curriculum/lessons/9321'] },
      createElement(WorkspaceNavigation, { role: 'STUDENT' })),
  )
  assert.match(studentDetailHtml, /<a aria-current="location" href="\/curriculum"/)

  const classroomHtml = renderToString(
    createElement(MemoryRouter, { initialEntries: ['/classrooms'] },
      createElement(WorkspaceNavigation, { role: 'ADMIN' })),
  )
  assert.match(classroomHtml, /<a aria-current="page" href="\/classrooms"/)
})

test('lesson sections parse, serialize, and render in editor and reader cleanly', () => {
  const serialized = serializeLearningSections([
    { title: 'Ghi nhớ', content: 'Cộng từ phải sang trái.' },
    { title: 'Ví dụ', content: '27 + 15 = 42' },
  ])
  assert.equal(serialized, '# Ghi nhớ\nCộng từ phải sang trái.\n\n# Ví dụ\n27 + 15 = 42')
  const parsed = parseLearningSections(serialized)
  assert.deepEqual(parsed, [
    { title: 'Ghi nhớ', content: 'Cộng từ phải sang trái.' },
    { title: 'Ví dụ', content: '27 + 15 = 42' },
  ])

  const editorSingle = renderToString(createElement(LessonSectionsEditor, {
    sections: [{ title: 'Mục 1', content: 'Nội dung' }],
    onChange: () => {},
  }))
  assert.match(editorSingle, /class="is-remove" disabled=""/)

  const editorEmpty = renderToString(createElement(LessonSectionsEditor, {
    sections: [],
    onChange: () => {},
  }))
  assert.match(editorEmpty, /Chưa có mục nhỏ/)

  const readerHtml = renderToString(createElement(LessonReading, {
    lesson: {
      learningContent: serialized,
      images: [
        { url: '/before.png', placement: 'BEFORE_CONTENT', alignment: 'LEFT', displaySize: 'SMALL', altText: 'Ảnh đầu' },
        { url: '/after.png', placement: 'AFTER_CONTENT', alignment: 'RIGHT', displaySize: 'LARGE', caption: 'Ảnh cuối' },
      ],
    },
    emptyTitle: 'Trống',
    emptyDescription: 'Chưa có nội dung',
  }))
  assert.match(readerHtml, /class="is-left is-small"/)
  assert.match(readerHtml, /class="is-right is-large"/)
  assert.match(readerHtml, /Ghi nhớ/)
  assert.match(readerHtml, /27 \+ 15 = 42/)
})

test('classroom CRUD, candidate enrollment, and student profile update obey role permissions in mock API', async () => {
  await withWindowSession(async () => {
    await mockRequest('/api/auth/login', { method: 'POST', body: { email: 'student.binh@example.test' } })
    await assert.rejects(mockRequest('/api/classrooms'), { status: 403 })

    await mockRequest('/api/auth/login', { method: 'POST', body: { email: 'admin.demo@example.test' } })
    const teachers = await mockRequest('/api/classrooms/teachers')
    assert.ok(teachers.some(t => t.email === 'teacher.demo@example.test'))

    const adminCreated = await mockRequest('/api/classrooms', {
      method: 'POST',
      body: { name: 'Lớp 2C - Admin', schoolYear: '2026-2027', teacherId: teachers[0].id },
    })
    assert.equal(adminCreated.teacherId, teachers[0].id)

    await mockRequest(`/api/classrooms/${adminCreated.id}`, {
      method: 'PUT',
      body: { name: 'Lớp 2C - Đã sửa', schoolYear: '2027-2028' },
    })
    const editedClassroom = (await mockRequest('/api/classrooms')).find(item => item.id === adminCreated.id)
    assert.equal(editedClassroom?.name, 'Lớp 2C - Đã sửa')
    assert.equal(editedClassroom.schoolYear, '2027-2028')
    assert.equal(editedClassroom.teacherId, teachers[0].id)

    const candidates = await mockRequest('/api/students/candidates?email=student.chi@example.test')
    assert.equal(candidates.length, 1)
    await mockRequest(`/api/classrooms/${adminCreated.id}/students`, {
      method: 'POST',
      body: { studentId: candidates[0].id },
    })

    const roster = await mockRequest(`/api/classrooms/${adminCreated.id}/students?search=Chi`)
    assert.equal(roster.length, 1)
    assert.equal(roster[0].email, 'student.chi@example.test')
    assert.deepEqual(await mockRequest(`/api/classrooms/${adminCreated.id}/students?search=khong-ton-tai`), [])

    const updatedStudent = await mockRequest(`/api/students/${candidates[0].id}`, {
      method: 'PATCH',
      body: { fullName: 'Bạn Chi Đã Sửa', sex: 'FEMALE', dateOfBirth: '2018-12-21' },
    })
    assert.equal(updatedStudent.fullName, 'Bạn Chi Đã Sửa')

    await mockRequest(`/api/classrooms/${adminCreated.id}/students/${candidates[0].id}`, { method: 'DELETE' })
    const rosterAfterRemove = await mockRequest(`/api/classrooms/${adminCreated.id}/students`)
    assert.equal(rosterAfterRemove.length, 0)

    await mockRequest(`/api/classrooms/${adminCreated.id}`, { method: 'DELETE' })
    assert.ok(!(await mockRequest('/api/classrooms')).some(item => item.id === adminCreated.id))
  })
})

test('shared vs private curriculum permissions and classroom assignment work end to end in mock API', async () => {
  await withWindowSession(async () => {
    await mockRequest('/api/auth/login', { method: 'POST', body: { email: 'teacher.demo@example.test' } })
    const subjects = await mockRequest('/api/subjects')
    const shared = subjects.find(item => item.shared)
    assert.ok(shared)

    await assert.rejects(
      mockRequest(`/api/subjects/${shared.id}`, { method: 'PUT', body: { name: 'Sửa chung' } }),
      { status: 409 },
    )
    await assert.rejects(
      mockRequest('/api/topics', { method: 'POST', body: { name: 'Chủ đề lậu', subjectId: shared.id } }),
      { status: 409 },
    )

    const privateSubject = await mockRequest('/api/subjects', { method: 'POST', body: { name: 'Toán ôn tập riêng' } })
    assert.equal(privateSubject.shared, false)

    const topic = await mockRequest('/api/topics', { method: 'POST', body: { name: 'Chủ đề 1', subjectId: privateSubject.id } })
    const lesson = await mockRequest('/api/lessons', {
      method: 'POST',
      body: {
        name: 'Bài 1',
        description: 'Mô tả bài 1',
        learningContent: '# Phần 1\nNội dung ôn tập',
        images: [{ url: '/math-bunny.svg', altText: 'Thỏ', caption: 'Minh họa', placement: 'BEFORE_CONTENT', alignment: 'CENTER', displaySize: 'MEDIUM' }],
        topicId: topic.id,
      },
    })
    assert.equal(lesson.subjectName, 'Toán ôn tập riêng')
    assert.equal(lesson.images.length, 1)

    const [classroom] = await mockRequest('/api/classrooms')
    const assignments = await mockRequest(`/api/subjects/${privateSubject.id}/classrooms`, {
      method: 'PUT',
      body: { classroomIds: [classroom.id] },
    })
    assert.equal(assignments.find(item => item.classroomId === classroom.id)?.assigned, true)

    await mockRequest('/api/auth/login', { method: 'POST', body: { email: 'student.an@example.test' } })
    const studentClassrooms = await mockRequest('/api/subjects/student/classrooms')
    assert.ok(studentClassrooms[0].programs.some(program => program.id === privateSubject.id))
    const studentLesson = await mockRequest(`/api/lessons/${lesson.id}`)
    assert.equal(studentLesson.learningContent, '# Phần 1\nNội dung ôn tập')
  })
})

test('a student sees no programs for their class before assignment and loses access after withdrawal', async () => {
  await withWindowSession(async () => {
    const logIn = email => mockRequest('/api/auth/login', { method: 'POST', body: { email } })
    await logIn('teacher.demo@example.test')
    const classroom = await mockRequest('/api/classrooms', {
      method: 'POST', body: { name: 'Lớp kiểm thử chương trình', schoolYear: '2026-2027' },
    })
    const [candidate] = await mockRequest('/api/students/candidates?email=student.chi@example.test')
    await mockRequest(`/api/classrooms/${classroom.id}/students`, { method: 'POST', body: { studentId: candidate.id } })
    const subject = await mockRequest('/api/subjects', { method: 'POST', body: { name: 'Chương trình kiểm thử' } })
    const topic = await mockRequest('/api/topics', { method: 'POST', body: { name: 'Phép cộng', subjectId: subject.id } })
    const lesson = await mockRequest('/api/lessons', { method: 'POST', body: { name: 'Cộng có nhớ', topicId: topic.id } })
    const assignmentPath = `/api/subjects/${subject.id}/classrooms`
    const lessonPath = `/api/lessons/${lesson.id}`

    await logIn('student.chi@example.test')
    const classrooms = await mockRequest('/api/subjects/student/classrooms')
    assert.deepEqual(classrooms.find(item => item.classroomId === classroom.id)?.programs, [])
    await assert.rejects(mockRequest(lessonPath), { status: 404 })

    await logIn('teacher.demo@example.test')
    await mockRequest(assignmentPath, { method: 'PUT', body: { classroomIds: [classroom.id] } })
    await logIn('student.chi@example.test')
    assert.equal((await mockRequest(lessonPath)).id, lesson.id)

    await logIn('teacher.demo@example.test')
    await mockRequest(assignmentPath, { method: 'PUT', body: { classroomIds: [] } })
    await logIn('student.chi@example.test')
    await assert.rejects(mockRequest(lessonPath), { status: 404 })
  })
})

test('reopening an edited lesson preserves the content and reordered image settings', async () => {
  await withWindowSession(async () => {
    await mockRequest('/api/auth/login', { method: 'POST', body: { email: 'teacher.demo@example.test' } })
    const subject = await mockRequest('/api/subjects', { method: 'POST', body: { name: 'Toán có minh họa' } })
    const topic = await mockRequest('/api/topics', { method: 'POST', body: { name: 'Phép trừ', subjectId: subject.id } })
    const firstImage = { url: '/first.svg', altText: 'Ảnh một', placement: 'AFTER_CONTENT', alignment: 'LEFT', displaySize: 'SMALL' }
    const secondImage = { url: '/second.svg', altText: 'Ảnh hai', placement: 'AFTER_CONTENT', alignment: 'RIGHT', displaySize: 'LARGE' }
    const lesson = await mockRequest('/api/lessons', {
      method: 'POST', body: { name: 'Trừ có nhớ', topicId: topic.id, images: [firstImage, secondImage] },
    })
    const learningContent = '# Ghi nhớ\nTrừ hàng đơn vị trước.'
    const images = [secondImage, { ...firstImage, placement: 'BEFORE_CONTENT', alignment: 'CENTER', displaySize: 'MEDIUM' }]
    const lessonPath = `/api/lessons/${lesson.id}`
    await mockRequest(lessonPath, { method: 'PUT', body: { topicId: topic.id, learningContent, images } })

    const reopened = await mockRequest(lessonPath)
    assert.equal(reopened.learningContent, learningContent)
    assert.deepEqual(reopened.images, images)

    const html = renderToString(createElement(LessonReading, { lesson: reopened }))
    assert.match(html, /<figure class="is-center is-medium">[^]*?alt="Ảnh một"[^]*?Ghi nhớ[^]*?<figure class="is-right is-large">[^]*?alt="Ảnh hai"/)
  })
})
