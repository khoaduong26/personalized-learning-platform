import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import LessonActivities from '../../src/features/academic/components/LessonActivities'

const fixtures = [
  { type: 'CHOICE', prompt: 'Chọn kết quả', options: ['4', '6'], correctIndex: 1 },
  { type: 'NUMBER', prompt: 'Điền số', answer: 6 },
  { type: 'MATCHING', prompt: 'Ghép cặp', pairs: [{ left: '2 + 2', right: '4' }, { left: '3 + 3', right: '6' }] },
  { type: 'NUMBER_LINE', prompt: 'Chọn 6', start: 0, end: 10, answer: 6 },
  { type: 'ABACUS', prompt: 'Biểu diễn 6', start: 0, end: 10, answer: 6 },
]
const tick = () => new Promise(resolve => setTimeout(resolve, 50))

function setValue(element, value) {
  const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value)
  element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}

export async function runActivityChecks() {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    root.render(createElement(LessonActivities, { activities: fixtures }))
    await tick()
    const results = []
    for (const form of container.querySelectorAll('form[data-activity-type]')) {
      const type = form.dataset.activityType
      const submit = form.querySelector('button[type=submit]')
      function answer(correct) {
        if (type === 'CHOICE') form.querySelectorAll('input[type=radio]')[correct ? 1 : 0].click()
        else if (type === 'NUMBER') setValue(form.querySelector('input'), correct ? '6' : '5')
        else if (type === 'MATCHING') {
          form.querySelectorAll('select').forEach((select, index) => setValue(select, String(correct ? index : 1 - index)))
        } else if (type === 'NUMBER_LINE') {
          [...form.querySelectorAll('button[type=button]')].find(button => button.textContent === (correct ? '6' : '5')).click()
        } else form.querySelector(`[aria-label="Chọn ${correct ? 6 : 5}"]`).click()
      }
      answer(false); await tick()
      const enabled = !submit.disabled
      if (enabled) submit.click()
      await tick()
      const wrong = Boolean(form.querySelector('.lesson-activity-hint'))
      answer(true); await tick()
      if (!submit.disabled) submit.click()
      await tick()
      results.push({ type, enabled, wrong, correct: Boolean(form.querySelector('.lesson-activity-success')) })
    }
    return results
  } finally { root.unmount(); container.remove() }
}
