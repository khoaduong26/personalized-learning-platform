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
  if (isStaff) {
    const home = role === 'TEACHER' ? '/teacher-dashboard' : '/'
    const groups = role === 'TEACHER' ? [
      { label: 'Lớp và học sinh', items: [['/classrooms', 'Lớp học'], ['/learning-paths', 'Lộ trình học sinh']] },
      { label: 'Nội dung và đánh giá', items: [['/academic', 'Chương trình'], ['/assessments', 'Kiểm tra'], ['/exercises/review', 'Duyệt bài tập']] },
    ] : [
      { label: 'Quản lý', items: [['/admin', 'Tổng quan'], ['/admin/accounts', 'Tài khoản'], ['/classrooms', 'Lớp học']] },
      { label: 'Nội dung', items: [['/academic', 'Chương trình'], ['/assessments', 'Ngân hàng câu hỏi']] },
    ]
    return <nav className="workspace-navigation" data-role={role} aria-label="Điều hướng khu vực làm việc">
      <ul className="site-nav-links">
        <li><Link to={home} aria-current={pathname === home ? 'page' : undefined}>Trang chủ</Link></li>
        {groups.map(group => <li key={group.label}><details key={pathname} className="workspace-nav-group">
          <summary data-current={group.items.some(([to]) => Boolean(matchPath({ path: to, end: to === '/admin' }, pathname))) || undefined}>
            {group.label}
            <svg className="workspace-nav-chevron" aria-hidden="true" viewBox="0 0 16 16" fill="none">
              <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </summary>
          <div>{group.items.map(([to, label]) => <Link key={to} to={to}
            aria-current={matchPath({ path: to, end: to === '/admin' }, pathname) ? (pathname === to ? 'page' : 'location') : undefined}
            onClick={event => event.currentTarget.closest('details')?.removeAttribute('open')}>{label}</Link>)}</div>
        </details></li>)}
      </ul>
    </nav>
  }

  return (
    <nav className="workspace-navigation" data-role={role} aria-label="Điều hướng khu vực học tập">
      <ul className="site-nav-links">
        {visibleLinks.map(link => {
          const to = role === 'STUDENT' && link.to === '/' ? '/student-dashboard' : link.to
          const match = matchPath({ path: to, end: Boolean(link.end) }, pathname)
          const related = (link.relatedPath && matchPath(link.relatedPath, pathname)) ||
            (link.to === '/my-learning-path' && fromPath)
          const current = (match && !(link.to === '/curriculum' && fromPath)) || related
            ? (pathname === to ? 'page' : 'location') : undefined
          return <li key={link.to}><Link to={to} aria-current={current}>{link.labels?.[role] ?? link.label}</Link></li>
        })}
      </ul>
    </nav>
  )
}
