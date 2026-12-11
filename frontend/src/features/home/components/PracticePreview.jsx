import { useRef, useState } from 'react'

export default function PracticePreview({ topic }) {
  const [questionIndex, setQuestionIndex] = useState(0)
  const [selected, setSelected] = useState(null)
  const [showHint, setShowHint] = useState(false)
  const nextButton = useRef(null)
  const prompt = useRef(null)
  const question = topic.questions[questionIndex]
  const correct = selected === question.answer

  function selectAnswer(option) {
    if (option === question.answer) nextButton.current?.focus()
    setSelected(option)
  }

  function nextQuestion() {
    setQuestionIndex((current) => (current + 1) % topic.questions.length)
    setSelected(null)
    setShowHint(false)
    prompt.current?.focus({ preventScroll: true })
  }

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
        {selected === null ? 'Em hãy chọn một đáp án.' : correct ? `Đúng rồi! ${question.explanation}` : 'Em thử lại nhé. Nếu cần, em có thể xem gợi ý.'}
      </div>
      <div className="practice-actions">
        <button className="hint-button" type="button" aria-expanded={showHint} aria-controls="practice-hint" onClick={() => setShowHint(!showHint)}>{showHint ? 'Ẩn gợi ý' : 'Xem gợi ý'}</button>
        <button ref={nextButton} className="next-button" type="button" onClick={nextQuestion}>Câu tiếp theo</button>
      </div>
      <p id="practice-hint" className="practice-hint" hidden={!showHint}>{question.hint}</p>
      <p className="practice-note">Kết quả bài thử không được lưu.</p>
    </div>
  )
}
