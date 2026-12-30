import { Link } from 'react-router-dom'
import Icon from '../ui/Icon'
import './page-back.css'

export default function PageBack({ to = '/', label = 'Về trang chủ', className = '' }) {
  const classes = `ui-button page-back ${className}`.trim()
  const arrow = <Icon name="arrow" className="page-back-arrow" />
  return <Link className={classes} to={to} replace>{arrow}{label}</Link>
}
