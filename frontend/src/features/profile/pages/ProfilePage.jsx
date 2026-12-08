import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { logoutAccount } from '../../auth/services/authApi'
import { notifyAccountChanged } from '../../../shared/services/accountEvents'
import { profilePathFor } from '../../../shared/utils/profilePath'
import SystemState from '../../../shared/components/ui/SystemState'
import PageBack from '../../../shared/components/navigation/PageBack'
import { changePassword, getProfile, updateProfile, uploadAvatar } from '../services/profileApi'
import { roleNames } from '../utils/profile'
import AvatarEditor from '../components/AvatarEditor'
import PasswordForm from '../components/PasswordForm'
import ProfileForm from '../components/ProfileForm'
import ProfileIcon from '../components/ProfileIcon'
import '../styles/profile.css'

export default function ProfilePage({ teacherOnly = false }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadFailure, setLoadFailure] = useState(null)
  const [reload, setReload] = useState(0)
  const [section, setSection] = useState('personal')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    document.title = teacherOnly ? 'Hồ sơ giáo viên | EduLearn' : 'Tài khoản của bạn | EduLearn'
    const controller = new AbortController()
    getProfile(controller.signal).then(data => {
      const destination = profilePathFor(data.role)
      if (pathname !== destination) {
        navigate(destination, { replace: true })
        return
      }
      setUser(data)
      setNotice(null)
    }).catch(failure => {
      if (failure.name === 'AbortError') return
      setLoadFailure(failure.status ?? 0)
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [navigate, pathname, reload, teacherOnly])

  function failure(error) {
    if (error.status === 401) { notifyAccountChanged(); navigate('/login?next=profile', { replace: true }); return }
    setNotice({ type: 'error', text: error.message })
  }

  async function saveProfile(body) {
    setBusy('profile'); setNotice(null)
    try {
      const saved = await updateProfile(body)
      setUser(saved); notifyAccountChanged()
      setNotice({ type: 'success', text: 'Đã lưu thông tin cá nhân của bạn.' })
      return saved
    } finally { setBusy('') }
  }

  async function saveAvatar(file) {
    setBusy('avatar'); setNotice(null)
    try {
      const saved = await uploadAvatar(file)
      setUser(current => ({ ...current, avatarUrl: saved.avatarUrl })); notifyAccountChanged()
      setNotice({ type: 'success', text: 'Ảnh đại diện mới đã được cập nhật.' })
    } finally { setBusy('') }
  }

  async function savePassword(body) {
    setBusy('password'); setNotice(null)
    try {
      await changePassword(body); notifyAccountChanged()
      navigate('/login?password=changed&next=profile', { replace: true })
    } finally { setBusy('') }
  }

  async function logout() {
    setBusy('logout'); setNotice(null)
    try { await logoutAccount(); notifyAccountChanged(); navigate('/login', { replace: true }) }
    catch (error) { failure(error) }
    finally { setBusy('') }
  }

  function switchSection(next) { if (busy) return; setSection(next); setNotice(null) }

  function retryProfile() {
    setLoading(true)
    setLoadFailure(null)
    setReload(value => value + 1)
  }

  return <main id="noi-dung" tabIndex={-1} className="profile-page home-container">
    <PageBack to="/" className="page-back--quiet" />
    <div className="profile-heading"><p className="home-eyebrow"><span className="eyebrow-dot" />{teacherOnly ? 'TÀI KHOẢN GIÁO VIÊN' : 'GÓC NHỎ CỦA BẠN'}</p>
      <h1>{teacherOnly ? 'Hồ sơ giáo viên' : 'Tài khoản của bạn'}<span>.</span></h1>
      <p>{teacherOnly ? 'Cập nhật thông tin liên hệ và quản lý bảo mật tài khoản của thầy cô.' : 'Quản lý thông tin cá nhân và giữ tài khoản luôn an toàn.'}</p>
    </div>
    {notice && <div className={`profile-notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>
      {notice.type === 'success' && <ProfileIcon name="check" />}<span>{notice.text}</span>
    </div>}
    {loading ? <SystemState variant="loading" title="Đang tải thông tin tài khoản…" /> : !user ?
      loadFailure === 401 ? <SystemState variant="signed-out" title="Đăng nhập để xem hồ sơ"
        actions={<Link className="ui-button ui-button--primary" to="/login?next=profile">Đăng nhập</Link>} /> :
      loadFailure === 403 ? <SystemState variant="forbidden" title="Bạn chưa có quyền xem hồ sơ này" /> :
      <SystemState variant="error" title="Chưa tải được hồ sơ của bạn" description="Bạn có thể thử tải lại thông tin."
        actions={<button type="button" className="ui-button ui-button--primary" onClick={retryProfile}>Thử tải lại</button>} /> :
      <div className="profile-layout">
        <aside className="profile-sidebar" aria-label="Tài khoản cá nhân">
          <div className="profile-identity"><AvatarEditor user={user} busy={!!busy} onSave={saveAvatar} onFailure={failure} />
            <h2>{user.fullName}</h2><span className="profile-role">{roleNames[user.role]}</span>
          </div>
          <nav className="profile-settings-nav" aria-label="Cài đặt tài khoản">
            <button type="button" aria-current={section === 'personal' ? 'page' : undefined} disabled={!!busy} onClick={() => switchSection('personal')}><ProfileIcon name="user" />{teacherOnly ? 'Thông tin liên hệ' : 'Thông tin cá nhân'}<span aria-hidden="true">›</span></button>
            <button type="button" aria-current={section === 'password' ? 'page' : undefined} disabled={!!busy} onClick={() => switchSection('password')}><ProfileIcon name="lock" />Đổi mật khẩu<span aria-hidden="true">›</span></button>
          </nav>
          <button className="profile-logout" type="button" disabled={!!busy} onClick={logout}><ProfileIcon name="logout" />{busy === 'logout' ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
          <div className="profile-sidebar-note"><img src="/math-bunny.svg" width="44" height="44" alt="" />
            <p>{teacherOnly ? 'Cùng thầy cô, hiểu từng em.' : <>Mỗi ngày một chút,<br />cùng nhau tiến bộ.</>}</p>
          </div>
        </aside>
        <section className="profile-card" aria-labelledby="profile-section-title">
          <div className="profile-card-heading"><span className="profile-section-icon"><ProfileIcon name={section === 'personal' ? 'user' : 'lock'} /></span><div>
            <h2 id="profile-section-title">{section === 'personal' ? (teacherOnly ? 'Thông tin liên hệ' : 'Thông tin cá nhân') : 'Đổi mật khẩu'}</h2>
            <p>{section === 'personal' ? (teacherOnly ? 'Họ tên, số điện thoại và địa chỉ của thầy cô.' : 'Một vài thông tin để EduLearn hiểu bạn hơn.') : 'Bảo vệ tài khoản bằng một mật khẩu riêng của bạn.'}</p>
          </div></div>
          {section === 'personal' ? <ProfileForm user={user} busy={!!busy} onSave={saveProfile} onFailure={failure} /> :
            <PasswordForm busy={!!busy} allowed={user.passwordChangeAllowed} onSave={savePassword} onFailure={failure} />}
        </section>
      </div>}
  </main>
}
