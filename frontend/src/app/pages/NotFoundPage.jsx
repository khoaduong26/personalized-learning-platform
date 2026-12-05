import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import './not-found.css'

export default function NotFoundPage() {
  const { pathname } = useLocation()

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Không tìm thấy trang · EduLearn'
    return () => { document.title = previousTitle }
  }, [])

  return (
    <main id="noi-dung" tabIndex={-1} className="not-found" aria-labelledby="not-found-title">
      <div className="not-found-content">
        <p className="not-found-code">404</p>
        <h1 id="not-found-title">Không tìm thấy trang</h1>
        <p className="not-found-description">
          Có thể đường dẫn đã thay đổi hoặc địa chỉ bị nhập sai. Bạn có thể quay về trang chủ hoặc thử một bài Toán lớp 2.
        </p>
        <div className="not-found-actions">
          <Link className="not-found-home" to="/">Về trang chủ</Link>
          <Link className="not-found-practice" to="/#thu-suc">Thử bài Toán</Link>
        </div>
        <details className="not-found-path">
          <summary>Địa chỉ đã mở <code aria-hidden="true">{pathname}</code></summary>
          <code className="not-found-path-full">{pathname}</code>
        </details>
      </div>
    </main>
  )
}
