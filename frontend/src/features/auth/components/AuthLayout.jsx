import '../styles/registration.css'
import { Link } from 'react-router-dom'
import MathGarden from '../../home/components/MathGarden'
import BrandLink from '../../../shared/components/navigation/BrandLink'
import PageBack from '../../../shared/components/navigation/PageBack'
import '../../home/styles/home.css'

export default function AuthLayout({ children, login = false }) {
  return (
    <div className="registration">
      <a className="registration-skip" href="#auth-content">Đến nội dung chính</a>
      <header className="registration-header">
        <div className="registration-rail">
          <BrandLink />
          <PageBack to="/" className="page-back--quiet page-back--auth" />
        </div>
      </header>
      <main id="auth-content" className={`registration-main${login ? ' login-main' : ''}`} tabIndex={-1}>
        <section className="ui-card registration-card" aria-labelledby="auth-title">{children}</section>
        <div className="registration-art" aria-hidden="true"><MathGarden /></div>
      </main>
      <footer className="registration-footer">
        <div className="registration-rail"><Link to="/#thu-suc">Thử một bài Toán</Link></div>
      </footer>
    </div>
  )
}
