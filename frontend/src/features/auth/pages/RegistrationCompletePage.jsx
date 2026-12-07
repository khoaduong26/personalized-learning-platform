import { Link } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'

export default function RegistrationCompletePage() {
  return (
    <AuthLayout>
      <div className="registration-status-icon" aria-hidden="true">✓</div>
      <h1 id="auth-title">Tài khoản đã sẵn sàng!</h1>
      <p className="registration-notice success" role="status">Đăng ký và xác minh tài khoản thành công.</p>
      <Link className="ui-button ui-button--primary registration-link" to="/login">Đến trang đăng nhập</Link>
      <Link className="registration-text-link" to="/">Về trang chủ</Link>
    </AuthLayout>
  )
}
