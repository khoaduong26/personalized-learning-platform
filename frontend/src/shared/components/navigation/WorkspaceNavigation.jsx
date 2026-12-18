import { Link, matchPath, useLocation } from 'react-router-dom'
import './workspace-navigation.css'

const links = [
  { to: '/', label: 'Trang chủ', end: true },
  { to: '/my-learning-path', label: 'Lộ trình của em', studentOnly: true, relatedPath: '/exercises/steps/:stepId' },
  { to: '/curriculum', label: 'Học lại chương trình', studentOnly: true },
  { to: '/classrooms', label: 'Lớp học', staffOnly: true },
  { to: '/learning-paths', label: 'Lộ trình học sinh', teacherOnly: true },
  { to: '/academic', label: 'Chương trình', staffOnly: true },
  { to: '/assessments', label: 'Kiểm tra', labels: { ADMIN: 'Ngân hàng câu hỏi', STUDENT: 'Bài kiểm tra' } },
  { to: '/exercises/review', label: 'Duyệt bài tập', teacherOnly: true },
  { to: '/admin', label: 'Tổng quan', adminOnly: true, end: true },
  { to: '/admin/accounts', label: 'Tài khoản', adminOnly: true },
]

export default function WorkspaceNavigation({ role }) {
  const isStaff = role === 'TEACHER' || role === 'ADMIN'
  const { pathname, search } = useLocation()
  const fromPath = Boolean(matchPath('/curriculum/lessons/:lessonId', pathname) &&
    /^[1-9]\d*$/.test(new URLSearchParams(search).get('stepId') || ''))
  const visibleLinks = links.filter(link => (
    (!link.staffOnly || isStaff) &&
    (!link.teacherOnly || role === 'TEACHER') &&
    (!link.adminOnly || role === 'ADMIN') &&
    (!link.studentOnly || role === 'STUDENT')
  ))

  return (
    <nav className="workspace-navigation" data-role={role} aria-label="Điều hướng khu vực học tập">
      <ul className="site-nav-links">
        {visibleLinks.map(link => {
          const match = matchPath({ path: link.to, end: Boolean(link.end) }, pathname)
          const related = (link.relatedPath && matchPath(link.relatedPath, pathname)) ||
            (link.to === '/my-learning-path' && fromPath)
          const current = (match && !(link.to === '/curriculum' && fromPath)) || related
            ? (pathname === link.to ? 'page' : 'location') : undefined
          return <li key={link.to}><Link to={link.to} aria-current={current}>{link.labels?.[role] ?? link.label}</Link></li>
        })}
      </ul>
    </nav>
  )
}
