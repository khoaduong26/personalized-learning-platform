import { Link, useNavigate } from 'react-router-dom'
import Icon from '../ui/Icon'
import './page-back.css'

export default function PageBack({ to, label = 'Về trang chủ', className = '' }) {
  const navigate = useNavigate()
  // BrowserRouter starts at index zero when the link is opened directly.
  const hasPreviousPage = typeof window !== 'undefined' && window.history.state?.idx > 0
  const classes = `ui-button page-back ${className}`.trim()
  const arrow = <Icon name="arrow" className="page-back-arrow" />

  if (to) return <Link className={classes} to={to}>{arrow}{label}</Link>
  if (hasPreviousPage) {
    return <button type="button" className={classes} onClick={() => navigate(-1)}>{arrow}Quay lại trang trước</button>
  }
  return <Link className={classes} to="/">{arrow}{label}</Link>
}
