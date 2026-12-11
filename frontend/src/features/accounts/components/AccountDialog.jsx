import { useState } from 'react'
import Field from '../../../shared/components/ui/Field'
import Modal from '../../../shared/components/ui/Modal'
import { initials, roleNames } from '../../profile/utils/profile.js'

export default function AccountDialog({ dialog, adminId, pending, onClose, onSubmit, returnFocusRef }) {
  const { kind, account } = dialog
  const editing = kind === 'edit'
  const confirming = kind === 'status'
  const locking = confirming && account.status !== 'LOCKED'
  const title = confirming ? (locking ? 'Khóa tài khoản' : 'Mở khóa tài khoản')
    : editing ? 'Chỉnh sửa tài khoản' : 'Thêm tài khoản'
  const [form, setForm] = useState(() => ({
    fullName: account?.fullName ?? '',
    email: account?.email ?? '',
    phone: account?.phone ?? '',
    role: account?.role ?? 'STUDENT',
    password: '',
  }))
  const [error, setError] = useState(null)

  function change(event) {
    const { name, value } = event.target
    setForm(previous => ({ ...previous, [name]: value }))
    if (error?.fieldErrors?.[name]) {
      setError(previous => ({ ...previous, fieldErrors: { ...previous.fieldErrors, [name]: undefined } }))
    }
  }

  async function submit(event) {
    event.preventDefault()
    setError(null)
    try {
      if (confirming) {
        await onSubmit(locking)
        return
      }
      const values = { fullName: form.fullName.trim(), email: form.email.trim(), phone: form.phone.trim() || null, role: form.role }
      if (!editing) values.password = form.password
      const fieldErrors = {}
      if (values.fullName.length < 2) fieldErrors.fullName = 'Họ và tên cần ít nhất 2 ký tự.'
      if (values.phone && !/^\+?[0-9]{9,15}$/.test(values.phone)) fieldErrors.phone = 'Nhập 9–15 chữ số, có thể bắt đầu bằng dấu +.'
      if (!editing && !form.password.trim()) fieldErrors.password = 'Mật khẩu cần ít nhất 8 ký tự và không chỉ gồm khoảng trắng.'
      if (Object.keys(fieldErrors).length) {
        setError({ message: 'Vui lòng kiểm tra các trường được đánh dấu.', fieldErrors })
        return
      }
      await onSubmit(values)
    } catch (failure) {
      setError({ message: failure.message, fieldErrors: failure.fieldErrors })
    }
  }

  const field = name => ({
    id: `account-${name}`,
    name,
    value: form[name],
    onChange: change,
    error: error?.fieldErrors?.[name],
  })

  return (
    <Modal labelledBy="account-dialog-title" initialFocus={confirming ? '[data-cancel]' : '#account-fullName'} returnFocusRef={returnFocusRef}
      pending={pending} onClose={onClose}>
      <div className="accounts-dialog-header">
        <h2 id="account-dialog-title">{title}</h2>
        <button type="button" className="ui-button ui-button--icon" onClick={onClose} disabled={pending} aria-label="Đóng">×</button>
      </div>
      <form className="accounts-dialog-form" onSubmit={submit}>
        <div className="accounts-dialog-content">
          {confirming ? (
            <div className="accounts-dialog-body">
              <div className="accounts-identity">
                <span className="accounts-avatar" aria-hidden="true">{initials(account.fullName)}</span>
                <span><strong>{account.fullName}</strong><small>{account.email}</small></span>
              </div>
              <p>{locking ? 'Tài khoản sẽ bị đăng xuất và không thể đăng nhập cho đến khi được mở khóa.'
                : 'Tài khoản sẽ trở về trạng thái trước khi khóa. Nếu còn chờ xác minh email, người dùng cần hoàn tất xác minh để đăng nhập.'}</p>
            </div>
          ) : (
            <fieldset className="accounts-dialog-body accounts-form" disabled={pending}>
              <Field label="Họ và tên" {...field('fullName')} required minLength={2} maxLength={120} autoComplete="off" />
              <Field label="Email" {...field('email')} type="email" required maxLength={190} autoComplete="off" />
              <Field label="Số điện thoại" {...field('phone')} type="tel" maxLength={16} placeholder="Không bắt buộc" autoComplete="off" />
              <Field label="Vai trò" {...field('role')} disabled={editing && account.id === adminId}>
                {Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Field>
              {!editing && <Field label="Mật khẩu ban đầu" hint="Từ 8 đến 128 ký tự." {...field('password')}
                type="password" required minLength={8} maxLength={128} autoComplete="new-password" />}
            </fieldset>
          )}
          {error && <p className="accounts-dialog-error" role="alert">{error.message}</p>}
        </div>
        <div className="accounts-dialog-footer">
          <button type="button" className="ui-button" data-cancel disabled={pending} onClick={onClose}>Hủy</button>
          <button type="submit" className={`ui-button ${locking ? 'ui-button--danger' : 'ui-button--primary'}`}
            disabled={pending} aria-busy={pending || undefined}>
            {pending ? 'Đang lưu…' : confirming ? title : editing ? 'Lưu thay đổi' : 'Tạo tài khoản'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
