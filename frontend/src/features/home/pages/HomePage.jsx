import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useOutletContext } from 'react-router-dom'
import Icon from '../../../shared/components/ui/Icon'
import MathGarden from '../components/MathGarden'
import PracticePreview from '../components/PracticePreview'
import { practiceTopics } from '../data/practice'
import '../styles/home-content.css'

const staffContent = {
  TEACHER: {
    title: 'Góc làm việc của thầy cô',
    description: 'Mở lớp, giao bài kiểm tra hoặc duyệt bài tập cho học sinh.',
    links: [
      { to: '/classrooms', title: 'Quản lý lớp học', description: 'Thêm học sinh và xem tiến độ của từng em.' },
      { to: '/assessments', title: 'Giao bài kiểm tra', description: 'Soạn đề, giao bài cho lớp và xem kết quả.' },
      { to: '/exercises/review', title: 'Duyệt bài tập', description: 'Xem và duyệt bài đề xuất trước khi học sinh sử dụng.' },
    ],
  },
  ADMIN: {
    title: 'Quản trị EduLearn',
    description: 'Theo dõi hệ thống và mở nhanh các khu vực quản lý.',
    links: [
      { to: '/admin', title: 'Tổng quan', description: 'Xem số liệu hệ thống và tài khoản cần xử lý.' },
      { to: '/admin/accounts', title: 'Quản lý tài khoản', description: 'Tìm tài khoản và quản lý quyền truy cập theo vai trò.' },
      { to: '/assessments', title: 'Ngân hàng câu hỏi', description: 'Quản lý câu hỏi Toán lớp 2 theo từng bài học.' },
      { to: '/academic', title: 'Chương trình học', description: 'Quản lý môn học, chủ đề và nội dung bài học.' },
    ],
  },
}

function HomePractice() {
  const [topicId, setTopicId] = useState('operations')
  const topic = practiceTopics.find(item => item.id === topicId)

  return (
    <section id="thu-suc" className="home-workbook" aria-labelledby="practice-title" tabIndex={-1}>
      <div className="home-workbook-top">
        <h2 id="practice-title">Thử một bài Toán</h2>
        <div id="kham-pha" className="home-topic-picker" role="group" aria-label="Chọn chủ đề bài tập" tabIndex={-1}>
          {practiceTopics.map(item => (
            <button
              key={item.id}
              type="button"
              className={`home-topic-button home-topic-${item.color}`}
              aria-pressed={item.id === topicId}
              onClick={() => setTopicId(item.id)}
            >
              <span aria-hidden="true">{item.symbol}</span>
              {item.title}
            </button>
          ))}
        </div>
      </div>
      <PracticePreview key={topic.id} topic={topic} />
    </section>
  )
}

export default function HomePage() {
  const { hash, key } = useLocation()
  const user = useOutletContext()
  const staff = staffContent[user?.role]
  const staffPractice = useRef(null)

  useEffect(() => {
    document.title = staff ? `${staff.title} · EduLearn` : 'EduLearn · Toán lớp 2'
  }, [staff])

  useEffect(() => {
    const targetId = hash.slice(1)
    if (!targetId) return
    if (staffPractice.current && (targetId === 'thu-suc' || targetId === 'kham-pha')) {
      staffPractice.current.open = true
    }
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(targetId)
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, key, staff])

  if (staff) {
    return (
      <main id="noi-dung" className="home-main" tabIndex={-1}>
        <section id={user.role === 'TEACHER' ? 'giao-vien' : undefined} className="home-container home-staff" aria-labelledby="hero-title" tabIndex={-1}>
          <div className="home-intro">
            <h1 id="hero-title">{staff.title}</h1>
            <p>{staff.description}</p>
          </div>
          <ul className="home-staff-links">
            {staff.links.map(({ to, title, description }) => (
              <li key={to}>
                <Link to={to}>
                  <span><strong>{title}</strong><span>{description}</span></span>
                  <Icon name="arrow" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <details ref={staffPractice} className="home-container home-staff-practice">
          <summary>Xem thử bài Toán của học sinh</summary>
          <HomePractice />
        </details>
      </main>
    )
  }

  return (
    <main id="noi-dung" className="home-main" tabIndex={-1}>
      <div className="home-container home-study">
        <section className="home-intro" aria-labelledby="hero-title">
          <h1 id="hero-title">Cùng em học Toán lớp 2</h1>
          <p>{user ? 'Mở bài thầy cô giao hoặc luyện thêm theo lộ trình của em.' : 'Luyện đếm, cộng trừ và nhận biết hình. Khi gặp câu khó, em có thể mở gợi ý.'}</p>
          {user ? (
            <div className="home-intro-actions">
              <Link className="home-button" to="/my-learning-path">Lộ trình của em</Link>
              <Link className="home-button home-button-outline" to="/assessments">Bài kiểm tra của em</Link>
            </div>
          ) : <p className="home-trial-note">Luyện thử không cần tài khoản.</p>}
        </section>
        <HomePractice />
        <figure className="home-study-art">
          <div className="home-study-character" aria-hidden="true"><MathGarden /></div>
          <figcaption className="home-study-message">
            <strong>Sai cũng được!</strong>
            <span>Em thử một cách khác nhé.</span>
          </figcaption>
        </figure>
      </div>
    </main>
  )
}
