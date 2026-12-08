import { Link } from 'react-router-dom'
import './brand-link.css'

export default function BrandLink({ onClick }) {
  return (
    <Link className="home-brand brand-link" to="/" aria-label="EduLearn — Trang chủ" onClick={onClick}>
      <img className="brand-link-mark" src={`${import.meta.env.BASE_URL}icons/edulearn.svg`} width="36" height="36" alt="" />
      EduLearn
    </Link>
  )
}
