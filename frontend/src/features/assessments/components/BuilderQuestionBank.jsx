import { useEffect, useMemo, useState } from 'react'
import { getQuestionBank } from '../services/assessmentApi'

const difficulties = [['EASY', 'Dễ'], ['MEDIUM', 'Vừa'], ['HARD', 'Khó']]
const kinds = [['MULTIPLE_CHOICE', 'Chọn đáp án'], ['FILL_BLANK', 'Điền khuyết'], ['SHORT_ANSWER', 'Trả lời ngắn']]
const label = (items, value) => items.find(([id]) => id === value)?.[1] || value

export default function BuilderQuestionBank({ lessons, selectedIds, onAdd, disabled }) {
  const [program, setProgram] = useState('')
  const [topic, setTopic] = useState('')
  const [lesson, setLesson] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [kind, setKind] = useState('')
  const [query, setQuery] = useState('')
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const programs = [...new Map(lessons.map(l => [l.subjectId, { id: l.subjectId, name: l.subjectName }])).values()]
  const programId = program || programs[0]?.id || ''
  const topics = [...new Map(lessons.filter(l => l.subjectId === programId)
    .map(l => [l.topicId, { id: l.topicId, name: l.topicName }])).values()]
  const availableLessons = lessons.filter(l => l.subjectId === programId && (!topic || l.topicId === topic))
  const lessonKey = availableLessons.filter(l => !lesson || l.id === lesson).map(l => l.id).join(',')
  const requestKey = `${lessonKey}:${revision}`

  useEffect(() => {
    if (!lessonKey) return
    let active = true
    Promise.all(lessonKey.split(',').map(async id => (await getQuestionBank(id)).map(q => ({ ...q, lessonId: id }))))
      .then(groups => { if (active) setResult({ key: requestKey, items: groups.flat() }) })
      .catch(error => { if (active) setResult({ key: requestKey, error: error.message }) })
    return () => { active = false }
  }, [lessonKey, requestKey])

  const settled = result?.key === requestKey ? result : null
  const filtered = useMemo(() => (settled?.items || []).filter(q =>
    (!difficulty || q.difficulty === difficulty) && (!kind || q.kind === kind)
      && (!query.trim() || q.content.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')))),
  [settled, difficulty, kind, query])
  const lessonNames = new Map(lessons.map(l => [l.id, l.name]))

  return <aside className="builder-bank" aria-label="Ngân hàng câu hỏi">
    <header><h2>Ngân hàng câu hỏi</h2><p>Lọc và thêm câu có sẵn vào đề.</p></header>
    <div className="builder-bank-filters">
      <label>Chương trình<select value={programId} onChange={e => { setProgram(e.target.value); setTopic(''); setLesson('') }}>
        {!programs.length && <option value="">Chưa có chương trình</option>}
        {programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <label>Chủ đề<select value={topic} onChange={e => { setTopic(e.target.value); setLesson('') }}>
        <option value="">Tất cả chủ đề</option>{topics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select></label>
      <label>Bài học<select value={lesson} onChange={e => setLesson(e.target.value)}>
        <option value="">Tất cả bài học</option>{availableLessons.map(l => <option key={l.id} value={l.id}>{l.name.split(' / ').at(-1)}</option>)}
      </select></label>
      <div className="builder-bank-filter-row">
        <label>Độ khó<select value={difficulty} onChange={e => setDifficulty(e.target.value)}>
          <option value="">Tất cả</option>{difficulties.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Dạng câu<select value={kind} onChange={e => setKind(e.target.value)}>
          <option value="">Tất cả</option>{kinds.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
      </div>
      <label>Tìm câu hỏi<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Nhập từ khóa" /></label>
    </div>
    {!lessonKey ? <p>Chưa có bài học để tải câu hỏi.</p> : !settled ? <p role="status">Đang tải câu hỏi…</p>
      : settled.error ? <div role="alert"><p>{settled.error}</p><button type="button" onClick={() => setRevision(r => r + 1)}>Thử lại</button></div>
        : <><p className="builder-bank-count">{filtered.length} câu hỏi</p>
          {filtered.length ? <div className="builder-bank-list">{filtered.map(q => {
            const added = selectedIds.includes(q.id)
            return <article className="builder-bank-item" key={q.id}>
              <strong>{q.content}</strong><small>{lessonNames.get(q.lessonId)}</small>
              <span>{label(difficulties, q.difficulty)} · {label(kinds, q.kind)} · {q.score} điểm</span>
              <button type="button" disabled={disabled || added} onClick={() => onAdd(q)}>{added ? 'Đã thêm' : '+ Thêm vào đề'}</button>
            </article>
          })}</div> : <p>Không có câu hỏi phù hợp với bộ lọc.</p>}
        </>}
  </aside>
}
