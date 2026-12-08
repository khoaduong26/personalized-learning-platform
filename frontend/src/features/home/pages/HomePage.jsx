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
    description: 'Từ kết quả của lớp, thầy cô có thể chọn bài ôn tập phù hợp với từng em.',
    featured: { to: '/classrooms', icon: 'classroom', title: 'Quản lý lớp học', description: 'Mở danh sách lớp và xem tiến độ của học sinh.', action: 'Mở lớp học' },
    groups: [
      { title: 'Chuẩn bị bài và đánh giá', links: [
        { to: '/academic', icon: 'book', title: 'Chương trình học', description: 'Xem nội dung chung và chỉnh sửa chương trình của thầy cô.' },
        { to: '/assessments', icon: 'clipboard', title: 'Giao bài kiểm tra', description: 'Soạn đề, giao bài cho lớp và xem kết quả.' },
      ] },
      { title: 'Hỗ trợ từng học sinh', links: [
        { to: '/learning-paths', icon: 'route', title: 'Lộ trình học sinh', description: 'Xem lộ trình và theo dõi các bước ôn tập của từng em.' },
        { to: '/exercises/review', icon: 'checklist', title: 'Duyệt bài tập', description: 'Duyệt bài đề xuất trước khi học sinh sử dụng.' },
      ] },
    ],
  },
  ADMIN: {
    title: 'Quản trị EduLearn',
    description: 'Theo dõi hệ thống, quản lý quyền truy cập và cập nhật nội dung Toán lớp 2.',
    featured: { to: '/admin', icon: 'dashboard', title: 'Tổng quan hệ thống', description: 'Xem số liệu hoạt động và tình trạng tài khoản.', action: 'Mở tổng quan' },
    groups: [
      { title: 'Tài khoản và lớp học', links: [
        { to: '/admin/accounts', icon: 'shield', title: 'Quản lý tài khoản', description: 'Tìm tài khoản và quản lý quyền truy cập theo vai trò.' },
        { to: '/classrooms', icon: 'classroom', title: 'Quản lý lớp học', description: 'Xem các lớp và giáo viên phụ trách.' },
      ] },
      { title: 'Nội dung học tập', links: [
        { to: '/academic', icon: 'book', title: 'Chương trình học', description: 'Quản lý môn học, chủ đề và nội dung bài học.' },
        { to: '/assessments', icon: 'clipboard', title: 'Ngân hàng câu hỏi', description: 'Quản lý câu hỏi Toán lớp 2 theo từng bài học.' },
      ] },
    ],
  },
}

const studentLinks = [
  { to: '/my-learning-path', icon: 'route', title: 'Lộ trình của em', description: 'Xem bước đang học và bài luyện tập tiếp theo.' },
  { to: '/assessments', icon: 'clipboard', title: 'Bài kiểm tra của em', description: 'Mở bài thầy cô giao và xem lại kết quả.' },
  { to: '/curriculum', icon: 'book', title: 'Học lại chương trình', description: 'Chọn bài em muốn ôn lại.' },
]

function RoleHomeLink({ to, icon, title, description, action }) {
  return (
    <Link className="home-role-link" to={to}>
      <span className="home-role-link-icon"><Icon name={icon} /></span>
      <span className="home-role-link-copy"><strong>{title}</strong><span>{description}</span></span>
      {action && <span className="home-role-link-action">{action}</span>}
      <Icon name="arrow" className="home-role-link-arrow" />
    </Link>
  )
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
  }, [hash, key, user?.role])

  if (staff) {
    return (
      <main id="noi-dung" className="home-main home-role-home" data-role={user.role} tabIndex={-1}>
        <section id={user.role === 'TEACHER' ? 'giao-vien' : undefined} className="home-role-hero" aria-labelledby="hero-title" tabIndex={-1}>
          <div className="home-container home-role-hero-inner">
            <div className="home-intro">
              <h1 id="hero-title">{staff.title}</h1>
              <p>{staff.description}</p>
            </div>
            <div className="home-role-featured">
              <RoleHomeLink {...staff.featured} />
            </div>
          </div>
        </section>
        <div className="home-container home-role-groups">
          {staff.groups.map(({ title, links }) => (
            <section key={title} className="home-role-group">
              <h2>{title}</h2>
              <ul>
                {links.map(link => <li key={link.to}><RoleHomeLink {...link} /></li>)}
              </ul>
            </section>
          ))}
        </div>
        <details ref={staffPractice} className="home-container home-staff-practice">
          <summary>Xem thử bài Toán của học sinh</summary>
          <HomePractice />
        </details>
      </main>
    )
  }

  if (user?.role === 'STUDENT') {
    return (
      <main id="noi-dung" className="home-main home-role-home" data-role="STUDENT" tabIndex={-1}>
        <section className="home-role-hero" aria-labelledby="hero-title">
          <div className="home-container home-role-hero-inner">
            <div className="home-intro">
              <h1 id="hero-title">Cùng em học Toán lớp 2</h1>
              <p>Mỗi ngày, em có thể làm một bài thầy cô giao hoặc ôn lại bài mình muốn.</p>
              <ul className="home-student-links">
                {studentLinks.map(link => <li key={link.to}><RoleHomeLink {...link} /></li>)}
              </ul>
            </div>
            <figure className="home-student-art">
              <div aria-hidden="true"><MathGarden /></div>
              <figcaption>Sai cũng được. Em thử cách khác nhé!</figcaption>
            </figure>
          </div>
        </section>
        <div className="home-container home-student-practice"><HomePractice /></div>
      </main>
    )
  }

  return (
    <main id="noi-dung" className="home-main" tabIndex={-1}>
      <div className="home-container home-study">
        <section className="home-intro" aria-labelledby="hero-title">
          <h1 id="hero-title">Cùng em học Toán lớp 2</h1>
          <p>Luyện đếm, cộng trừ và nhận biết hình. Khi gặp câu khó, em có thể mở gợi ý.</p>
          <p className="home-trial-note">Luyện thử không cần tài khoản.</p>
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
