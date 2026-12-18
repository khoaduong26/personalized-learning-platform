import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getKnowledgeGaps, getMasteryHistory, getMasteryProfile, getStudentErrors } from '../services/masteryApi'
import { formatMasteryScore, gapPriorityLabel, gapStatusLabel, historyScoreLabel, masteryLevelLabel, openGapCount, triggerSourceLabel } from '../utils/masteryPresentation'
import { masteryDefaults } from '../../../shared/utils/mastery'
import Tabs from '../../../shared/components/ui/Tabs'

function MasteryHistory({ mastery }) {
  const [result, setResult] = useState({ state: 'loading', items: [], message: '' })
  const [revision, setRevision] = useState(0)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    let active = true
    getMasteryHistory(mastery.id)
      .then(items => { if (active) setResult({ state: 'ready', items, message: '' }) })
      .catch(error => { if (active) setResult({ state: 'error', items: [], message: error.message }) })
    return () => { active = false }
  }, [mastery.id, revision])

  return <div className="mastery-history">
    {result.state === 'loading' && <p role="status">Đang tải lịch sử…</p>}
    {result.state === 'error' && <><p className="mastery-error" role="alert">{result.message}</p>
      <button className="mastery-text-button" type="button" onClick={() => {
        setResult({ state: 'loading', items: [], message: '' })
        setRevision(value => value + 1)
      }}>Thử tải lại</button></>}
    {result.state === 'ready' && (result.items.length ? <>
      <ul className="mastery-history-list">{(showAll ? result.items : result.items.slice(0, 5)).map(item => <li key={item.id}>
        <time dateTime={item.recordedAt}>{new Date(item.recordedAt).toLocaleDateString('vi-VN')}</time>
        <strong>{historyScoreLabel(item.oldScore, item.newScore)}</strong>
        <small>{triggerSourceLabel(item.triggerSource)}</small>
      </li>)}</ul>
      {result.items.length > 5 && <button className="mastery-text-button" type="button" onClick={() => setShowAll(!showAll)}>
        {showAll ? 'Thu gọn' : 'Xem tất cả ' + result.items.length + ' lần'}
      </button>}
    </> : <p className="mastery-detail-note">Chưa có lịch sử điểm.</p>)}
  </div>
}

function buildLessonRows(profile, gaps, errors) {
  const rows = new Map()
  function getRow(item, fallback) {
    const key = item.lessonId == null ? fallback : 'lesson-' + item.lessonId
    if (!rows.has(key)) rows.set(key, {
      key, name: item.lessonName || (item.lessonId == null ? 'Chưa gắn bài học' : 'Bài học ' + item.lessonId),
      mastery: null, gaps: [], errors: [],
    })
    return rows.get(key)
  }
  profile.forEach(item => { getRow(item, 'mastery-' + item.id).mastery = item })
  gaps.forEach(item => { getRow(item, 'gap-' + item.id).gaps.push(item) })
  errors.forEach(item => { getRow(item, 'error-' + item.id).errors.push(item) })
  return [...rows.values()]
}

function lessonStatus(row) {
  const item = row.mastery
  if (row.gaps.some(gap => gap.status !== 'RESOLVED')) return { label: 'Cần ôn', tone: 'review' }
  if (item?.score == null || item.level === 'NOT_STARTED') return { label: 'Chưa có điểm', tone: 'muted' }
  if (Number(item.score) < masteryDefaults.gapThreshold) return { label: 'Dưới ngưỡng', tone: 'review' }
  if (!item.sufficientEvidence) return { label: 'Chờ xác nhận', tone: 'pending' }
  return { label: 'Đạt ngưỡng', tone: 'success' }
}

function groupQuestionErrors(errors) {
  const groups = new Map()
  errors.forEach(error => {
    const content = error.questionContent?.trim().replace(/\s+/g, ' ')
    const key = content ? 'text:' + content : 'error:' + error.id
    if (!groups.has(key)) groups.set(key, { key, title: content || error.errorType || 'Câu trả lời cần xem lại', errors: [] })
    groups.get(key).errors.push(error)
  })
  return [...groups.values()]
}

function QuestionGroup({ group }) {
  const answers = group.errors.map(error => error.correctAnswers?.length ? error.correctAnswers.join(' · ') : null)
  const commonAnswer = answers[0] && answers.every(answer => answer === answers[0]) ? answers[0] : null
  return <details className="mastery-question-group">
    <summary><span>{group.title}</span><small>{group.errors.length} lượt</small></summary>
    <div className="mastery-question-body">
      {commonAnswer && <p className="mastery-correct-answer">Đáp án đúng <strong>{commonAnswer}</strong></p>}
      <ul className="mastery-answer-list">{group.errors.map((error, index) => {
        const date = error.submittedAt || error.createdAt
        return <li key={error.id}>
          <div className="mastery-answer-line">
            {date && <time dateTime={date}>{new Date(date).toLocaleDateString('vi-VN')}</time>}
            <span>Trả lời <strong>{error.studentAnswers?.length ? error.studentAnswers.join(' · ') : 'Chưa trả lời'}</strong></span>
            <small>{error.awardedScore ?? 0}/{error.score ?? 0} điểm</small>
          </div>
          {!commonAnswer && <p className="mastery-detail-note">Đáp án đúng · {answers[index] || 'Chưa hiển thị'}</p>}
          <details className="mastery-answer-more">
            <summary>Chi tiết lượt</summary>
            {error.assessmentTitle && <p>{error.assessmentTitle}</p>}
            {error.explanation && <p>{error.explanation}</p>}
            {error.description && <p>{error.description}</p>}
          </details>
        </li>
      })}</ul>
    </div>
  </details>
}

function QuestionReview({ groups }) {
  const [showAll, setShowAll] = useState(false)
  return <>
    {groups.length ? <div className="mastery-question-groups">
      {(showAll ? groups : groups.slice(0, 3)).map(group => <QuestionGroup key={group.key} group={group} />)}
    </div> : <p className="mastery-detail-note">Chưa ghi nhận câu trả lời sai.</p>}
    {groups.length > 3 && <button className="mastery-text-button" type="button" onClick={() => setShowAll(!showAll)}>
      {showAll ? 'Thu gọn' : 'Xem tất cả ' + groups.length + ' câu'}
    </button>}
  </>
}

function LessonDetails({ row }) {
  const { mastery, gaps, errors } = row
  const [tab, setTab] = useState('review')
  const groups = groupQuestionErrors(errors)
  const prefix = 'mastery-review-' + row.key
  const tabs = [{ id: 'review', label: 'Câu cần xem (' + groups.length + ')' }, { id: 'history', label: 'Lịch sử điểm' }]
  return <div className="mastery-lesson-details">
    {mastery?.score != null && <div className="mastery-lesson-meta">
      <span>Mức {masteryLevelLabel(mastery.level, true).toLocaleLowerCase('vi')}</span>
      <details className="mastery-evidence">
        <summary>{mastery.evidenceCount ?? 0} lượt · {mastery.distinctQuestionCount ?? 0} câu</summary>
        <p>{mastery.sufficientEvidence ? 'Đã đủ minh chứng.' : 'Cần ít nhất ' + masteryDefaults.minValidAttempts + ' lượt và ' + masteryDefaults.minDistinctQuestions + ' câu khác nhau để xác nhận điểm.'}</p>
      </details>
    </div>}
    <Tabs className="mastery-review-tabs" label={'Chi tiết ' + row.name} idPrefix={prefix}
      items={tabs} value={tab} onChange={setTab} />
    <div className="mastery-review-panel" id={prefix + '-panel-review'} role="tabpanel"
      aria-labelledby={prefix + '-tab-review'} hidden={tab !== 'review'}>
      {tab === 'review' && <>
        <QuestionReview groups={groups} />
        {gaps.length > 0 && <details className="mastery-gap-info">
          <summary>Thông tin ôn tập</summary>
          <ul>{gaps.map(gap => <li key={gap.id}>
            <strong>{gapStatusLabel(gap.status)}</strong> · Ưu tiên {gapPriorityLabel(gap.priority).toLowerCase()}
            {gap.rootCause && <p>{gap.rootCause}</p>}
          </li>)}</ul>
        </details>}
      </>}
    </div>
    <div className="mastery-review-panel" id={prefix + '-panel-history'} role="tabpanel"
      aria-labelledby={prefix + '-tab-history'} hidden={tab !== 'history'}>
      {tab === 'history' && (mastery?.score != null
        ? <MasteryHistory mastery={mastery} /> : <p className="mastery-detail-note">Chưa có lịch sử điểm.</p>)}
    </div>
  </div>
}

export default function StudentMasteryDetail({ student, classroomId, canOpenLearningPath }) {
  const [result, setResult] = useState({ state: 'loading', profile: [], gaps: [], errors: [], message: '' })
  const [revision, setRevision] = useState(0)
  const [openLesson, setOpenLesson] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([
      getMasteryProfile(student.id, classroomId),
      getKnowledgeGaps(student.id, classroomId),
      getStudentErrors(student.id, classroomId),
    ]).then(([profile, gaps, errors]) => {
      if (active) setResult({ state: 'ready', profile, gaps, errors, message: '' })
    }).catch(error => {
      if (active) setResult({ state: 'error', profile: [], gaps: [], errors: [], message: error.message })
    })
    return () => { active = false }
  }, [student.id, classroomId, revision])

  const { state, profile, gaps, errors, message } = result
  const scored = profile.filter(item => item.score != null && item.level !== 'NOT_STARTED')
  const average = scored.length ? scored.reduce((sum, item) => sum + Number(item.score), 0) / scored.length : null
  const provisional = scored.some(item => item.sufficientEvidence !== true)
  const lessons = buildLessonRows(profile, gaps, errors)

  function retry() {
    setResult({ state: 'loading', profile: [], gaps: [], errors: [], message: '' })
    setRevision(value => value + 1)
  }

  return <section className="mastery-student-detail" aria-labelledby="mastery-student-title">
    <div className="mastery-section-heading">
      <div><h4 id="mastery-student-title">{student.fullName}</h4><p>Tiến độ và những bài học cần xem lại.</p></div>
      {canOpenLearningPath && <Link className="ui-button" to={'/learning-paths?classroomId=' + classroomId + '&studentId=' + student.id}>
        Mở lộ trình ôn tập
      </Link>}
    </div>
    {state === 'loading' && <p className="mastery-empty" role="status">Đang tải tiến độ của {student.fullName}…</p>}
    {state === 'error' && <div className="mastery-empty"><p className="mastery-error" role="alert">{message}</p>
      <button className="ui-button" type="button" onClick={retry}>Thử tải lại hồ sơ</button></div>}
    {state === 'ready' && <>
      <div className="mastery-summary">
        <div><strong>{average == null ? 'Chưa có' : <>{formatMasteryScore(average)}<small>/100</small></>}</strong>
          <span>{provisional ? 'Điểm trung bình tạm tính' : 'Điểm trung bình'}</span></div>
        <div><strong>{scored.length}</strong><span>Bài đã có kết quả</span></div>
        <div><strong>{openGapCount(gaps)}</strong><span>Bài đang cần ôn</span></div>
      </div>
      <section className="mastery-lessons">
        <h5>Tiến độ theo bài học</h5>
        {lessons.length ? <div className="mastery-lesson-table-wrap">
          <table className="mastery-lesson-table">
            <thead><tr><th scope="col">Bài học</th><th scope="col">Điểm</th><th scope="col">Trạng thái</th><th scope="col">Chi tiết</th></tr></thead>
            {lessons.map(row => {
              const status = lessonStatus(row)
              const isOpen = openLesson === row.key
              const detailId = 'mastery-lesson-detail-' + row.key
              const score = row.mastery?.score
              return <tbody key={row.key}>
                <tr className="mastery-lesson-table-row">
                  <th scope="row">{row.name}</th>
                  <td><span className="mastery-score-value">{score == null ? '—' : <>{formatMasteryScore(score)}<small>/100</small></>}</span>
                    {score != null && !row.mastery.sufficientEvidence && <small className="mastery-score-note">Tạm tính</small>}</td>
                  <td><span className={'mastery-lesson-badge is-' + status.tone}>{status.label}</span></td>
                  <td><button type="button" className="mastery-lesson-toggle" aria-expanded={isOpen} aria-controls={detailId}
                    aria-label={(isOpen ? 'Thu gọn' : 'Xem') + ' chi tiết ' + row.name}
                    onClick={() => setOpenLesson(isOpen ? null : row.key)}>{isOpen ? 'Thu gọn' : 'Xem'} <span aria-hidden="true">{isOpen ? '▴' : '▾'}</span></button></td>
                </tr>
                <tr id={detailId} className="mastery-lesson-expanded" hidden={!isOpen}><td colSpan={4}>
                  {isOpen && <LessonDetails row={row} />}
                </td></tr>
              </tbody>
            })}
          </table>
        </div> : <p className="mastery-empty">Chưa có kết quả bài làm được phân tích.</p>}
      </section>
    </>}
  </section>
}
