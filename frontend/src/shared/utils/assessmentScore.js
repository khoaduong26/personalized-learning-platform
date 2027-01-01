const scoreFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

export function scoreOnTen(score, maxScore) {
  if (score == null || maxScore == null || !Number.isFinite(Number(score))
    || !Number.isFinite(Number(maxScore)) || Number(maxScore) <= 0) return '—'
  return scoreFormatter.format(Math.round(Number(score) / Number(maxScore) * 100) / 10)
}
