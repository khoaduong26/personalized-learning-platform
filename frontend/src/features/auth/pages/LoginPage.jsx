import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import RegistrationField from '../components/RegistrationField'
import { getCurrentUser, getRegistrationOptions, loginAccount, logoutAccount } from '../services/authApi'
import { notifyAccountChanged } from '../../../shared/services/accountEvents'
import { profilePathFor } from '../../../shared/utils/profilePath'
import { isMockMode } from '../../../shared/services/mockMode.js'
import { loginDestination, loginReturnParams, workspaceByRole } from '../utils/loginDestination'
import '../styles/login.css'

const demoAccounts = [
  { email: 'teacher.demo@example.test', label: 'Vào với vai trò giáo viên' },
  { email: 'student.binh@example.test', label: 'Vào với vai trò học sinh' },
  { email: 'admin.demo@example.test', label: 'Vào với vai trò quản trị viên' },
]
const googleReturnKey = 'edulearn.login.google.return'
const googleErrors = new Map([
  ['not-registered', 'Tài khoản Google này chưa đăng ký với EduLearn. Bạn có thể đăng ký tài khoản bên dưới.'],
  ['locked', 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.'],
  ['error', 'Chưa đăng nhập được bằng Google. Vui lòng thử lại.'],
])

export default function LoginPage() {
  const [params] = useSearchParams()
  const googleResult = params.get('google')
  const passwordChanged = params.get('password') === 'changed'
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [form, setForm] = useState({ email: '', password: '', rememberMe: false })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [fields, setFields] = useState({})
  const [googleEnabled, setGoogleEnabled] = useState(null)
  const [googleDismissed, setGoogleDismissed] = useState(false)

  useEffect(() => {
    document.title = 'Đăng nhập | EduLearn'
    const controller = new AbortController()
    if (googleErrors.has(googleResult)) window.sessionStorage.removeItem(googleReturnKey)
    getCurrentUser(controller.signal).then(account => {
      if (controller.signal.aborted) return
      if (googleResult === 'success' && account) {
        const returnParams = new URLSearchParams(window.sessionStorage.getItem(googleReturnKey) || '')
        window.sessionStorage.removeItem(googleReturnKey)
        notifyAccountChanged()
        navigate(loginDestination(account.role, returnParams), { replace: true })
        return
      }
      setUser(account)
    }).catch(failure => {
      if (controller.signal.aborted) return
      if (googleResult === 'success') {
        window.sessionStorage.removeItem(googleReturnKey)
        setError('Chưa mở được phiên đăng nhập Google. Bạn hãy đăng nhập lại.')
      } else if (failure.status !== 401) {
        setError(failure.message)
      }
    }).finally(() => { if (!controller.signal.aborted) setChecking(false) })
    getRegistrationOptions(controller.signal).then(data => {
      if (!controller.signal.aborted) setGoogleEnabled(Boolean(data?.googleEnabled))
    }).catch(() => { if (!controller.signal.aborted) setGoogleEnabled(false) })
    return () => controller.abort()
  }, [googleResult, navigate])

  function update(event) {
    const { name, value, type, checked } = event.target
    setForm(current => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
    setFields(current => ({ ...current, [name]: undefined }))
  }

  async function signIn(credentials) {
    if (busy || checking) return
    setBusy(true)
    setError('')
    setCode('')
    setFields({})
    setGoogleDismissed(true)
    try {
      const signedIn = await loginAccount(credentials)
      notifyAccountChanged()
      navigate(loginDestination(signedIn.role, params), { replace: true })
    } catch (failure) {
      setError(failure.message)
      setCode(failure.code)
      setFields(failure.fieldErrors || {})
    } finally {
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    void signIn({ ...form, email: form.email.trim() })
  }

  function startGoogleLogin() {
    window.sessionStorage.setItem(googleReturnKey, loginReturnParams(params).toString())
    window.location.assign(`/api/auth/google-login?rememberMe=${form.rememberMe}`)
  }

  async function logout() {
    setBusy(true)
    setError('')
    try {
      await logoutAccount()
      setUser(null)
      setGoogleDismissed(true)
      notifyAccountChanged()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  const displayedError = error || (!googleDismissed && googleErrors.get(googleResult))
  const workspace = workspaceByRole[user?.role]
  const destination = user ? loginDestination(user.role, params) : null

  return (
    <AuthLayout login>
      <h1 id="auth-title">{user ? `Xin chào, ${user.fullName}!` : 'Đăng nhập'}</h1>
      {displayedError && <p className="registration-notice error" role="alert">{displayedError}</p>}
      {!user && passwordChanged && <p className="registration-notice success" role="status">Đổi mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.</p>}
      {user ? <>
        {workspace && <p className="registration-description">Bạn đang dùng tài khoản {workspace.roleLabel.toLowerCase()}.</p>}
        <p className="registration-email">{user.email}</p>
        <Link className="ui-button ui-button--primary" to={destination}>
          {destination === workspace?.to ? workspace.label : 'Tiếp tục'}
        </Link>
        <div className="login-account-actions">
          <Link className="login-link" to={profilePathFor(user.role)}>Tài khoản của tôi</Link>
          <button className="login-link" type="button" disabled={busy} onClick={logout}>{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
        </div>
      </> : <>
        <p className="registration-description">Dùng email đã đăng ký để vào EduLearn.</p>
        {checking && <p role="status" className="registration-hint">Đang kiểm tra phiên đăng nhập…</p>}
        <form className="login-form" onSubmit={submit}>
          <fieldset disabled={busy || checking}>
            <RegistrationField id="login-email" label="Email" name="email" type="email" autoComplete="username" maxLength={190}
              value={form.email} onChange={update} error={fields.email} />
            <RegistrationField id="login-password" label="Mật khẩu" name="password" type={showPassword ? 'text' : 'password'}
              autoComplete="current-password" maxLength={128} value={form.password} onChange={update} error={fields.password}
              action={<button className="login-password-toggle" type="button" aria-controls="login-password"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShowPassword(value => !value)}>
                {showPassword ? 'Ẩn' : 'Hiện'}
              </button>} />
            <div className="login-options">
              <label className="login-remember"><input type="checkbox" name="rememberMe" checked={form.rememberMe} onChange={update} /> Ghi nhớ 30 ngày</label>
              <Link className="login-link" to="/forgot-password">Quên mật khẩu?</Link>
            </div>
            <button className="ui-button ui-button--primary" type="submit" aria-busy={busy || undefined}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
          </fieldset>
        </form>
        {code === 'EMAIL_NOT_VERIFIED' && <Link className="registration-text-link" to="/register">Xác minh email hoặc gửi lại mã OTP</Link>}
        <div className="registration-divider" aria-hidden="true"><span>hoặc</span></div>
        <button className="ui-button" type="button" disabled={busy || checking || !googleEnabled}
          aria-describedby={googleEnabled === false ? 'login-google-hint' : undefined}
          onClick={startGoogleLogin}>Đăng nhập với Google</button>
        {googleEnabled === false && <p className="registration-hint login-google-hint" id="login-google-hint">Đăng nhập Google chưa khả dụng.</p>}
        <p className="registration-signin">Chưa có tài khoản? <Link to="/register">Đăng ký tài khoản</Link></p>
        {isMockMode() && <details className="mock-login-panel">
          <summary>Tài khoản demo</summary>
          <div className="login-demo-actions">
            {demoAccounts.map(account => <button key={account.email} type="button" className="ui-button" disabled={busy || checking}
              onClick={() => signIn({ email: account.email, password: 'mock', rememberMe: false })}>{account.label}</button>)}
          </div>
        </details>}
      </>}
    </AuthLayout>
  )
}
