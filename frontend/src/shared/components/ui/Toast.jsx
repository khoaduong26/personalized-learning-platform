import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import Icon from './Icon'

export default function Toast({ title, message, to, tone, placement, onDismiss }) {
  if (typeof document === 'undefined') return null
  const content = <><strong>{title}</strong>{message && <span>{message}</span>}</>

  return createPortal(
    <>
      <span className="sr-only" role="status">{title && [title, message].filter(Boolean).join(' ')}</span>
      {title && (
        <div className="ui-toast" data-tone={tone} data-placement={placement}>
          {tone === 'success' && <span className="ui-toast-icon"><Icon name="check" /></span>}
          {to ? <Link className="ui-toast-copy" to={to} onClick={onDismiss}>{content}</Link>
            : <div className="ui-toast-copy">{content}</div>}
          <button className="ui-button ui-button--icon" type="button" onClick={onDismiss} aria-label="Đóng thông báo">×</button>
        </div>
      )}
    </>,
    document.body,
  )
}
