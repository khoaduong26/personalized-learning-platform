import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getLessons, getSubjects, getTopics } from '../../academic/services/academicApi'
import { createAssessmentInBank, createQuestion, getAssessmentClassrooms, getAssessmentSession, updateQuestion } from '../services/assessmentApi'
import BuilderQuestionBank from '../components/BuilderQuestionBank'
import '../styles/assessment-builder.css'

const kinds = [['MULTIPLE_CHOICE', 'Chọn đáp án'], ['FILL_BLANK', 'Điền khuyết'], ['SHORT_ANSWER', 'Trả lời ngắn']]
const types = [['DIAGNOSTIC', 'Khảo sát đầu vào'], ['PERIODIC', 'Định kỳ'], ['PRACTICE', 'Luyện tập']]
const newQuestion = lessonId => ({
  lessonId, mode: 'new', bankId: '', savedId: null, dirty: true, content: '', kind: 'MULTIPLE_CHOICE',
  difficulty: 'EASY', score: '1', allowMultiple: false, caseSensitive: false, correctAnswer: '',
  options: [{ name: '', correct: true }, { name: '', correct: false }],
  blanks: [{ correctAnswer: '' }], explanation: '',
})

function questionPayload(q) {
  return {
    content: q.content.trim(), lessonId: Number(q.lessonId), kind: q.kind, difficulty: q.difficulty,
    score: Number(q.score), allowMultiple: q.kind === 'MULTIPLE_CHOICE' && q.allowMultiple,
    caseSensitive: q.caseSensitive, correctAnswer: q.kind === 'SHORT_ANSWER' ? q.correctAnswer.trim() : null,
    options: q.kind === 'MULTIPLE_CHOICE' ? q.options.map((o, displayOrder) => ({ ...o, displayOrder })) : [],
    blanks: q.kind === 'FILL_BLANK' ? q.blanks.map((b, position) => ({ ...b, position })) : [],
    explanation: q.explanation,
  }
}

function questionError(q) {
  if (!q.lessonId) return 'Hãy chọn bài học cho câu hỏi.'
  if (q.mode === 'bank') return q.bankId ? '' : 'Hãy chọn một câu hỏi trong ngân hàng.'
  if (!q.content.trim()) return 'Hãy nhập nội dung câu hỏi.'
  if (!Number.isFinite(Number(q.score)) || Number(q.score) < 0.1 || Number(q.score) > 100) return 'Điểm phải từ 0,1 đến 100.'
  if (q.kind === 'MULTIPLE_CHOICE' && (q.options.some(o => !o.name.trim())
    || !q.options.some(o => o.correct) || (!q.allowMultiple && q.options.filter(o => o.correct).length !== 1))) {
    return 'Nhập đủ lựa chọn và đánh dấu đáp án đúng.'
  }
  if (q.kind === 'FILL_BLANK' && q.blanks.some(b => !b.correctAnswer.trim())) return 'Hãy nhập đáp án cho từng ô trống.'
  if (q.kind === 'SHORT_ANSWER' && !q.correctAnswer.trim()) return 'Hãy nhập đáp án chuẩn.'
  return ''
}

export default function AssessmentBuilderPage({ WorkspacePage, SystemPage }) {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [state, setState] = useState('loading')
  const [lessons, setLessons] = useState([])
  const [classrooms, setClassrooms] = useState([])
  const [questions, setQuestions] = useState([])
  const [index, setIndex] = useState(0)
  const [stage, setStage] = useState('questions')
  const [settings, setSettings] = useState({ title: '', type: 'DIAGNOSTIC', durationMinutes: '30', maxAttempts: '1' })
  const [classIds, setClassIds] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    document.title = 'Tạo bài kiểm tra · EduLearn'
    getAssessmentSession().then(async session => {
      if (!active) return
      if (session.role !== 'TEACHER') { setState('forbidden'); return }
      setUser(session)
      const [subjects, classes] = await Promise.all([getSubjects(), getAssessmentClassrooms()])
      const groups = await Promise.all(subjects.filter(s => !s.shared).map(async subject => {
        const topics = await getTopics(subject.id)
        const rows = await Promise.all(topics.map(async topic => (await getLessons(topic.id)).map(lesson => ({
          id: String(lesson.id), name: `${subject.name} / ${topic.name} / ${lesson.name}`,
          subjectId: String(subject.id), subjectName: subject.name, topicId: String(topic.id), topicName: topic.name,
        }))))
        return rows.flat()
      }))
      if (!active) return
      const items = groups.flat()
      setLessons(items); setClassrooms(classes)
      setQuestions([newQuestion(items[0]?.id || '')]); setState('ready')
    }).catch(e => { if (active) setState(e.status === 401 ? 'signed-out' : e.status === 403 ? 'forbidden' : 'error') })
    return () => { active = false }
  }, [])

  const current = questions[index]
  function update(patch) {
    setQuestions(items => items.map((q, i) => i === index ? { ...q, ...patch, dirty: true } : q))
    setError('')
  }
  function go(next) {
    if (stage === 'questions') {
      const message = questionError(current)
      if (message) { setError(message); return }
    }
    setError(''); setIndex(next); setStage('questions')
  }
  function add() {
    const message = questionError(current)
    if (message) { setError(message); return }
    setQuestions(items => [...items, newQuestion(current.lessonId)])
    setIndex(questions.length); setStage('questions'); setError('')
  }
  function remove() {
    if (questions.length === 1) return
    setQuestions(items => items.filter((_, i) => i !== index))
    setIndex(Math.max(0, index - 1)); setError('')
  }
  function addFromBank(item) {
    if (questions.some(q => q.mode === 'bank' && q.bankId === String(item.id) || q.savedId === item.id)) {
      setError('Câu hỏi này đã có trong đề.')
      return
    }
    const selected = { ...newQuestion(item.lessonId), mode: 'bank', bankId: String(item.id), bankLabel: item.content }
    const emptyCurrent = current?.mode === 'new' && !current.content.trim() && !current.savedId
    if (emptyCurrent) {
      setQuestions(items => items.map((q, i) => i === index ? selected : q))
    } else {
      setQuestions(items => [...items, selected])
      setIndex(questions.length)
    }
    setStage('questions'); setError('')
  }
  function review() {
    const invalid = questions.findIndex(q => questionError(q))
    if (invalid !== -1) { setIndex(invalid); setStage('questions'); setError(questionError(questions[invalid])); return }
    setStage('review'); setError('')
  }
  async function save(event) {
    event.preventDefault()
    if (busy) return
    const invalid = questions.findIndex(q => questionError(q))
    if (invalid !== -1) { setIndex(invalid); setStage('questions'); setError(questionError(questions[invalid])); return }
    setBusy(true); setError('')
    try {
      const ids = []
      const saved = [...questions]
      for (let i = 0; i < saved.length; i++) {
        const q = saved[i]
        if (q.mode === 'bank') { ids.push(Number(q.bankId)); continue }
        if (!q.savedId || q.dirty) {
          const result = q.savedId ? await updateQuestion(q.savedId, questionPayload(q)) : await createQuestion(questionPayload(q))
          saved[i] = { ...q, savedId: result.id, dirty: false }
          setQuestions([...saved])
        }
        ids.push(saved[i].savedId)
      }
      if (new Set(ids).size !== ids.length) { setError('Mỗi câu hỏi trong đề cần khác nhau.'); return }
      const created = await createAssessmentInBank({
        ...settings, title: settings.title.trim(), durationMinutes: Number(settings.durationMinutes),
        maxAttempts: settings.maxAttempts === '' ? null : Number(settings.maxAttempts), questionIds: ids, classroomIds: classIds,
      })
      navigate(`/assessments/${created.master.id}`, { replace: true })
    } catch (e) { setError(e.message || 'Chưa lưu được đề. Bạn có thể thử lại.') }
    finally { setBusy(false) }
  }

  if (state === 'loading') return <SystemPage variant="loading" title="Đang mở trình tạo đề…" />
  if (state === 'signed-out') return <SystemPage variant="signed-out" title="Đăng nhập để tạo đề" returnTo="/assessments/new" />
  if (state === 'forbidden') return <SystemPage variant="forbidden" title="Trang dành cho giáo viên" backTo="/assessments" />
  if (state === 'error') return <SystemPage variant="error" title="Chưa tải được trình tạo đề" retry={() => window.location.reload()} backTo="/assessments" />

  return <WorkspacePage className="assessment-builder-shell" user={user} onLogout={() => setUser(null)} backTo="/assessments" backLabel="Về danh sách bài kiểm tra">
    <header className="assessment-builder-heading"><h1>Tạo bài kiểm tra</h1><p>Soạn từng câu hỏi, sau đó kiểm tra và lưu đề.</p></header>
    {!lessons.length && <p className="assessment-builder-alert">Bạn cần có bài học trong chương trình riêng để tạo câu hỏi. <Link to="/academic">Mở Chương trình học →</Link></p>}
    <label className="assessment-builder-title">Tên bài kiểm tra
      <input maxLength={180} value={settings.title} onChange={e => setSettings({ ...settings, title: e.target.value })} placeholder="Ví dụ: Ôn tập phép cộng trong phạm vi 20" />
    </label>
    <div className="assessment-builder-layout">
      <aside className="assessment-builder-steps" aria-label="Các câu hỏi">
        <h2>Câu hỏi</h2>
        <div className="assessment-builder-numbers">{questions.map((q, i) => <button type="button" key={i}
          className={stage === 'questions' && i === index ? 'is-current' : ''} onClick={() => go(i)} disabled={busy}
          aria-label={`Câu ${i + 1}`}>{i + 1}</button>)}</div>
        <button type="button" onClick={add} disabled={busy || !lessons.length}>+ Thêm câu</button>
        <button type="button" onClick={review} disabled={busy}>Xem lại đề</button>
      </aside>
        <section className="assessment-builder-card" aria-label="Soạn bài kiểm tra">
        {stage === 'questions' && current && <>
          <header><span>Câu {index + 1} / {questions.length}</span><h2>Soạn câu hỏi</h2></header>
            <QuestionEditor key={index} question={current} lessons={lessons} onChange={update}
              onNew={() => { setQuestions(items => items.map((q, i) => i === index ? newQuestion(q.lessonId) : q)); setError('') }} />
          <div className="assessment-builder-actions">
            <button type="button" disabled={index === 0 || busy} onClick={() => { setIndex(index - 1); setError('') }}>← Câu trước</button>
            <button type="button" disabled={questions.length === 1 || busy} onClick={remove}>Xóa câu</button>
            {index < questions.length - 1 ? <button type="button" onClick={() => go(index + 1)}>Câu tiếp →</button>
              : <button type="button" onClick={add} disabled={!lessons.length}>+ Câu tiếp</button>}
            <button type="button" className="is-primary" onClick={review}>Xem lại đề</button>
          </div>
        </>}
        {stage === 'review' && <form onSubmit={save}>
          <header><span>Bước cuối</span><h2>Kiểm tra và lưu đề</h2></header>
          <div className="assessment-builder-review">{questions.map((q, i) => <button type="button" key={i} onClick={() => go(i)}>
            <strong>Câu {i + 1}</strong> {q.mode === 'bank' ? q.bankLabel : q.content}
          </button>)}</div>
          <div className="assessment-builder-fields">
            <label>Loại bài<select value={settings.type} onChange={e => setSettings({ ...settings, type: e.target.value })}>
              {types.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <label>Thời gian (phút)<input required type="number" min="1" max="240" value={settings.durationMinutes}
              onChange={e => setSettings({ ...settings, durationMinutes: e.target.value })} /></label>
            <label>Số lượt tối đa<input type="number" min="1" value={settings.maxAttempts}
              onChange={e => setSettings({ ...settings, maxAttempts: e.target.value })} placeholder="Không giới hạn" /></label>
          </div>
          <h3>Chọn lớp nhận bản nháp</h3>
          {classrooms.length ? classrooms.map(c => <label className="assessment-builder-check" key={c.id}>
            <input type="checkbox" checked={classIds.includes(c.id)} onChange={() => setClassIds(ids => ids.includes(c.id)
              ? ids.filter(id => id !== c.id) : [...ids, c.id])} /> {c.name} · {c.schoolYear}
          </label>) : <p>Bạn có thể lưu đề vào kho khi chưa có lớp.</p>}
          <div className="assessment-builder-actions">
            <button type="button" onClick={() => go(index)}>Về câu hỏi</button>
            <button className="is-primary" type="submit" disabled={busy || !settings.title.trim()}>{busy ? 'Đang lưu…' : 'Lưu bài kiểm tra'}</button>
          </div>
        </form>}
        {error && <p className="assessment-builder-alert" role="alert">{error}</p>}
        </section>
      <BuilderQuestionBank lessons={lessons} disabled={busy || stage === 'review'}
        selectedIds={questions.filter(q => q.mode === 'bank' || q.savedId).map(q => q.mode === 'bank' ? Number(q.bankId) : q.savedId)}
        onAdd={addFromBank} />
    </div>
  </WorkspacePage>
}

function QuestionEditor({ question: q, lessons, onChange, onNew }) {
  function changeKind(kind) {
    onChange({ kind, options: [{ name: '', correct: true }, { name: '', correct: false }],
      blanks: [{ correctAnswer: '' }], correctAnswer: '', allowMultiple: false })
  }
  function mark(index, checked) {
    onChange({ options: q.options.map((o, i) => ({ ...o, correct: q.allowMultiple ? (i === index ? checked : o.correct) : i === index })) })
  }
  return <div className="assessment-builder-fields">
    {q.mode === 'new' && <label>Bài học / kiến thức<select value={q.lessonId} onChange={e => onChange({
      lessonId: e.target.value, bankId: '', bankLabel: '', savedId: null,
    })}>
      <option value="">Chọn bài học</option>{lessons.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
    </select></label>}
    {q.mode === 'bank' ? <>
      <p><strong>Câu từ ngân hàng</strong></p><p>{q.bankLabel}</p>
      <button type="button" onClick={onNew}>Thay bằng câu mới</button>
    </> : <>
      <label>Dạng câu hỏi<select value={q.kind} onChange={e => changeKind(e.target.value)}>
        {kinds.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
      </select></label>
      <label>Nội dung câu hỏi<textarea maxLength={4000} rows="3" value={q.content}
        onChange={e => onChange({ content: e.target.value })} placeholder="Nhập câu hỏi…" /></label>
      {q.kind === 'MULTIPLE_CHOICE' && <div className="assessment-builder-options">
        <label className="assessment-builder-check"><input type="checkbox" checked={q.allowMultiple} onChange={e => onChange({
          allowMultiple: e.target.checked, options: q.options.map((o, i) => ({ ...o, correct: e.target.checked ? o.correct : i === 0 })),
        })} /> Chọn nhiều đáp án đúng</label>
        {q.options.map((option, i) => <div className="assessment-builder-option" key={i}>
          <label className="assessment-builder-check"><input type={q.allowMultiple ? 'checkbox' : 'radio'}
            name="builder-correct" checked={option.correct} onChange={e => mark(i, e.target.checked)} /> Đúng</label>
          <input aria-label={`Lựa chọn ${i + 1}`} maxLength={1000} value={option.name} placeholder={`Lựa chọn ${i + 1}`}
            onChange={e => onChange({ options: q.options.map((o, j) => j === i ? { ...o, name: e.target.value } : o) })} />
          {q.options.length > 2 && <button type="button" onClick={() => onChange({ options: q.options.filter((_, j) => j !== i) })}>Xóa</button>}
        </div>)}
        <button type="button" onClick={() => onChange({ options: [...q.options, { name: '', correct: false }] })}>+ Thêm lựa chọn</button>
      </div>}
      {q.kind === 'FILL_BLANK' && <div className="assessment-builder-options">
        {q.blanks.map((blank, i) => <div className="assessment-builder-option" key={i}>
          <label>Đáp án ô {i + 1}<input maxLength={500} value={blank.correctAnswer}
            onChange={e => onChange({ blanks: q.blanks.map((b, j) => j === i ? { correctAnswer: e.target.value } : b) })} /></label>
          {q.blanks.length > 1 && <button type="button" onClick={() => onChange({ blanks: q.blanks.filter((_, j) => i !== j) })}>Xóa</button>}
        </div>)}
        <button type="button" onClick={() => onChange({ blanks: [...q.blanks, { correctAnswer: '' }] })}>+ Thêm ô trống</button>
      </div>}
      {q.kind === 'SHORT_ANSWER' && <label>Đáp án chuẩn<input value={q.correctAnswer} maxLength={500}
        onChange={e => onChange({ correctAnswer: e.target.value })} /></label>}
      {q.kind !== 'MULTIPLE_CHOICE' && <label className="assessment-builder-check"><input type="checkbox" checked={q.caseSensitive}
        onChange={e => onChange({ caseSensitive: e.target.checked })} /> Phân biệt chữ hoa và chữ thường</label>}
      <div className="assessment-builder-fields-row">
        <label>Độ khó<select value={q.difficulty} onChange={e => onChange({ difficulty: e.target.value })}>
          <option value="EASY">Dễ</option><option value="MEDIUM">Vừa</option><option value="HARD">Khó</option>
        </select></label>
        <label>Điểm<input type="number" min="0.1" max="100" step="0.1" value={q.score}
          onChange={e => onChange({ score: e.target.value })} /></label>
      </div>
      <label>Lời giải / gợi ý<textarea value={q.explanation} rows="2" onChange={e => onChange({ explanation: e.target.value })} /></label>
    </>}
  </div>
}
