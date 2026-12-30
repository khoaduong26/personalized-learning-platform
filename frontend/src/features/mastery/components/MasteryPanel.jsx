import { useState } from 'react'
import Tabs from '../../../shared/components/ui/Tabs'
import ClassroomMasteryOverview from './ClassroomMasteryOverview'
import StudentMasteryDetail from './StudentMasteryDetail'
import '../styles/mastery.css'

const views = [
  { id: 'class', label: 'Tổng quan lớp' },
  { id: 'student', label: 'Từng học sinh' },
]

export default function MasteryPanel({ students, classroomId, canOpenLearningPath = false }) {
  const [view, setView] = useState('class')
  const [studentId, setStudentId] = useState('')
  const selectedIndex = Math.max(0, students.findIndex(student => String(student.id) === studentId))
  const selected = students[selectedIndex]

  function selectStudent(index) {
    if (students[index]) setStudentId(String(students[index].id))
  }

  function openView(next) {
    setView(next)
    requestAnimationFrame(() => document.getElementById('mastery-view-tab-' + next)?.focus())
  }

  return <section className="mastery-panel" aria-labelledby="mastery-title">
    <header className="mastery-panel-heading">
      <h3 id="mastery-title">Tiến độ học tập</h3>
      <p>Xem tình hình cả lớp hoặc mở kết quả của từng học sinh.</p>
    </header>
    <Tabs className="ui-tabs mastery-view-tabs" label="Góc nhìn tiến độ" idPrefix="mastery-view"
      items={views} value={view} onChange={setView} />
    <div className="mastery-view" id="mastery-view-panel-class" role="tabpanel"
      aria-labelledby="mastery-view-tab-class" hidden={view !== 'class'}>
      <ClassroomMasteryOverview key={classroomId} classroomId={classroomId} canOpenLearningPath={canOpenLearningPath} />
      {students.length > 0 && <button type="button" className="ui-button mastery-view-action" onClick={() => openView('student')}>
        Xem tiến độ từng học sinh
      </button>}
    </div>
    <div className="mastery-view" id="mastery-view-panel-student" role="tabpanel"
      aria-labelledby="mastery-view-tab-student" hidden={view !== 'student'}>
      {!selected ? <p className="mastery-empty">Thêm học sinh vào lớp để theo dõi tiến độ.</p> : view === 'student' && <>
        <div className="mastery-student-picker">
          <label>Chọn học sinh
            <select value={String(selected.id)} onChange={event => setStudentId(event.target.value)}>
              {students.map(student => <option key={student.id} value={student.id}>{student.fullName}</option>)}
            </select>
          </label>
          {students.length > 1 && <div className="mastery-student-controls">
            <span>{selectedIndex + 1} / {students.length} học sinh</span>
            <button type="button" className="ui-button" disabled={selectedIndex === 0} onClick={() => selectStudent(selectedIndex - 1)}>Học sinh trước</button>
            <button type="button" className="ui-button" disabled={selectedIndex === students.length - 1} onClick={() => selectStudent(selectedIndex + 1)}>Học sinh tiếp</button>
          </div>}
        </div>
        <StudentMasteryDetail key={classroomId + ':' + selected.id} classroomId={classroomId}
          student={selected} canOpenLearningPath={canOpenLearningPath} />
      </>}
      <button type="button" className="ui-button mastery-view-action" onClick={() => openView('class')}>Về tổng quan lớp</button>
    </div>
  </section>
}
