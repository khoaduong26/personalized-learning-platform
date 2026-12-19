import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Icon from '../../../shared/components/ui/Icon'

const guides = [
  { title: 'Dành cho học sinh', description: 'Đăng nhập để xem lộ trình của em và bài kiểm tra thầy cô giao. Em cũng có thể thử bài Toán ngay trên trang chủ.' },
  { id: 'huong-dan-giao-vien', title: 'Hướng dẫn cho thầy cô', description: 'Sau khi đăng nhập, mở Lớp học để xem học sinh và tiến độ. Mở Kiểm tra để giao bài, hoặc Duyệt bài tập để xem câu hỏi chờ duyệt.' },
  { title: 'Câu hỏi thường gặp', description: 'Em có thể luyện thử mà không cần tài khoản. Kết quả luyện thử không được lưu.' },
]

const policies = [
  { id: 'footer-privacy', title: 'Bảo mật & dữ liệu học sinh', description: 'Chính sách bảo mật và bảo vệ dữ liệu học sinh chưa được công bố. Phụ huynh và học sinh có thể hỏi giáo viên phụ trách trước khi cung cấp thông tin.' },
  { id: 'footer-terms', title: 'Điều khoản sử dụng', description: 'Điều khoản sử dụng đang được chuẩn bị.' },
  { id: 'footer-ai', title: 'Vai trò của AI', description: 'AI hỗ trợ phân tích và gợi ý bài học. Giáo viên xem xét và duyệt bài tập trước khi học sinh sử dụng.' },
]

export default function HomeFooter({ user }) {
  const { hash, key } = useLocation()
  const teacherGuide = useRef(null)
  const year = new Intl.DateTimeFormat('vi-VN', { year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())

  useEffect(() => {
    if (hash === '#huong-dan-giao-vien' && teacherGuide.current) teacherGuide.current.open = true
  }, [hash, key])

  return (
    <footer className="home-footer" aria-label="Thông tin về EduLearn">
      <div className="public-container">
        <div className="footer-grid">
          <section className="footer-about" aria-labelledby="footer-about-title">
            <Link className="home-brand" to="/" aria-label="EduLearn — Trang chủ">
              EduLearn
            </Link>
            <h2 id="footer-about-title" className="footer-about-title">Học Toán lớp 2 theo từng bước</h2>
            <p>Học sinh làm bài thầy cô giao và ôn tập theo lộ trình của mình.</p>
            <Link className="footer-link" to="/#thu-suc">
              Thử một bài Toán
              <Icon name="arrow" />
            </Link>
          </section>

          <section className="footer-group" aria-labelledby="footer-guides-title">
            <h2 id="footer-guides-title">Hướng dẫn</h2>
            <div className="footer-details-list">
              {guides.map(({ id, title, description }) => (
                <details
                  className="footer-detail"
                  key={title}
                  id={id}
                  ref={id ? teacherGuide : undefined}
                  tabIndex={id ? -1 : undefined}
                >
                  <summary>{title}</summary>
                  <p>{description}</p>
                  {id === 'huong-dan-giao-vien' && <Link className="footer-link" to={user?.role === 'TEACHER' ? '/classrooms' : '/login?returnTo=%2Fclassrooms'}>
                    {user?.role === 'TEACHER' ? 'Mở lớp học' : user ? 'Chuyển sang tài khoản giáo viên' : 'Đăng nhập bằng tài khoản giáo viên'}
                  </Link>}
                </details>
              ))}
            </div>
          </section>

          <section className="footer-group" aria-labelledby="footer-policies-title">
            <h2 id="footer-policies-title">Chính sách</h2>
            <div className="footer-details-list">
              {policies.map(({ id, title, description }) => (
                <details className="footer-detail" key={id} id={id}>
                  <summary>{title}</summary>
                  <p>{description}</p>
                </details>
              ))}
            </div>
          </section>
        </div>

        <div className="footer-bottom">
          <p>© {year} EduLearn.</p>
        </div>
      </div>
    </footer>
  )
}
