import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Toast from '../ui/Toast'
import { useNotifications } from './useNotifications'
import './notification-center.css'

export default function NotificationCenter() {
  const [open, setOpen] = useState(false)
  const bell = useRef(null)
  const panelId = useId()
  const { notifications, unreadCount, connected, toast, setPanelOpen, dismissToast } = useNotifications()
  useEffect(() => () => setPanelOpen(false), [setPanelOpen])
  const toggle = () => {
    const next = !open
    setOpen(next)
    setPanelOpen(next)
  }

  return <>
    <div className="notification-center" onKeyDown={event => {
      if (event.key !== 'Escape' || !open) return
      event.stopPropagation()
      toggle()
      bell.current?.focus()
    }}>
      <button ref={bell} className="notification-bell" type="button" onClick={toggle} aria-label={`Thông báo${unreadCount ? `, ${unreadCount} chưa đọc` : ''}`} aria-expanded={open} aria-controls={open ? panelId : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>
      <span className={`notification-connection ${connected ? 'is-connected' : ''}`} title={connected ? 'Thông báo realtime đã kết nối' : 'Đang kết nối thông báo'} aria-hidden="true" />
      {open && <section id={panelId} className="notification-popover" aria-label="Thông báo">
        <header><strong>Thông báo</strong><button type="button" onClick={() => { toggle(); bell.current?.focus() }} aria-label="Đóng thông báo">×</button></header>
        {notifications.length === 0 ? <p className="notification-empty">Chưa có thông báo mới.</p> : <ul>
          {notifications.map(item => <li key={item.id}>
            <Link to={item.href || '/'} onClick={toggle}>
              <strong>{item.title}</strong><span>{item.message}</span>
              <time dateTime={item.createdAt}>{formatTime(item.createdAt)}</time>
            </Link>
          </li>)}
        </ul>}
      </section>}
    </div>
    <Toast title={toast?.title} message={toast?.message} to={toast?.href || '/'} onDismiss={dismissToast} />
  </>
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(date)
}
