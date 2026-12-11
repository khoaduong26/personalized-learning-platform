import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createAssessmentCopies, deleteAssessmentFromBank, getAssessment, getAssessmentClassrooms, getAssessments, getAssessmentSession, publishAssessment } from '../services/assessmentApi'
import '../styles/assessments.css'

const types = { DIAGNOSTIC: 'Khảo sát đầu vào', PERIODIC: 'Định kỳ', PRACTICE: 'Luyện tập' }
const kinds = { MULTIPLE_CHOICE: 'Trắc nghiệm', FILL_BLANK: 'Điền khuyết', SHORT_ANSWER: 'Trả lời ngắn' }

export default function AssessmentDetailPage({ WorkspacePage, SystemPage }) {
  const { assessmentId } = useParams()
  return <AssessmentDetail key={assessmentId} assessmentId={assessmentId} WorkspacePage={WorkspacePage} SystemPage={SystemPage} />
}

function AssessmentDetail({ assessmentId, WorkspacePage, SystemPage }) {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [assessment, setAssessment] = useState(null)
  const [classrooms, setClassrooms] = useState([])
  const [copies, setCopies] = useState([])
  const [selectedClassroomIds, setSelectedClassroomIds] = useState([])
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState('loading')

  useEffect(() => {
    let active = true
    getAssessmentSession().then(async session => {
      if (!active) return
      if (session?.role !== 'TEACHER') { setUser(session); setState('forbidden'); return }
      setUser(session)
      try {
        const [result, classItems, testItems] = await Promise.all([
          getAssessment(assessmentId), getAssessmentClassrooms(), getAssessments(),
        ])
        if (active) {
          setAssessment(result)
          setClassrooms(classItems)
          setCopies(testItems.filter(item => item.sourceAssessmentId === result.id))
          setState('ready')
        }
      } catch (error) {
        if (active) setState(error.status === 404 ? 'not-found' : error.status === 403 ? 'forbidden' : error.status === 401 ? 'signed-out' : 'error')
      }
    }).catch(error => {
      if (active) setState(error.status === 401 ? 'signed-out' : 'error')
    })
    return () => { active = false }
  }, [assessmentId])

  const createCopies = async () => {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      const created = await createAssessmentCopies(assessment.id, selectedClassroomIds)
      setCopies(current => [...created, ...current])
      setSelectedClassroomIds([])
      setNotice(`Đã tạo ${created.length} bản nháp riêng cho lớp. Mở từng bản để xem hoặc công bố.`)
    } catch (error) { setActionError(error.message) }
    finally { setBusy(false) }
  }

  const publish = async () => {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      setAssessment(await publishAssessment(assessment.id))
      setNotice('Đã công bố bài kiểm tra cho lớp.')
    } catch (error) { setActionError(error.message) }
    finally { setBusy(false) }
  }

  const deleteBankMaster = async () => {
    if (!window.confirm(`Xóa đề gốc “${assessment.title}” khỏi kho? Các bản đã giao cho lớp sẽ được giữ lại độc lập.`)) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await deleteAssessmentFromBank(assessment.id)
      navigate('/assessments', { replace: true })
    } catch (error) { setActionError(error.message) }
    finally { setBusy(false) }
  }

  if (state === 'loading') return <SystemPage variant="loading" title="Đang tải bài kiểm tra…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để xem bài kiểm tra" description="Dùng tài khoản giáo viên để mở nội dung đề." returnTo="/assessments" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Bạn không có quyền xem đề này" description="Chỉ giáo viên có quyền với đề mới mở được trang chi tiết." backTo="/assessments" backLabel="Về trang Kiểm tra" />
  if (state === 'not-found') return <SystemPage variant="not-found" title="Không tìm thấy bài kiểm tra" description="Đề có thể đã được xóa. Bạn có thể mở kho để chọn đề khác." backTo="/assessments" backLabel="Về kho bài kiểm tra" />
  if (state === 'error') return <SystemPage variant="error" title="Chưa tải được bài kiểm tra" description="Hãy thử tải lại để mở đề." retry={() => window.location.reload()} backTo="/assessments" backLabel="Về kho bài kiểm tra" />

  return <WorkspacePage className="assessment-shell assessment-detail-shell" user={user} onLogout={() => setUser(null)}
    backTo="/assessments" backLabel="Về kho bài kiểm tra">
    <header className="assessment-detail-heading">
      <h1>{assessment.title}</h1>
      <p>{types[assessment.type] || assessment.type} · {assessment.questions.length} câu{assessment.durationMinutes ? ` · ${assessment.durationMinutes} phút` : ''}{assessment.maxAttempts ? ` · Tối đa ${assessment.maxAttempts} lượt` : ''}</p>
      <div className="assessment-detail-meta">
        <span>{assessment.sourceAssessmentId || assessment.classroomIds.length ? 'Bản giao cho lớp' : 'Đề gốc trong kho'}</span>
        <span className={assessment.published ? 'is-published' : undefined}>{assessment.published ? 'Đã công bố' : 'Bản nháp'}</span>
        {assessment.classroomNames.map((name, index) => <span key={`${assessment.classroomIds[index]}-${name}`}>{name}</span>)}
      </div>
      {(assessment.sourceAssessmentId || assessment.classroomIds.length > 0) && !assessment.published && <button type="button"
        className="assessment-primary" disabled={busy} onClick={publish}>{busy ? 'Đang công bố…' : 'Công bố cho lớp'}</button>}
      {assessment.sourceAssessmentId && <Link className="assessment-detail-bank-link" to={`/assessments/${assessment.sourceAssessmentId}`}>Xem đề gốc</Link>}
    </header>
    {notice && <p className="assessment-notice" role="status">{notice}</p>}
    {actionError && <p className="assessment-notice is-error" role="alert">{actionError}</p>}
    {!assessment.sourceAssessmentId && <section className="assessment-panel assessment-copy-panel">
      <header className="assessment-panel-title"><div><h2>Tạo bản giao cho lớp</h2><p>Đề gốc được giữ trong kho. Mỗi lớp sẽ nhận một bản riêng có thể công bố độc lập.</p></div></header>
      {classrooms.length ? <div className="assessment-class-list">{classrooms.map(classroom => {
        const alreadyHasCopy = copies.some(copy => copy.classroomIds.includes(classroom.id))
          || assessment.classroomIds.includes(classroom.id)
        return <label className="assessment-check" key={classroom.id}>
          <input type="checkbox" disabled={alreadyHasCopy || busy} checked={selectedClassroomIds.includes(classroom.id)}
            onChange={() => setSelectedClassroomIds(current => current.includes(classroom.id)
              ? current.filter(id => id !== classroom.id) : [...current, classroom.id])} />
          {classroom.name} · {classroom.schoolYear}{alreadyHasCopy ? ' · Đã có bản giao' : ''}
        </label>
      })}</div> : <p className="assessment-empty">Bạn chưa có lớp để giao đề này.</p>}
      <button type="button" className="assessment-primary" disabled={busy || !selectedClassroomIds.length} onClick={createCopies}>
        {busy ? 'Đang tạo bản giao…' : `Tạo bản giao (${selectedClassroomIds.length} lớp)`}
      </button>
      {copies.length > 0 && <div className="assessment-copy-list"><strong>Các bản đã tạo</strong>{copies.map(copy => <article key={copy.id}>
        <span>{copy.classroomNames.join(', ') || 'Chưa gắn lớp'} · {copy.published ? 'Đã giao' : 'Bản nháp'}</span>
        <Link className="assessment-detail-link" to={`/assessments/${copy.id}`}>Xem bản giao</Link>
      </article>)}</div>}
    </section>}
    {!assessment.sourceAssessmentId && !assessment.classroomIds.length && <button type="button" className="assessment-bank-delete assessment-detail-delete" disabled={busy} onClick={deleteBankMaster}>Xóa đề gốc khỏi kho</button>}
    <section className="assessment-panel assessment-detail-questions">
      <header className="assessment-panel-title"><div><h2>Nội dung đề</h2><p>Các câu hỏi trong bản kiểm tra này.</p></div></header>
      {assessment.questions.map((question, index) => <article className="assessment-detail-question" key={question.id}>
        <div className="assessment-detail-question-heading"><span>{index + 1}</span><div><strong>{question.content}</strong><small>{kinds[question.kind] || question.kind} · {question.difficulty === 'EASY' ? 'Dễ' : question.difficulty === 'MEDIUM' ? 'Vừa' : 'Khó'} · {question.score} điểm</small></div></div>
        {question.kind === 'MULTIPLE_CHOICE' && <ol>{question.options.map(option => <li key={option.id}>{option.name}</li>)}</ol>}
        {question.kind === 'FILL_BLANK' && <p className="assessment-detail-question-note">Số ô trả lời: {question.blankCount}</p>}
        {question.kind === 'SHORT_ANSWER' && <p className="assessment-detail-question-note">Câu trả lời ngắn</p>}
      </article>)}
      {!assessment.questions.length && <p className="assessment-muted">Đề này chưa có câu hỏi.</p>}
    </section>
  </WorkspacePage>
}
