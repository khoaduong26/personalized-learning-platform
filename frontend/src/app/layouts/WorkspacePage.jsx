import HomeHeader from '../../features/home/components/HomeHeader'
import './workspace-page.css'

export default function WorkspacePage({ user, onLogout, className, children }) {
  return (
    <div className="workspace-page">
      <HomeHeader user={user} onLogout={onLogout} />
      <main id="noi-dung" tabIndex={-1} className={className}>{children}</main>
    </div>
  )
}
