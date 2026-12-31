import { useState } from 'react'
import { checkActivityAnswer, isActivityComplete } from '../utils/lessonActivityAnswers'
import '../styles/lesson-activities.css'

const activityLabels = {
  CHOICE: 'Chọn đáp án', NUMBER: 'Điền số', MATCHING: 'Ghép cặp',
  NUMBER_LINE: 'Trục số', ABACUS: 'Bàn tính',
}

function ActivityIcon({ type }) {
  const shapes = {
    CHOICE: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="m8 12 3 3 5-6" /></>,
    NUMBER: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="m9 9 3-2v10m-3 0h6" /></>,
    MATCHING: <><circle cx="5" cy="7" r="2" /><circle cx="19" cy="17" r="2" /><path d="M7 7h3c5 0 4 10 7 10M5 16h4m6-9h4" /></>,
    NUMBER_LINE: <><path d="M3 14h18m-3-3 3 3-3 3M6 11v6m5-6v6m5-6v6" /><circle cx="11" cy="6" r="2" /></>,
    ABACUS: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M5 9h14M5 15h14" /><ellipse cx="9" cy="9" rx="2" ry="3" /><ellipse cx="15" cy="15" rx="2" ry="3" /></>,
    SUCCESS: <path d="m5 12 5 5 9-10" />,
    HINT: <><path d="M9 17h6m-5 3h4M8 13a6 6 0 1 1 8 0l-1 2H9z" /></>,
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[type]}</svg>
}

export default function LessonActivities({ activities = [] }) {
  if (!activities.length) return null
  return <section id="lesson-activities" className="lesson-activities" aria-label="Hoạt động tương tác">
    <header className="lesson-activities-heading">
      <span className="lesson-activities-mark" aria-hidden="true">+ −</span>
      <div><h2>Cùng thử sức</h2><p>Chọn cách làm của em. Em có thể thử lại khi cần.</p></div>
    </header>
    {activities.map((activity, index) => <Activity key={index} activity={activity} index={index} />)}
  </section>
}

function Activity({ activity: a, index }) {
  const [answer, setAnswer] = useState('')
  const [matches, setMatches] = useState({})
  const [position, setPosition] = useState(a.start ?? 0)
  const [result, setResult] = useState(null)
  const visual = a.type === 'NUMBER_LINE' || a.type === 'ABACUS'
  const complete = isActivityComplete(a, answer, matches)
  function check(event) {
    event.preventDefault()
    if (complete) setResult(checkActivityAnswer(a, answer, matches, position))
  }
  function move(value) { setPosition(value); setResult(null) }
  return <form className="lesson-activity" data-activity-type={a.type} onSubmit={check}>
    <fieldset><legend>Thử thách {index + 1}</legend>
      <div className="lesson-activity-kind"><ActivityIcon type={a.type} />{activityLabels[a.type]}</div>
      <p className="lesson-activity-prompt">{a.prompt}</p>
      {a.type === 'CHOICE' && <div className="lesson-activity-options">
        {a.options.map((option, i) => <label key={i}><input type="radio" name={`choice-${index}`}
          checked={answer === String(i)} onChange={() => { setAnswer(String(i)); setResult(null) }} />
          <span className="lesson-choice-dot" aria-hidden="true" /><span>{option}</span></label>)}
      </div>}
      {a.type === 'NUMBER' && <label className="lesson-number-input">Số em điền <input inputMode="numeric" value={answer}
        onChange={event => { setAnswer(event.target.value); setResult(null) }} /></label>}
      {a.type === 'MATCHING' && <div className="lesson-activity-matches">
        {a.pairs.map((pair, i) => <label key={i}><span className="lesson-match-left">{pair.left}</span>
          <span className="lesson-match-arrow" aria-hidden="true">→</span>
          <select value={matches[i] ?? ''} onChange={event => {
            setMatches(current => ({ ...current, [i]: event.target.value === '' ? undefined : Number(event.target.value) }))
            setResult(null)
          }}><option value="">Chọn vế tương ứng</option>
            {[...a.pairs.keys()].reverse().map(j => <option key={j} value={j}>{a.pairs[j].right}</option>)}
          </select>
        </label>)}
      </div>}
      {visual && <div className="lesson-activity-visual">
        {a.type === 'NUMBER_LINE' ? <div className="lesson-number-line" aria-label="Các vị trí trên trục số">
          {Array.from({ length: a.end - a.start + 1 }, (_, i) => a.start + i).map(n =>
            <button type="button" key={n} aria-pressed={position === n} onClick={() => move(n)}>{n}</button>)}
        </div> : <div className="lesson-abacus" aria-label={`Đang chọn ${position}.`}>
          {Array.from({ length: Math.ceil((a.end - a.start) / 10) }, (_, row) => <div className="lesson-abacus-row" key={row}
            style={{ '--bead-count': Math.min(10, a.end - a.start - row * 10) }}>
            {Array.from({ length: Math.min(10, a.end - a.start - row * 10) }, (_, i) => {
              const value = a.start + row * 10 + i + 1
              return <button type="button" key={i} aria-label={`Chọn ${value}`}
                className={position >= value ? 'is-active' : ''} onClick={() => move(value)} />
            })}
          </div>)}
        </div>}
        <label className="lesson-position-control">Giá trị đang chọn <input type="range" min={a.start} max={a.end} value={position}
          onChange={event => move(Number(event.target.value))} /> <strong>{position}</strong></label>
        <div className="lesson-step-controls"><button type="button" disabled={position <= a.start} onClick={() => move(position - 1)}>− 1</button>
          <button type="button" disabled={position >= a.end} onClick={() => move(position + 1)}>+ 1</button></div>
      </div>}
      <div className="lesson-activity-actions"><button className="lesson-check-button" type="submit" disabled={!complete}>Kiểm tra</button>
      {result !== null && <p role="status" className={result ? 'lesson-activity-success' : 'lesson-activity-hint'}>
        <ActivityIcon type={result ? 'SUCCESS' : 'HINT'} />
        <span>{result ? 'Chính xác! Em làm tốt lắm.' : a.hint || 'Em thử lại một lần nữa nhé.'}</span>
      </p>}</div>
    </fieldset>
  </form>
}
