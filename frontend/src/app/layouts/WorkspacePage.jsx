import HomeHeader from '../../features/home/components/HomeHeader'
import PageBack from '../../shared/components/navigation/PageBack'
import './workspace-page.css'

const roleHome = {
  STUDENT: '/student-dashboard',
  TEACHER: '/teacher-dashboard',
  ADMIN: '/admin',
}

export default function WorkspacePage({ user, onLogout, className, backTo, backLabel, hideBack = false, children, footer }) {
  const destination = backTo ?? roleHome[user?.role] ?? '/'
  const label = backLabel ?? (roleHome[user?.role] ? 'Về trang tổng quan' : 'Về trang chủ')
  return (
    <div className="workspace-page">
      <HomeHeader user={user} onLogout={onLogout} />
      <main id="noi-dung" tabIndex={-1} className={className}>
        {!hideBack && <PageBack to={destination} label={label} className="page-back--quiet page-back--content" />}
        {children}
      </main>
      {footer}
    </div>
  )
}
