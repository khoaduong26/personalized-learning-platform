const masteryLevels = {
  NOT_STARTED: 'Chưa có dữ liệu',
  BEGINNING: 'Bắt đầu',
  DEVELOPING: 'Đang phát triển',
  PROFICIENT: 'Thành thạo',
  MASTERED: 'Nắm vững',
}

const gapStatuses = {
  IDENTIFIED: 'Cần ôn tập',
  IN_REMEDIATION: 'Đang ôn tập',
  RESOLVED: 'Đã củng cố',
}

const gapPriorities = { HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp' }

export function formatMasteryScore(score) {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(Number(score))
}

export function masteryLevelLabel(level, sufficientEvidence) {
  if (sufficientEvidence === false && ['BEGINNING', 'DEVELOPING', 'PROFICIENT', 'MASTERED'].includes(level)) {
    return masteryLevels[level] + ' (ước lượng tạm thời)'
  }
  return masteryLevels[level] || 'Chưa xác định'
}

export function gapPriorityLabel(priority) {
  return gapPriorities[priority] || 'Chưa xác định'
}

export function gapStatusLabel(status) {
  return gapStatuses[status] || 'Chưa xác định'
}

export function openGapCount(gaps) {
  return gaps.filter(gap => gap.status !== 'RESOLVED').length
}

export function triggerSourceLabel(source) {
  const assessment = /^ASSESSMENT_(\d+)$/.exec(source || '')
  if (assessment) return `Bài kiểm tra ${assessment[1]}`
  const practice = /^LEARNING_STEP_(\d+)_ATTEMPT_(\d+)$/.exec(source || '')
  if (practice) return `Luyện tập bước ${practice[1]} · lượt ${practice[2]}`
  return 'Lần đánh giá'
}

export function historyScoreLabel(oldScore, newScore) {
  const current = formatMasteryScore(newScore) + '/100'
  if (oldScore == null) return 'Điểm ban đầu ' + current
  const previous = formatMasteryScore(oldScore)
  if (previous === formatMasteryScore(newScore)) return 'Điểm không đổi ' + current
  const increased = Number(newScore) > Number(oldScore)
  return 'Điểm ' + (increased ? 'tăng' : 'giảm') + ' từ ' + previous + '/100 ' + (increased ? 'lên ' : 'xuống ') + current
}
