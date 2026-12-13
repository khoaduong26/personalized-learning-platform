import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aggregateLessonMastery } from '../src/shared/utils/mastery.js'
import { masteryLevelLabel } from '../src/features/mastery/utils/masteryPresentation.js'

test('dashboard separates missing data from zero and reviews scores below proficiency', () => {
  const [summary] = aggregateLessonMastery([null, 0, 74.99, 75].map(score => ({ lessonId: 1, score })))
  assert.equal(summary.studentsTracked, 3)
  assert.equal(summary.studentsNeedingReview, 2)
  assert.equal(summary.averageMastery, (74.99 + 75) / 3)
})

test('high levels without enough evidence stay provisional', () => {
  assert.match(masteryLevelLabel('MASTERED', false), /ước lượng tạm thời/i)
  assert.match(masteryLevelLabel('PROFICIENT', false), /ước lượng tạm thời/i)
  assert.equal(masteryLevelLabel('NOT_STARTED'), 'Chưa có dữ liệu')
})
