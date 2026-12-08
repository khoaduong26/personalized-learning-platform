import HomeHeader from '../../features/home/components/HomeHeader'
import PageBack from '../../shared/components/navigation/PageBack'
import './workspace-page.css'

export default function WorkspacePage({ user, onLogout, className, backTo, backLabel, children, footer }) {
  return (
    <div className="workspace-page">
      <HomeHeader user={user} onLogout={onLogout} />
      <main id="noi-dung" tabIndex={-1} className={className}>
        <PageBack to={backTo} label={backLabel} className="page-back--quiet page-back--content" />
        {children}
      </main>
      {footer}
    </div>
  )
}
