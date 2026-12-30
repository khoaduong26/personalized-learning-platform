import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getClassroomMasteryDashboard } from '../services/masteryApi'
import { formatMasteryScore } from '../utils/masteryPresentation'
import { masteryDefaults } from '../../../shared/utils/mastery'
import '../styles/mastery-summary-chart.css'

const visibleLimit = 6

function LessonProgress({ item }) {
  const score = Number(item.averageMastery)
  const threshold = item.gapThreshold ?? masteryDefaults.gapThreshold
  const evidenceKnown = item.studentsNeedingEvidence != null
  const provisional = evidenceKnown && item.studentsNeedingEvidence > 0
  return <li className="mastery-lesson-row">
    <div className="mastery-lesson-copy">
      <h5>{item.lessonName || 'Bài học ' + item.lessonId}</h5>
      <div className="mastery-lesson-status">
        <span className={item.studentsNeedingReview > 0 ? 'mastery-status-review' : 'mastery-status-neutral'}>
          {item.studentsNeedingReview}/{item.studentsTracked} học sinh cần ôn
        </span>
        {provisional && <span className="mastery-status-evidence">{item.studentsNeedingEvidence} cần thêm bằng chứng</span>}
      </div>
    </div>
    <div className="mastery-lesson-score">
      <div><span>{!evidenceKnown ? 'Chưa rõ mức bằng chứng' : provisional ? 'Điểm trung bình tạm tính' : 'Điểm trung bình'}</span>
        <strong>{formatMasteryScore(score)}<small>/100</small></strong></div>
      <div className="mastery-score-track" role="progressbar" aria-label={'Điểm trung bình ' + (item.lessonName || 'bài học')}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}
        aria-valuetext={formatMasteryScore(score) + ' trên 100' + (!evidenceKnown ? ', chưa rõ mức bằng chứng' : provisional ? ', tạm tính' : '')}>
        <span style={{ width: Math.max(0, Math.min(100, score)) + '%' }} />
        <i aria-hidden="true" style={{ left: threshold + '%' }} />
      </div>
    </div>
  </li>
}

export default function ClassroomMasteryOverview({ classroomId, canOpenLearningPath = false }) {
  const [result, setResult] = useState({ state: 'loading', items: [], error: '' })
  const [revision, setRevision] = useState(0)
  const [filter, setFilter] = useState('all')
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!classroomId) return
    let active = true
    getClassroomMasteryDashboard(classroomId)
      .then(items => { if (active) setResult({ state: 'ready', items, error: '' }) })
      .catch(error => { if (active) setResult({ state: 'error', items: [], error: error.message }) })
    return () => { active = false }
  }, [classroomId, revision])

  const { items, state, error } = result
  const threshold = items[0]?.gapThreshold ?? masteryDefaults.gapThreshold
  const reviewCount = items.filter(item => item.studentsNeedingReview > 0).length
  const evidenceKnown = items.every(item => item.studentsNeedingEvidence != null)
  const evidenceCount = items.filter(item => item.studentsNeedingEvidence > 0).length
  const reviewLessons = items.filter(item => item.studentsNeedingReview > 0).length
  const evidenceOnly = items.filter(item => !item.studentsNeedingReview && item.studentsNeedingEvidence > 0).length
  const otherLessons = items.length - reviewLessons - evidenceOnly
  const lessons = items.filter(item => filter === 'all' ||
    (filter === 'review' && item.studentsNeedingReview > 0) ||
    (filter === 'evidence' && item.studentsNeedingEvidence > 0))
    .sort((a, b) => b.studentsNeedingReview - a.studentsNeedingReview ||
      b.studentsNeedingEvidence - a.studentsNeedingEvidence || (a.lessonName || '').localeCompare(b.lessonName || '', 'vi'))

  function retry() {
    setResult({ state: 'loading', items: [], error: '' })
    setRevision(value => value + 1)
  }

  return <section className="mastery-overview" aria-labelledby="mastery-overview-title">
    <div className="mastery-section-heading">
      <div><h4 id="mastery-overview-title">Kết quả theo bài học</h4>
        <p>Ưu tiên xem các bài có nhiều học sinh cần ôn.</p></div>
    </div>
    {!classroomId && <p className="mastery-empty">Chọn lớp để xem tiến độ.</p>}
    {classroomId && state === 'loading' && <p className="mastery-empty" role="status">Đang tải tiến độ lớp…</p>}
    {state === 'error' && <div className="mastery-empty"><p className="mastery-error" role="alert">{error}</p>
      <button className="ui-button" type="button" onClick={retry}>Thử tải lại</button></div>}
    {state === 'ready' && !items.length && <p className="mastery-empty">Lớp chưa có kết quả đánh giá để tổng hợp.</p>}
    {state === 'ready' && items.length > 0 && <>
      <div className="mastery-summary">
        <div><strong>{items.length}</strong><span>Bài đã có kết quả</span></div>
        <div><strong>{reviewCount}</strong><span>Bài có học sinh cần ôn</span></div>
        <div><strong>{evidenceKnown ? evidenceCount : '—'}</strong><span>Bài cần thêm bằng chứng</span></div>
      </div>
      <section className="mastery-summary-chart" aria-label="Phân bố bài học theo nhu cầu hỗ trợ">
        <h5>Phân bố bài học</h5>
        <div className="mastery-summary-chart-bar" role="img"
          aria-label={`${reviewLessons} bài cần ôn, ${evidenceOnly} bài chỉ cần thêm bằng chứng, ${otherLessons} bài còn lại`}>
          <span className="is-review" style={{ flex: reviewLessons }} />
          <span className="is-evidence" style={{ flex: evidenceOnly }} />
          <span className="is-other" style={{ flex: otherLessons }} />
        </div>
        <ul>
          <li><i className="is-review" /> Có học sinh cần ôn · {reviewLessons}</li>
          <li><i className="is-evidence" /> Chỉ cần thêm bằng chứng · {evidenceOnly}</li>
          <li><i className="is-other" /> Bài còn lại · {otherLessons}</li>
        </ul>
        {reviewLessons > 0 && <div className="mastery-chart-actions">
          <button type="button" className="ui-button" onClick={() => { setFilter('review'); setExpanded(false) }}>Xem bài cần ôn</button>
          {canOpenLearningPath && <Link className="ui-button" to={`/learning-paths?classroomId=${classroomId}`}>Xem lộ trình lớp</Link>}
        </div>}
      </section>
      {!evidenceKnown && <p className="mastery-explanation">Máy chủ chưa cung cấp số liệu về bằng chứng của lớp.</p>}
      <p className="mastery-explanation">Vạch trên thanh điểm đánh dấu mốc {threshold}/100. Điểm dưới mốc cần ôn. Điểm trung bình chỉ tính học sinh đã có kết quả. Một bài có thể nằm trong cả hai nhóm cần chú ý.</p>
      <div className="mastery-list-toolbar">
        <h5>Danh sách bài học</h5>
        <label>Lọc bài
          <select value={filter} onChange={event => { setFilter(event.target.value); setExpanded(false) }}>
            <option value="all">Tất cả bài</option>
            <option value="review">Có học sinh cần ôn</option>
            <option value="evidence" disabled={!evidenceKnown}>Cần thêm bằng chứng</option>
          </select>
        </label>
      </div>
      {lessons.length ? <ul className="mastery-lesson-list">
        {(expanded ? lessons : lessons.slice(0, visibleLimit)).map(item => <LessonProgress key={item.lessonId} item={item} />)}
      </ul> : <p className="mastery-empty">Không có bài phù hợp với bộ lọc này.</p>}
      {lessons.length > visibleLimit && <button type="button" className="ui-button mastery-more"
        aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        {expanded ? 'Thu gọn danh sách' : 'Xem tất cả ' + lessons.length + ' bài'}
      </button>}
    </>}
  </section>
}
