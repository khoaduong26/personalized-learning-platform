import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import PageBack from '../../shared/components/navigation/PageBack'
import SystemState from '../../shared/components/ui/SystemState'
import './not-found.css'

export default function NotFoundPage() {
  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Không tìm thấy trang · EduLearn'
    return () => { document.title = previousTitle }
  }, [])

  return (
    <main id="noi-dung" tabIndex={-1} className="not-found">
      <div className="not-found-content">
        <SystemState page variant="not-found" title="Không tìm thấy trang"
          description="Đường dẫn có thể đã thay đổi. Bạn có thể quay về trang chủ để tiếp tục."
          mark={<p className="not-found-code">4<span>0</span>4</p>}
          actions={<>
            <Link className="ui-button ui-button--primary" to="/">Về trang chủ</Link>
            <PageBack />
            <Link className="ui-button" to="/#thu-suc">Thử bài Toán</Link>
          </>} />
      </div>
    </main>
  )
}
