export const MAX_LESSON_IMAGES = 8
const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export function validateLessonImages(files, existingCount) {
  if (files.length + existingCount > MAX_LESSON_IMAGES) return 'Mỗi bài học có tối đa 8 ảnh.'
  for (const file of files) {
    if (!['image/jpeg', 'image/png'].includes(file.type)) return 'Chọn ảnh JPEG hoặc PNG.'
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) return 'Mỗi ảnh phải có dung lượng lớn hơn 0 và tối đa 2 MB.'
  }
  return ''
}
