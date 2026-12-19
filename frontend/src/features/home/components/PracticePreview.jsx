import { useRef, useState } from 'react'

export default function PracticePreview({ topic }) {
  const [questionIndex, setQuestionIndex] = useState(0)
  const [selected, setSelected] = useState(null)
  const [showHint, setShowHint] = useState(false)
  const [finished, setFinished] = useState(false)
  const [needsAnswer, setNeedsAnswer] = useState(false)
  const nextButton = useRef(null)
  const prompt = useRef(null)
  const question = topic.questions[questionIndex]
  const correct = selected === question.answer

  function selectAnswer(option) {
    if (option === question.answer) nextButton.current?.focus()
    setSelected(option)
    setNeedsAnswer(false)
  }

  function nextQuestion() {
    if (selected === null) { setNeedsAnswer(true); return }
    if (questionIndex === topic.questions.length - 1) {
      setFinished(true)
      requestAnimationFrame(() => prompt.current?.focus({ preventScroll: true }))
      return
    }
    setQuestionIndex(current => current + 1)
    setSelected(null)
    setShowHint(false)
    prompt.current?.focus({ preventScroll: true })
  }

  function restart() {
    setQuestionIndex(0); setSelected(null); setShowHint(false); setNeedsAnswer(false); setFinished(false)
    requestAnimationFrame(() => prompt.current?.focus({ preventScroll: true }))
  }

  if (finished) return <div className="practice-card">
    <h3 ref={prompt} tabIndex={-1}>Em đã kết thúc bài thử!</h3>
    <p>Em có thể làm lại để luyện thêm.</p>
    <div className="practice-actions"><button className="next-button" type="button" onClick={restart}>Làm lại</button></div>
    <p className="practice-note">Kết quả bài thử không được lưu.</p>
  </div>

  return (
    <div className="practice-card">
      <div className="practice-topline">Câu {questionIndex + 1} / {topic.questions.length}</div>
      <h3 ref={prompt} tabIndex={-1}>{question.prompt}</h3>
      <div className="practice-expression">{question.expression}</div>
      <div className="practice-options" role="group" aria-label="Chọn đáp án">
        {question.options.map((option) => (
          <button key={option} type="button" aria-pressed={selected === option}
            className={selected === option ? (correct ? 'is-correct' : 'try-again') : ''}
            disabled={correct} onClick={() => selectAnswer(option)}>
            {option}{selected === option && <span className="answer-mark" aria-hidden="true">{correct ? '✓' : '↻'}</span>}
          </button>
        ))}
      </div>
      <div className="practice-feedback" role="status" aria-live="polite" aria-atomic="true">
        {needsAnswer ? 'Em hãy chọn một đáp án trước khi tiếp tục.' : selected === null ? 'Em hãy chọn một đáp án.' : correct ? `Đúng rồi! ${question.explanation}` : 'Em có thể thử lại hoặc chuyển sang câu tiếp theo.'}
      </div>
      <div className="practice-actions">
        <button className="hint-button" type="button" aria-expanded={showHint} aria-controls="practice-hint" onClick={() => setShowHint(!showHint)}>{showHint ? 'Ẩn gợi ý' : 'Xem gợi ý'}</button>
        <button ref={nextButton} className="next-button" type="button" onClick={nextQuestion}>{questionIndex === topic.questions.length - 1 ? 'Kết thúc bài thử' : 'Câu tiếp theo'}</button>
      </div>
      <p id="practice-hint" className="practice-hint" hidden={!showHint}>{question.hint}</p>
      <p className="practice-note">Kết quả bài thử không được lưu.</p>
    </div>
  )
}
