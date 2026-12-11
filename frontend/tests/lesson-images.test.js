import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_LESSON_IMAGES, validateLessonImages } from '../src/features/academic/utils/lessonImages.js'

test('lesson image selection obeys the upload service limits', () => {
  const valid = { type: 'image/png', size: 2 * 1024 * 1024 }
  assert.equal(validateLessonImages([valid], MAX_LESSON_IMAGES - 1), '')
  assert.match(validateLessonImages([valid], MAX_LESSON_IMAGES), /8 ảnh/)
  assert.match(validateLessonImages([{ ...valid, type: 'image/gif' }], 0), /JPEG hoặc PNG/)
  assert.match(validateLessonImages([{ ...valid, size: valid.size + 1 }], 0), /2 MB/)
  assert.match(validateLessonImages([{ ...valid, size: 0 }], 0), /lớn hơn 0/)
})
