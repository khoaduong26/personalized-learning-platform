import { useState } from 'react'
import { suggestLessonActivity } from '../services/academicApi'
import '../styles/lesson-activities.css'

const types = [
  ['CHOICE', 'Chọn đáp án'], ['NUMBER', 'Điền số'], ['MATCHING', 'Ghép cặp'],
  ['NUMBER_LINE', 'Trục số'], ['ABACUS', 'Bàn tính'],
]
const levels = [['FOUNDATION', 'Củng cố'], ['STANDARD', 'Đang phát triển'], ['CHALLENGE', 'Thử thách']]

export default function LessonActivitiesEditor({ activities = [], onChange, lessonId }) {
  const [suggestType, setSuggestType] = useState('CHOICE')
  const [suggestLevel, setSuggestLevel] = useState('FOUNDATION')
  const [suggestionState, setSuggestionState] = useState('')
  const [generating, setGenerating] = useState(false)
  async function suggest() {
    setGenerating(true)
    setSuggestionState('')
    try {
      const draft = await suggestLessonActivity(lessonId, suggestType, suggestLevel)
      onChange(current => [...current, draft].slice(0, 20))
      setSuggestionState('Đã thêm bản gợi ý vào biểu mẫu. Hãy kiểm tra và lưu bài học để công bố.')
    } catch (error) {
      setSuggestionState(error.message || 'Chưa tạo được gợi ý AI.')
    } finally {
      setGenerating(false)
    }
  }
  function update(index, patch) {
    onChange(activities.map((activity, i) => i === index ? { ...activity, ...patch } : activity))
  }
  function move(index, delta) {
    const next = [...activities]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }
  return <section id="lesson-activity-editor" tabIndex={-1} className="academic-lesson-sections-editor lesson-activity-editor">
    <header><div><h2>Hoạt động tương tác</h2><p>Chọn mẫu và nhập nội dung. Học sinh có thể thử lại nhiều lần.</p></div>
      <button type="button" disabled={activities.length >= 20} onClick={() => onChange([...activities, {
        type: 'CHOICE', difficulty: 'FOUNDATION', prompt: '', hint: '', options: ['', ''], correctIndex: 0,
      }])}>+ Thêm hoạt động</button>
    </header>
    {lessonId && <div className="lesson-activity-ai">
      <label>Mẫu gợi ý AI<select value={suggestType} onChange={event => setSuggestType(event.target.value)}>
        {types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Mức độ<select value={suggestLevel} onChange={event => setSuggestLevel(event.target.value)}>
        {levels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <button type="button" disabled={generating || activities.length >= 20} onClick={suggest}>
        {generating ? 'Đang tạo gợi ý…' : 'Gợi ý bằng AI'}
      </button>
      {suggestionState && <p role="status">{suggestionState}</p>}
    </div>}
    {activities.map((a, index) => <fieldset className="academic-lesson-section-editor" key={index}>
      <legend>Hoạt động {index + 1}</legend>
      <label>Mẫu hoạt động<select value={a.type} onChange={event => {
        const type = event.target.value
        update(index, { type, options: ['', ''], correctIndex: 0, pairs: [{ left: '', right: '' }, { left: '', right: '' }],
          answer: 0, start: 0, end: 20 })
      }}>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Mức độ<select value={a.difficulty} onChange={event => update(index, { difficulty: event.target.value })}>
        {levels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Câu hỏi / hướng dẫn<input required maxLength={300} value={a.prompt} onChange={event => update(index, { prompt: event.target.value })} /></label>
      {a.type === 'CHOICE' && <>
        <p className="lesson-activity-option-help">Chọn nút tròn bên cạnh đáp án đúng.</p>
        {(a.options || ['', '']).map((option, i) => <div className="lesson-activity-option-editor" key={i}>
          <label><input type="radio" name={`activity-correct-${index}`} checked={a.correctIndex === i}
            aria-label={`Chọn đáp án ${i + 1} làm đáp án đúng`} onChange={() => update(index, { correctIndex: i })} /> Đáp án {i + 1}</label>
          <input required aria-label={`Nội dung đáp án ${i + 1}`} placeholder="Nhập nội dung đáp án" maxLength={120} value={option} onChange={event => update(index, {
            options: a.options.map((item, j) => j === i ? event.target.value : item),
          })} />
          {a.options.length > 2 && <button type="button" onClick={() => update(index, {
            options: a.options.filter((_, j) => j !== i),
            correctIndex: a.correctIndex === i ? 0 : a.correctIndex > i ? a.correctIndex - 1 : a.correctIndex,
          })}>Xóa</button>}
        </div>)}
        <button type="button" disabled={a.options.length >= 4} onClick={() => update(index, { options: [...a.options, ''] })}>+ Đáp án</button>
      </>}
      {a.type === 'MATCHING' && <>
        {(a.pairs || []).map((pair, i) => <div className="lesson-activity-option-editor" key={i}>
          {['left', 'right'].map((side, j) => <input key={side} required maxLength={120} aria-label={`Cặp ${i + 1}, ${j ? 'vế phải' : 'vế trái'}`}
            value={pair[side]} onChange={event => update(index, { pairs: a.pairs.map((p, k) => k === i ? { ...p, [side]: event.target.value } : p) })} />)}
          {a.pairs.length > 2 && <button type="button" onClick={() => update(index, { pairs: a.pairs.filter((_, k) => k !== i) })}>Xóa</button>}
        </div>)}
        <button type="button" disabled={a.pairs.length >= 6} onClick={() => update(index, { pairs: [...a.pairs, { left: '', right: '' }] })}>+ Cặp</button>
      </>}
      {['NUMBER', 'NUMBER_LINE', 'ABACUS'].includes(a.type) && <label>Đáp án số<input required type="number" min="0" max="1000" step="1"
        value={a.answer ?? ''} onChange={event => update(index, { answer: event.target.value === '' ? null : Number(event.target.value) })} /></label>}
      {['NUMBER_LINE', 'ABACUS'].includes(a.type) && ['start', 'end'].map((field, i) => <label key={field}>{i ? 'Giới hạn cuối' : 'Giới hạn đầu'}
        <input required type="number" min="0" max="100" step="1" value={a[field] ?? ''} onChange={event => update(index, { [field]: event.target.value === '' ? null : Number(event.target.value) })} />
      </label>)}
      <label>Gợi ý khi sai<input maxLength={300} value={a.hint || ''} onChange={event => update(index, { hint: event.target.value })} /></label>
      <div className="academic-lesson-section-actions">
        <button type="button" disabled={!index} onClick={() => move(index, -1)}>↑</button>
        <button type="button" disabled={index === activities.length - 1} onClick={() => move(index, 1)}>↓</button>
        <button type="button" className="is-remove" onClick={() => onChange(activities.filter((_, i) => i !== index))}>Xóa hoạt động</button>
      </div>
    </fieldset>)}
  </section>
}
