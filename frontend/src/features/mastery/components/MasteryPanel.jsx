import { useEffect, useState } from 'react'
import {
  getClassroomMasteryDashboard, getKnowledgeGaps, getMasteryHistory,
  getMasteryProfile, getStudentErrors,
} from '../services/masteryApi'
import { gapStatusLabel, masteryLevelLabel, openGapCount, triggerSourceLabel } from '../utils/masteryPresentation'
import { masteryDefaults } from '../../../shared/utils/mastery'
import '../styles/mastery.css'

function MasteryHistory({ mastery }) {
  const [history, setHistory] = useState([])
  const [state, setState] = useState('idle')
  const [message, setMessage] = useState('')

  const loadHistory = () => {
    setState('loading')
    getMasteryHistory(mastery.id)
      .then(items => { setHistory(items); setState('ready') })
      .catch(error => { setMessage(error.message); setState('error') })
  }

  return <details className="mastery-history" onToggle={event => {
    if (event.currentTarget.open && state === 'idle') loadHistory()
  }}>
    <summary>Xem lịch sử</summary>
    {state === 'loading' && <p className="mastery-empty" role="status">Đang tải lịch sử…</p>}
    {state === 'error' && <><p className="mastery-error" role="alert">{message}</p><button type="button" className="mastery-retry" onClick={loadHistory}>Thử tải lại</button></>}
    {state === 'ready' && (history.length
      ? <ol className="mastery-history-list">{history.map(item => <li key={item.id}>
        <span>{item.oldScore == null ? 'Đánh giá lần đầu' : `${Math.round(item.oldScore)} → ${Math.round(item.newScore)} điểm`}</span>
        <time dateTime={item.recordedAt}>{new Date(item.recordedAt).toLocaleDateString('vi-VN')}</time>
        <small>{triggerSourceLabel(item.triggerSource)}</small>
      </li>)}</ol>
      : <p className="mastery-empty">Chưa có lần cập nhật trước đó.</p>)}
  </details>
}

function ClassroomDashboard({ classroomId }) {
  const [result, setResult] = useState({ classroomId: null, items: [], error: '' })
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!classroomId) return undefined
    let active = true
    getClassroomMasteryDashboard(classroomId)
      .then(items => { if (active) setResult({ classroomId, items, error: '' }) })
      .catch(error => { if (active) setResult({ classroomId, items: [], error: error.message }) })
    return () => { active = false }
  }, [classroomId, revision])

  const state = !classroomId ? 'empty' : result.classroomId !== classroomId ? 'loading' : result.error ? 'error' : 'ready'
  const items = result.classroomId === classroomId ? result.items : []

  return <section className="mastery-dashboard" aria-labelledby="mastery-dashboard-title">
    <div className="mastery-section-heading">
      <div><h4 id="mastery-dashboard-title">Tổng quan năng lực lớp</h4><p>Điểm trung bình tính trên học sinh đã có dữ liệu cho từng bài học.</p></div>
      <span className="mastery-threshold-note">Cần xem lại khi dưới {items[0]?.gapThreshold ?? masteryDefaults.gapThreshold}/100</span>
    </div>
    {state === 'loading' && <p className="mastery-empty" role="status">Đang tải thống kê lớp…</p>}
    {state === 'error' && <><p className="mastery-error" role="alert">{result.error}</p>
      <button className="mastery-retry" type="button" onClick={() => { setResult({ classroomId: null, items: [], error: '' }); setRevision(value => value + 1) }}>Thử tải lại thống kê</button></>}
    {(state === 'empty' || (state === 'ready' && !items.length)) && <p className="mastery-empty">Chưa có dữ liệu năng lực để tổng hợp cho lớp này.</p>}
    {state === 'ready' && items.length > 0 && <ul className="mastery-dashboard-list">
      {[...items].sort((a, b) => b.studentsNeedingReview - a.studentsNeedingReview || b.studentsTracked - a.studentsTracked).map(item => {
        const average = Math.round(Number(item.averageMastery) || 0)
        const reviewShare = item.studentsTracked ? Math.round(100 * item.studentsNeedingReview / item.studentsTracked) : 0
        return <li key={item.lessonId}>
          <div className="mastery-dashboard-copy">
            <strong>{item.lessonName || `Bài học ${item.lessonId}`}</strong>
            <span>{item.studentsNeedingReview}/{item.studentsTracked} học sinh cần xem lại</span>
          </div>
          <div className="mastery-dashboard-meter" role="img" aria-label={`Điểm trung bình ${average} trên 100; ${item.studentsNeedingReview} trên ${item.studentsTracked} học sinh cần xem lại`}>
            <span style={{ width: `${Math.max(0, Math.min(100, average))}%` }} />
          </div>
          <b>{average}<small>/100</small></b>
          <div className="mastery-review-meter" aria-hidden="true"><span style={{ width: `${reviewShare}%` }} /></div>
        </li>
      })}
    </ul>}
  </section>
}

export default function MasteryPanel({ students, classroomId }) {
  const [studentId, setStudentId] = useState('')
  const [profile, setProfile] = useState([])
  const [gaps, setGaps] = useState([])
  const [errors, setErrors] = useState([])
  const [state, setState] = useState('idle')
  const [message, setMessage] = useState('')
  const [loadedStudentId, setLoadedStudentId] = useState('')
  const [revision, setRevision] = useState(0)

  const selectedStudentId = students.some(student => String(student.id) === studentId)
    ? studentId
    : String(students[0]?.id ?? '')

  useEffect(() => {
    if (!selectedStudentId) return undefined
    const controller = new AbortController()
    Promise.all([
      getMasteryProfile(selectedStudentId, classroomId),
      getKnowledgeGaps(selectedStudentId, classroomId),
      getStudentErrors(selectedStudentId, classroomId),
    ])
      .then(([masteries, knowledgeGaps, studentErrors]) => {
        if (controller.signal.aborted) return
        setProfile(masteries)
        setGaps(knowledgeGaps)
        setErrors(studentErrors)
        setMessage('')
        setState('ready')
        setLoadedStudentId(`${classroomId}:${selectedStudentId}`)
      })
      .catch(error => {
        if (controller.signal.aborted) return
        setMessage(error.message)
        setState('error')
        setLoadedStudentId(`${classroomId}:${selectedStudentId}`)
      })
    return () => controller.abort()
  }, [selectedStudentId, classroomId, revision])

  const selected = students.find(student => String(student.id) === selectedStudentId)
  const isLoading = Boolean(selectedStudentId) && (loadedStudentId !== `${classroomId}:${selectedStudentId}` || state === 'loading')
  const scored = profile.filter(item => item.score != null && item.level !== 'NOT_STARTED')
  const average = scored.length
    ? Number((scored.reduce((sum, item) => sum + Number(item.score), 0) / scored.length).toFixed(2))
    : null
  const activeGapCount = openGapCount(gaps)

  return <section className="mastery-panel" aria-labelledby="mastery-title">
    <div className="mastery-panel-heading">
      <div><h3 id="mastery-title">Hồ sơ năng lực</h3><p>Xem bài học cần ôn, mức thành thạo và các lần cập nhật.</p></div>
      {students.length > 0 && <label>Chọn học sinh<select aria-label="Chọn học sinh xem hồ sơ năng lực" value={selectedStudentId} onChange={event => setStudentId(event.target.value)}>
        {students.map(student => <option key={student.id} value={student.id}>{student.fullName}</option>)}
      </select></label>}
    </div>
    <ClassroomDashboard classroomId={classroomId} />
    {!students.length ? <p className="mastery-empty">Thêm học sinh vào lớp để bắt đầu theo dõi năng lực.</p>
      : isLoading ? <p className="mastery-empty" role="status">Đang tải hồ sơ của {selected?.fullName}…</p>
        : state === 'error' ? <><p className="mastery-error" role="alert">{message}</p>
          <button className="mastery-retry" type="button" onClick={() => { setState('loading'); setRevision(value => value + 1) }}>Thử tải lại hồ sơ</button></>
          : <>
            <div className="mastery-summary">
              <div><strong>{average == null ? 'Chưa có dữ liệu' : <>{average}<small>/100</small></>}</strong><span>Điểm trung bình các kiến thức</span></div>
              <div><strong>{scored.length}</strong><span>Kiến thức đã được đánh giá</span></div>
              <div><strong>{activeGapCount}</strong><span>Khoảng trống đang cần ôn</span></div>
            </div>
            <p className="mastery-level-legend">Kết quả chưa đủ bằng chứng cần được đánh giá thêm trước khi xác nhận.</p>
            <div className="mastery-content-grid">
              <section><h4>Mức độ thành thạo và lịch sử</h4>{profile.length ? <ul className="mastery-list">{profile.map(item => <li key={item.id} className="mastery-profile-row">
                <div><strong>{item.lessonName || `Bài học ${item.lessonId}`}</strong><span>{masteryLevelLabel(item.level, Boolean(item.sufficientEvidence))}</span>
                  <span>{item.sufficientEvidence ? 'Đủ' : 'Chưa đủ'} bằng chứng · {item.evidenceCount ?? 0} lượt, {item.distinctQuestionCount ?? 0} câu khác nhau</span>
                  <MasteryHistory mastery={item} /></div>
                <b>{item.score == null || item.level === 'NOT_STARTED' ? '—' : Number(item.score.toFixed(2)) + '/100'}</b>
              </li>)}</ul> : <p className="mastery-empty">Chưa có kết quả bài làm được phân tích.</p>}</section>
              <section><h4>Khoảng trống kiến thức</h4>{gaps.length ? <ul className="mastery-list">{gaps.map(gap => <li key={gap.id}>
                <div><strong>{gap.lessonName || `Bài học ${gap.lessonId}`}</strong><span>{gap.rootCause || 'Chưa có ghi chú nguyên nhân.'}</span><small className={`mastery-gap-status gap-${String(gap.status).toLowerCase()}`}>{gapStatusLabel(gap.status)}</small></div>
                <b className={`mastery-priority priority-${String(gap.priority).toLowerCase()}`}>{gap.priority}</b>
              </li>)}</ul> : <p className="mastery-empty">Chưa phát hiện kiến thức cần củng cố.</p>}</section>
            </div>
            <section className="mastery-errors"><h4>Câu trả lời cần xem lại</h4>{errors.length ? <ul className="mastery-list">{errors.map(error => <li key={error.id} className="mastery-error-item"><div>
              <strong>{error.questionContent || error.errorType}</strong>
              <span>{error.lessonName || `Bài học ${error.lessonId}`} · {error.assessmentTitle || 'Bài luyện tập'} · {new Date(error.createdAt).toLocaleDateString('vi-VN')}</span>
              <details className="mastery-error-detail"><summary>Xem câu trả lời và đáp án</summary>
                <dl>
                  <div><dt>Học sinh trả lời</dt><dd>{error.studentAnswers?.length ? error.studentAnswers.join(' · ') : 'Chưa trả lời'}</dd></div>
                  <div><dt>Đáp án đúng</dt><dd>{error.correctAnswers?.length ? error.correctAnswers.join(' · ') : 'Chưa có đáp án'}</dd></div>
                  <div><dt>Điểm câu hỏi</dt><dd>{error.awardedScore ?? 0}/{error.score ?? 0}</dd></div>
                </dl>
                {error.explanation && <p>{error.explanation}</p>}
                {error.description && <p>{error.description}</p>}
              </details>
            </div></li>)}</ul> : <p className="mastery-empty">Chưa ghi nhận câu trả lời sai.</p>}</section>
          </>}
  </section>
}
