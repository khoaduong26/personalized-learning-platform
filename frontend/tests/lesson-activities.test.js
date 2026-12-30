import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import { checkActivityAnswer, isActivityComplete } from '../src/features/academic/utils/lessonActivityAnswers.js'

const activities = [
  { type: 'CHOICE', prompt: 'Chọn kết quả', options: ['4', '6'], correctIndex: 1 },
  { type: 'NUMBER', prompt: 'Điền số', answer: 6 },
  { type: 'MATCHING', prompt: 'Ghép cặp', pairs: [{ left: '2 + 2', right: '4' }, { left: '3 + 3', right: '6' }] },
  { type: 'NUMBER_LINE', prompt: 'Chọn 6', start: 0, end: 10, answer: 6 },
  { type: 'ABACUS', prompt: 'Biểu diễn 6', start: 0, end: 10, answer: 6 },
]

let server
let LessonActivities
before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  LessonActivities = (await server.ssrLoadModule('/src/features/academic/components/LessonActivities.jsx')).default
})
after(async () => { await server?.close() })

test('all five activity formats render with accessible controls', () => {
  const html = renderToString(createElement(LessonActivities, { activities }))
  for (const a of activities) assert.ok(html.includes(`data-activity-type="${a.type}"`))
  assert.match(html, /type="radio"/)
  assert.match(html, /inputMode="numeric"|inputmode="numeric"/)
  assert.match(html, /Chọn vế tương ứng/)
  assert.match(html, /aria-pressed="true"/)
  assert.match(html, /aria-label="Chọn 1"/)
  assert.equal(renderToString(createElement(LessonActivities, { activities: [] })), '')
})

test('choice and number check incomplete, correct, wrong and invalid input', () => {
  const [choice, number] = activities
  assert.equal(checkActivityAnswer(choice, '', {}, 0), null)
  assert.equal(checkActivityAnswer(choice, '1', {}, 0), true)
  assert.equal(checkActivityAnswer(choice, '0', {}, 0), false)
  for (const value of ['6', ' 6 ']) assert.equal(checkActivityAnswer(number, value, {}, 0), true)
  for (const value of ['5', '-6', '6.0', 'abc']) assert.equal(checkActivityAnswer(number, value, {}, 0), false)
  assert.equal(checkActivityAnswer(number, ' ', {}, 0), null)
})

test('matching requires every pair and detects swapped answers', () => {
  const matching = activities[2]
  assert.equal(isActivityComplete(matching, '', { 0: 0 }), false)
  assert.equal(checkActivityAnswer(matching, '', { 0: 0, 1: 1 }), true)
  assert.equal(checkActivityAnswer(matching, '', { 0: 1, 1: 0 }), false)
  assert.equal(isActivityComplete({ type: 'MATCHING', pairs: [] }, '', {}), false)
})

test('visual formats accept the selected value and reject other positions', () => {
  for (const a of activities.slice(3)) {
    assert.equal(checkActivityAnswer(a, '', {}, 6), true)
    assert.equal(checkActivityAnswer(a, '', {}, 0), false)
    assert.equal(checkActivityAnswer(a, '', {}, 10), false)
  }
})
