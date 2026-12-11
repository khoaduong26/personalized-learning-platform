import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Toast from '../../../shared/components/ui/Toast'
import SystemState from '../../../shared/components/ui/SystemState'
import HomeHeader from '../../home/components/HomeHeader'
import PageBack from '../../../shared/components/navigation/PageBack'
import { getCurrentUser } from '../../auth/services/authApi.js'
import { initials, roleNames } from '../../profile/utils/profile.js'
import AccountDialog from '../components/AccountDialog.jsx'
import { createAccount, listAccounts, setAccountLocked, updateAccount } from '../services/accountApi.js'
import '../styles/accounts.css'

const statuses = { ACTIVE: 'Hoạt động', LOCKED: 'Đã khóa', PENDING_OTP: 'Chờ xác minh' }
const statusTones = { ACTIVE: 'success', LOCKED: 'danger', PENDING_OTP: 'warning' }
const defaultFilters = { keyword: '', role: '', status: '', page: 0 }
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' })

export default function AccountsPage({ SystemPage }) {
  const [params] = useSearchParams()
  const [session, setSession] = useState({ state: 'loading' })
  const [sessionRevision, setSessionRevision] = useState(0)
  const [keyword, setKeyword] = useState('')
  const [filters, setFilters] = useState(() => ({
    ...defaultFilters,
    role: Object.hasOwn(roleNames, params.get('role')) ? params.get('role') : '',
    status: Object.hasOwn(statuses, params.get('status')) ? params.get('status') : '',
  }))
  const [listRevision, setListRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const accountsListHeading = useRef(null)
  const allowed = session.state === 'allowed'
  const listKey = JSON.stringify([filters, listRevision])
  const current = result?.key === listKey ? result : null

  useEffect(() => {
    document.title = 'Quản lý tài khoản · EduLearn'
    const controller = new AbortController()
    getCurrentUser(controller.signal).then(user => {
      if (!controller.signal.aborted) setSession({ state: user?.role === 'ADMIN' ? 'allowed' : 'forbidden', user })
    }).catch(error => {
      if (!controller.signal.aborted) setSession({
        state: error.status === 401 ? 'signed-out' : error.status === 403 ? 'forbidden' : 'error',
        message: error.message,
      })
    })
    return () => controller.abort()
  }, [sessionRevision])

  useEffect(() => {
    if (!allowed) return
    const controller = new AbortController()
    listAccounts(filters, controller.signal).then(data => {
      if (controller.signal.aborted) return
      const lastPage = Math.max(0, data.totalPages - 1)
      if (filters.page > lastPage) setFilters(previous => ({ ...previous, page: lastPage }))
      else setResult({ key: listKey, data })
    }).catch(error => {
      if (controller.signal.aborted) return
      if (error.status === 401 || error.status === 403) {
        setSession({ state: error.status === 401 ? 'signed-out' : 'forbidden' })
      } else setResult({ key: listKey, error: error.message })
    })
    return () => controller.abort()
  }, [allowed, filters, listKey])

  function search(event) {
    event.preventDefault()
    setFilters(previous => ({ ...previous, keyword: keyword.trim(), page: 0 }))
  }

  async function save(value) {
    setPending(true)
    setNotice('')
    try {
      if (dialog.kind === 'create') {
        await createAccount(value)
        setNotice('Đã tạo tài khoản.')
        setFilters(previous => ({ ...previous, page: 0 }))
      } else if (dialog.kind === 'edit') {
        await updateAccount(dialog.account.id, value)
        setNotice('Đã cập nhật tài khoản.')
      } else {
        await setAccountLocked(dialog.account.id, value)
        setNotice(value ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.')
      }
      setDialog(null)
      setListRevision(previous => previous + 1)
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        setDialog(null)
        setSession({ state: error.status === 401 ? 'signed-out' : 'forbidden' })
      } else throw error
    } finally {
      setPending(false)
    }
  }

  if (!allowed) {
    const messages = {
      loading: ['Đang kiểm tra phiên đăng nhập…'],
      'signed-out': ['Đăng nhập để quản lý tài khoản', 'Dùng tài khoản quản trị viên để tiếp tục.'],
      forbidden: ['Trang dành cho quản trị viên', 'Tài khoản hiện tại không có quyền quản lý người dùng.'],
      error: ['Chưa kết nối được', 'Hãy thử tải lại để mở trang quản lý tài khoản.'],
    }
    const [title, description] = messages[session.state]
    return <SystemPage variant={session.state} title={title} description={description}
      returnTo={session.state === 'signed-out' ? '/admin/accounts' : undefined}
      retry={session.state === 'error' ? () => {
        setSession({ state: 'loading' })
        setSessionRevision(value => value + 1)
      } : undefined}>
      {notice && <p role="status">{notice}</p>}
    </SystemPage>
  }

  const admin = session.user
  const data = current?.data
  const filtered = Boolean(filters.keyword || filters.role || filters.status)
  const goToPage = page => setFilters(previous => ({ ...previous, page }))
  const resetFilters = () => { setKeyword(''); setFilters(defaultFilters) }
  return (
    <div className="accounts-shell">
      <HomeHeader user={admin} onLogout={() => setSession({ state: 'signed-out' })} />

      <main id="noi-dung" tabIndex={-1} className="accounts-content">
        <PageBack to="/admin" label="Về tổng quan quản trị" className="page-back--quiet page-back--content" />
        <div className="accounts-heading">
          <div>
            <h1>Quản lý tài khoản</h1>
            <p>Cập nhật thông tin người dùng, phân quyền và quản lý trạng thái đăng nhập.</p>
          </div>
          <button type="button" className="ui-button ui-button--primary" onClick={() => setDialog({ kind: 'create' })}>
            <span aria-hidden="true">＋</span> Thêm tài khoản
          </button>
        </div>

        <Toast title={notice} tone="success" placement="bottom" onDismiss={() => setNotice('')} />

        <section className="ui-card accounts-panel" aria-labelledby="accounts-list-title" aria-busy={!current}>
          <div className="accounts-panel-head">
            <h2 id="accounts-list-title" ref={accountsListHeading} tabIndex={-1}>Danh sách tài khoản</h2>
            {data && <span className="ui-badge">{data.totalElements.toLocaleString('vi-VN')} tài khoản</span>}
          </div>
          <div className="accounts-toolbar">
            <form className="accounts-search" onSubmit={search} role="search">
              <label className="accounts-sr-only" htmlFor="accounts-keyword">Tìm theo họ và tên hoặc email</label>
              <input className="ui-control" id="accounts-keyword" type="search" placeholder="Tên hoặc email" maxLength={190}
                value={keyword} onChange={event => setKeyword(event.target.value)} />
              <button type="submit" className="ui-button">Tìm</button>
            </form>
            <div className="accounts-filters">
              <select className="ui-control accounts-filter" aria-label="Lọc theo vai trò" value={filters.role}
                data-filtered={filters.role ? '' : undefined}
                onChange={event => setFilters(previous => ({ ...previous, role: event.target.value, page: 0 }))}>
                <option value="">Mọi vai trò</option>
                {Object.entries(roleNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <select className="ui-control accounts-filter accounts-filter--status" aria-label="Lọc theo trạng thái" value={filters.status}
                data-filtered={filters.status ? '' : undefined}
                onChange={event => setFilters(previous => ({ ...previous, status: event.target.value, page: 0 }))}>
                <option value="">Mọi trạng thái</option>
                {Object.entries(statuses).map(([value, label]) => (
                  <option key={value} value={value} data-tone={statusTones[value]}>{label}</option>
                ))}
              </select>
              {filtered && <button type="button" className="accounts-reset"
                onClick={resetFilters}>Xóa bộ lọc</button>}
            </div>
          </div>

          {!current && <div className="accounts-state"><SystemState variant="loading" title="Đang tải danh sách tài khoản…" /></div>}
          {current?.error && <div className="accounts-state">
            <SystemState variant="error" title="Chưa tải được danh sách tài khoản" description="Hãy thử tải lại để cập nhật danh sách."
              actions={<button type="button" className="ui-button ui-button--primary" onClick={() => setListRevision(value => value + 1)}>Thử tải lại</button>} />
          </div>}
          {data && data.items.length === 0 && <div className="accounts-state">
            <SystemState variant="empty" title={filtered ? 'Không tìm thấy tài khoản phù hợp' : 'Chưa có tài khoản'}
              description={filtered ? 'Thử tìm theo tên khác hoặc xóa bộ lọc để xem toàn bộ danh sách.' : 'Bạn có thể tạo tài khoản đầu tiên từ nút bên dưới.'}
              actions={filtered
                ? <button type="button" className="ui-button" onClick={resetFilters}>Xóa bộ lọc</button>
                : <button type="button" className="ui-button ui-button--primary" onClick={() => setDialog({ kind: 'create' })}>Thêm tài khoản</button>} />
          </div>}
          {data && data.items.length > 0 && <>
            <div className="ui-table-region" tabIndex={0} role="region" aria-label="Bảng tài khoản">
              <table className="ui-table accounts-table" role="table">
                <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Người dùng</th><th scope="col" role="columnheader">Vai trò</th><th scope="col" role="columnheader">Trạng thái</th>
                  <th scope="col" role="columnheader">Ngày tạo</th><th scope="col" role="columnheader">Thao tác</th></tr></thead>
                <tbody role="rowgroup">
                  {data.items.map(account => {
                    const ownAccount = account.id === admin.id
                    const locked = account.status === 'LOCKED'
                    return <tr key={account.id} role="row">
                      <th scope="row" role="rowheader">
                        <div className="accounts-identity">
                          <span className={`accounts-avatar accounts-role-${account.role.toLowerCase()}`} aria-hidden="true">{initials(account.fullName)}</span>
                          <span><strong>{account.fullName}{ownAccount && <span className="accounts-own">Bạn</span>}</strong><small>{account.email}</small></span>
                        </div>
                      </th>
                      <td role="cell"><span className={`accounts-role accounts-role-${account.role.toLowerCase()}`}>{roleNames[account.role]}</span></td>
                      <td role="cell" className="accounts-status-cell"><span className="ui-badge" data-tone={statusTones[account.status]}>{statuses[account.status]}</span></td>
                      <td role="cell" className="accounts-date"><span aria-hidden="true">Ngày tạo</span>{account.createdAt ? dateFormat.format(new Date(account.createdAt)) : 'Chưa ghi nhận'}</td>
                      <td role="cell"><div className="accounts-row-actions">
                        <button type="button" onClick={() => setDialog({ kind: 'edit', account })} aria-label={`Sửa tài khoản ${account.fullName}`}>Chỉnh sửa</button>
                        {!ownAccount && <button type="button" className={locked ? '' : 'accounts-lock'} onClick={() => setDialog({ kind: 'status', account })}
                          aria-label={`${locked ? 'Mở khóa' : 'Khóa'} tài khoản ${account.fullName}`}>{locked ? 'Mở khóa' : 'Khóa'}</button>}
                      </div></td>
                    </tr>
                  })}
                </tbody>
              </table>
            </div>
            <div className="accounts-pagination">
              <span>{data.page * data.size + 1}–{data.page * data.size + data.items.length} / {data.totalElements.toLocaleString('vi-VN')} tài khoản</span>
              {data.totalPages > 1 && <nav aria-label="Phân trang danh sách tài khoản">
                <button type="button" className="ui-button" disabled={data.page === 0} onClick={() => goToPage(data.page - 1)}>Trang trước</button>
                <span>Trang {data.page + 1}/{data.totalPages}</span>
                <button type="button" className="ui-button" disabled={data.page + 1 === data.totalPages} onClick={() => goToPage(data.page + 1)}>Trang sau</button>
              </nav>}
            </div>
          </>}
        </section>
      </main>
      {dialog && <AccountDialog dialog={dialog} adminId={admin.id} pending={pending} returnFocusRef={accountsListHeading}
        onClose={() => setDialog(null)} onSubmit={save} />}
    </div>
  )
}
