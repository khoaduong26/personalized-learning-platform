import { Link } from 'react-router-dom'
import './brand-link.css'

export default function BrandLink({ onClick }) {
  return (
    <Link className="home-brand brand-link" to="/" aria-label="EduLearn — Trang chủ" onClick={onClick}>
      <span className="brand-link-mark" aria-hidden="true">
        <span>+</span>
        <span>=</span>
      </span>
      EduLearn
    </Link>
  )
}
