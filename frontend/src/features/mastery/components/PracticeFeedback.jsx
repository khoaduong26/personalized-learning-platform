import { gapStatusLabel, masteryLevelLabel } from '../utils/masteryPresentation'

const messages = {
  LOW_ATTEMPT: 'Điểm lần này chưa đạt mục tiêu luyện tập.',
  LOW_MASTERY: 'Em cần củng cố thêm kiến thức của bài này.',
  INSUFFICIENT_EVIDENCE: 'Cần thêm lượt đánh giá hoặc câu hỏi khác để xác nhận.',
  OPEN_GAP: 'Khoảng trống kiến thức vẫn cần được củng cố.',
  EARLIER_STEP: 'Em cần hoàn thành bước trước.',
}

export default function PracticeFeedback({ feedback }) {
  if (!feedback) return null
  const { attemptScore, practiceTarget, masteryScore, masteryLevel, gapStatus, sufficientEvidence } = feedback
  return <div className="exercise-result-item">
    <strong>{feedback.stepStatus === 'COMPLETED' ? 'Đã hoàn thành bước học' : 'Bước học đang tiếp tục'}</strong>
    <p>Điểm bài luyện tập lần này {Number(attemptScore.toFixed(2))}/100 · Mục tiêu {practiceTarget}/100</p>
    <p>Điểm thành thạo {Number(masteryScore.toFixed(2))}/100</p>
    <p>Mức độ thành thạo · {masteryLevelLabel(masteryLevel, sufficientEvidence)}</p>
    <p>Trạng thái khoảng trống · {gapStatus ? gapStatusLabel(gapStatus) : 'Không có khoảng trống'}</p>
    <p>{sufficientEvidence ? 'Đủ' : 'Chưa đủ'} bằng chứng · {feedback.evidenceCount} lượt đánh giá, {feedback.distinctQuestionCount} câu khác nhau đã trả lời</p>
    {feedback.blockers?.split(',').filter(code => messages[code]).map(code => <p key={code}>{messages[code]}</p>)}
  </div>
}
