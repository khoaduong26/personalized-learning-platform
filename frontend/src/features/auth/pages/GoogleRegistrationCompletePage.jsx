import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getRegistrationSession } from '../services/authApi'
import AuthLayout from '../components/AuthLayout'
import { rememberEmail } from '../utils/registrationStorage'

export default function GoogleRegistrationCompletePage() {
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    getRegistrationSession(controller.signal)
      .then(data => { if (!controller.signal.aborted) { rememberEmail(''); setUser(data) } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [revision])
  return <AuthLayout>
    <div className="registration-status-icon" aria-hidden="true">{user ? '✓' : 'G'}</div>
    <h1 id="auth-title">{user ? `Xin chào, ${user.fullName}!` : error ? 'Không thể đăng ký với Google' : 'Đang kiểm tra tài khoản…'}</h1>
    {user && <><p className="registration-notice success" role="status">Tài khoản {user.role === 'TEACHER' ? 'giáo viên' : 'học sinh'} đã được tạo và đăng nhập bằng Google.</p>
      <p className="registration-email">{user.email}</p><Link to="/" className="ui-button ui-button--primary registration-link">Về trang chủ</Link></>}
    {error && <><p className="registration-notice error" role="alert">{error}</p>
      <button type="button" className="ui-button" onClick={() => { setError(''); setRevision(value => value + 1) }}>Thử kiểm tra lại</button>
      <Link to="/register" className="registration-text-link">Quay lại đăng ký</Link></>}
  </AuthLayout>
}
