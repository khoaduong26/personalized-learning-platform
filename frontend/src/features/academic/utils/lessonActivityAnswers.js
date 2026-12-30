export function isActivityComplete(activity, answer, matches) {
  if (activity.type === 'MATCHING') {
    return Boolean(activity.pairs?.length) && activity.pairs.every((_, index) => Number.isInteger(matches[index]))
  }
  if (activity.type === 'NUMBER_LINE' || activity.type === 'ABACUS') return true
  return String(answer ?? '').trim() !== ''
}

export function checkActivityAnswer(activity, answer, matches, position) {
  if (!isActivityComplete(activity, answer, matches)) return null
  switch (activity.type) {
    case 'CHOICE': return String(answer) === String(activity.correctIndex)
    case 'MATCHING': return activity.pairs.every((_, index) => matches[index] === index)
    case 'NUMBER_LINE':
    case 'ABACUS': return position === activity.answer
    case 'NUMBER': return /^\d+$/.test(String(answer).trim()) && Number(answer) === activity.answer
    default: return false
  }
}
