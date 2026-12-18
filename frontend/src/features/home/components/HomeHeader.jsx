import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useId, useRef, useState } from 'react'
import { logoutAccount } from '../../auth/services/authApi'
import { initials, roleNames } from '../../profile/utils/profile'
import ProfileIcon from '../../profile/components/ProfileIcon'
import { ACCOUNT_LOGOUT_FAILED, BEFORE_ACCOUNT_LOGOUT, notifyAccountChanged } from '../../../shared/services/accountEvents'
import { profilePathFor } from '../../../shared/utils/profilePath'
import WorkspaceNavigation from '../../../shared/components/navigation/WorkspaceNavigation'
import BrandLink from '../../../shared/components/navigation/BrandLink'
import NotificationCenter from '../../../shared/components/notifications/NotificationCenter'
import Icon from '../../../shared/components/ui/Icon'
import '../styles/home.css'
import '../../profile/styles/profile.css'

function AccountAvatar({ user }) {
  return <span className="home-account-avatar"><span>{initials(user.fullName)}</span>
    {user.avatarUrl && <img key={user.avatarUrl} src={user.avatarUrl} alt="" onError={event => { event.currentTarget.style.display = 'none' }} />}
  </span>
}

export default function HomeHeader({ user, onLogout, publicShell = false, sessionState = 'ready', onRetrySession }) {
  const navigate = useNavigate()
  const { key, pathname, hash } = useLocation()
  const menu = useRef(null)
  const header = useRef(null)
  const navigationButton = useRef(null)
  const navigationId = useId()
  const [openMenuAt, setOpenMenuAt] = useState(null)
  const navigationOpen = openMenuAt === key
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  useEffect(() => {
    function closeOutside(event) {
      if (!menu.current?.contains(event.target)) menu.current?.removeAttribute('open')
    }
    function escape(event) {
      if (event.key === 'Escape' && menu.current?.open) {
        menu.current.removeAttribute('open')
        menu.current.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  useEffect(() => {
    if (!navigationOpen) return
    function closeNavigation(event) {
      if (!header.current?.contains(event.target)) setOpenMenuAt(null)
    }
    document.addEventListener('pointerdown', closeNavigation)
    return () => document.removeEventListener('pointerdown', closeNavigation)
  }, [navigationOpen])

  function closeMenu() {
    menu.current?.removeAttribute('open')
  }

  async function logout() {
    if (!window.dispatchEvent(new Event(BEFORE_ACCOUNT_LOGOUT, { cancelable: true }))) return
    setSigningOut(true)
    setLogoutError('')
    try {
      await logoutAccount()
      onLogout()
      notifyAccountChanged()
      navigate('/login', { replace: true })
    } catch (error) {
      window.dispatchEvent(new Event(ACCOUNT_LOGOUT_FAILED))
      setLogoutError(error.message)
    } finally {
      setSigningOut(false)
    }
  }
  const navigation = (
    <>
      {user && sessionState === 'ready' ? <WorkspaceNavigation role={user.role} /> : (
        <nav aria-label="Điều hướng chính">
          <ul className="site-nav-links">
            <li><Link to="/#thu-suc" aria-current={pathname === '/' && hash === '#thu-suc' ? 'location' : undefined}>Thử bài Toán</Link></li>
            <li><Link to="/#huong-dan-giao-vien" aria-current={pathname === '/' && hash === '#huong-dan-giao-vien' ? 'location' : undefined}>Hướng dẫn cho thầy cô</Link></li>
            {sessionState === 'ready' && <li className="site-mobile-register"><Link to="/register">Tạo tài khoản</Link></li>}
          </ul>
        </nav>
      )}
      <div className="home-account-actions">
        {sessionState === 'checking' && <span className="site-session-status" role="status">Đang kiểm tra tài khoản…</span>}
        {sessionState === 'error' && <button className="site-session-status" type="button" onClick={onRetrySession}>Thử kiểm tra tài khoản</button>}
        {sessionState === 'ready' && <>
        {user && <NotificationCenter key={key} />}
        {user ? <details ref={menu} className="home-account-menu">
          <summary aria-label={`Tài khoản của ${user.fullName}`}><AccountAvatar user={user} />
            <span className="home-account-label"><span className="home-account-name">{user.fullName}</span><small>{roleNames[user.role]}</small></span>
            <span className="home-account-mobile-label">Tài khoản</span>
            <span className="home-account-chevron"><ProfileIcon name="chevron" /></span>
          </summary>
          <div className="home-account-dropdown">
            <div className="home-account-overview"><AccountAvatar user={user} /><div><strong>{user.fullName}</strong><span>{user.email}</span></div></div>
            <Link to={profilePathFor(user.role)} onClick={closeMenu}>
              <ProfileIcon name="user" /><span>{user.role === 'TEACHER' ? 'Hồ sơ giáo viên' : 'Tài khoản của tôi'}</span><span className="home-account-link-arrow" aria-hidden="true">↗</span>
            </Link>
            <Link to="/" onClick={closeMenu}><ProfileIcon name="arrow" /><span>Về trang chủ</span></Link>
            <div className="home-account-menu-bottom"><button type="button" disabled={signingOut} onClick={logout}><ProfileIcon name="logout" />{signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</button></div>
            {logoutError && <p className="home-account-error" role="alert">{logoutError}</p>}
          </div>
        </details> : <Link className="home-text-link" to="/login">Đăng nhập</Link>}
        {!user && <Link className="home-button home-button-small" to="/register">Tạo tài khoản</Link>}
        </>}
      </div>
    </>
  )

  return (
    <>
      <a className="home-skip" href="#noi-dung">Đến nội dung chính</a>
      <header
        ref={header}
        className={`home-header site-header${publicShell ? ' public-header' : ''}`}
        onKeyDown={event => {
          if (event.key === 'Escape' && navigationOpen && navigationButton.current?.offsetParent && !menu.current?.open) {
            setOpenMenuAt(null)
            navigationButton.current.focus()
          }
        }}
      >
        <div className="home-container home-header-inner">
          <BrandLink onClick={() => setOpenMenuAt(null)} />
          <button
            ref={navigationButton}
            className="site-menu-toggle"
            type="button"
            aria-expanded={navigationOpen}
            aria-controls={navigationId}
            onClick={() => setOpenMenuAt(navigationOpen ? null : key)}
          >
            <Icon name="menu" />
            Các mục
          </button>
          <div
            className="site-header-navigation"
            id={navigationId}
            data-expanded={navigationOpen}
            onClick={event => {
              if (event.target.closest('a')) setOpenMenuAt(null)
            }}
          >
            {navigation}
          </div>
        </div>
      </header>
    </>
  )
}
