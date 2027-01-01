import { Link } from 'react-router-dom'
import { scoreOnTen } from '../../../shared/utils/assessmentScore'
import Icon from '../../../shared/components/ui/Icon'
import SystemState from '../../../shared/components/ui/SystemState'
import '../styles/student-assessment-overview.css'

export default function StudentAssessmentOverview({
  assessments, history, assessmentsError, historyError, retryAssessments, retryHistory, busy, onOpenAttempt, onOpenResult,
}) {
  const attemptsByAssessment = new Map()
  for (const attempt of history || []) {
    if (attempt.assessmentId == null) continue
    const attempts = attemptsByAssessment.get(attempt.assessmentId) || []
    attempts.push(attempt)
    attemptsByAssessment.set(attempt.assessmentId, attempts)
  }

  return (
    <div className="student-assessment-layout">
      <section className="ui-card student-assessment-panel" aria-labelledby="assigned-assessments">
        <PanelHeading id="assigned-assessments" icon="clipboard" title="Bài thầy cô giao" count={assessments?.length} />
        <AssessmentSection items={assessments} failed={assessmentsError} retry={retryAssessments}
          loadingTitle="Đang tải bài được giao…" errorTitle="Chưa tải được bài được giao"
          emptyTitle="Em chưa có bài kiểm tra" emptyDescription="Bài mới sẽ hiện ở đây khi thầy cô giao.">
          {test => {
            const attempts = attemptsByAssessment.get(test.id) || []
            const draft = attempts.find(attempt => attempt.status === 'IN_PROGRESS')
            const submitted = attempts.find(attempt => attempt.status === 'SUBMITTED')
            const exhausted = history != null && test.maxAttempts != null && attempts.length >= test.maxAttempts
            return (
              <li key={test.id} className="student-assessment-row">
                <div className="student-assessment-row-copy">
                  <h3>{test.title}</h3>
                  <p>{test.questions.length} câu · {test.durationMinutes ? `${test.durationMinutes} phút` : 'Không giới hạn thời gian'}</p>
                  <p>{test.maxAttempts == null
                    ? 'Không giới hạn lượt làm'
                    : history == null ? `Tối đa ${test.maxAttempts} lượt` : `Đã dùng ${attempts.length}/${test.maxAttempts} lượt làm`}</p>
                  {draft && <span className="ui-badge" data-tone="warning">Đang làm</span>}
                  {!draft && exhausted && <span className="ui-badge">Đã hết lượt làm</span>}
                </div>
                {draft
                  ? <Action busy={busy} primary onClick={() => onOpenAttempt(draft)}>Làm tiếp</Action>
                  : exhausted
                    ? submitted && <Action busy={busy} onClick={() => onOpenResult(submitted.id)}>Xem kết quả</Action>
                    : <Action busy={busy} primary onClick={() => onOpenAttempt(test)}>
                        {history == null ? 'Mở bài' : submitted ? 'Làm lượt mới' : 'Bắt đầu làm bài'}
                      </Action>}
              </li>
            )
          }}
        </AssessmentSection>
      </section>

      <section className="ui-card student-assessment-panel" aria-labelledby="assessment-history">
        <PanelHeading id="assessment-history" icon="checklist" title="Các lượt làm của em" count={history?.length} />
        <AssessmentSection items={history} failed={historyError} retry={retryHistory}
          loadingTitle="Đang tải các lượt làm…" errorTitle="Chưa tải được các lượt làm"
          emptyTitle="Em chưa có lượt làm nào" emptyDescription="Khi em bắt đầu hoặc nộp bài, lượt làm sẽ hiện ở đây.">
          {attempt => {
            const submitted = attempt.status === 'SUBMITTED'
            return (
              <li key={attempt.id} className="student-assessment-row">
                <div className="student-assessment-row-copy">
                  <h3>{attempt.assessmentTitle || 'Bài luyện tập theo lộ trình'}</h3>
                  <p>{new Date(attempt.submittedAt || attempt.startedAt).toLocaleDateString('vi-VN')}</p>
                  <span className="ui-badge" data-tone={submitted ? 'success' : 'warning'}>
                    {submitted ? `Đã nộp · ${scoreOnTen(attempt.totalScore, attempt.maxScore)}/10 điểm` : 'Đang làm'}
                  </span>
                </div>
                {submitted
                  ? <Action busy={busy} onClick={() => onOpenResult(attempt.id)}>Xem kết quả</Action>
                  : attempt.assessmentId != null
                    ? <Action busy={busy} onClick={() => onOpenAttempt(attempt)}>Làm tiếp</Action>
                    : attempt.learningStepId != null && <Link className="ui-button" to={`/exercises/steps/${attempt.learningStepId}`}>Mở bài luyện tập</Link>}
              </li>
            )
          }}
        </AssessmentSection>
      </section>
    </div>
  )
}

function PanelHeading({ id, icon, title, count }) {
  return (
    <header className="student-assessment-panel-heading">
      <span className="student-assessment-icon"><Icon name={icon} /></span>
      <h2 id={id}>{title}</h2>
      {count != null && <span className="student-assessment-count">{count}</span>}
    </header>
  )
}

function AssessmentSection({ items, failed, retry, loadingTitle, errorTitle, emptyTitle, emptyDescription, children }) {
  if (failed) return <SystemState variant="error" title={errorTitle} description="Em có thể thử tải lại mục này."
    actions={<Action onClick={retry}>Thử tải lại</Action>} />
  if (items == null) return <SystemState variant="loading" title={loadingTitle} />
  if (!items.length) return <SystemState variant="empty" title={emptyTitle} description={emptyDescription} />
  return <ul className="student-assessment-items">{items.map(children)}</ul>
}

function Action({ busy, primary, onClick, children }) {
  return <button type="button" className={`ui-button${primary ? ' ui-button--primary' : ''}`} disabled={busy} onClick={onClick}>{children}</button>
}
