import { profilePathFor } from '../../../shared/utils/profilePath.js'

export const workspaceByRole = {
  STUDENT: { to: '/my-learning-path', label: 'Mở lộ trình của em', roleLabel: 'Học sinh' },
  TEACHER: { to: '/classrooms', label: 'Mở lớp học', roleLabel: 'Giáo viên' },
  ADMIN: { to: '/admin/accounts', label: 'Quản lý tài khoản', roleLabel: 'Quản trị viên' },
}

const destinationRoles = new Map([
  ['/my-learning-path', ['STUDENT']],
  ['/classrooms', ['TEACHER', 'ADMIN']],
  ['/academic', ['TEACHER', 'ADMIN']],
  ['/exercises/review', ['TEACHER']],
  ['/admin/accounts', ['ADMIN']],
  ['/admin', ['ADMIN']],
  ['/learning-paths', ['TEACHER']],
  ['/curriculum', ['STUDENT']],
  ['/assessments', ['STUDENT', 'TEACHER', 'ADMIN']],
])

export function loginReturnParams(params) {
  const result = new URLSearchParams()
  if (params.get('next') === 'profile') result.set('next', 'profile')
  const returnTo = params.get('returnTo')
  if (destinationRoles.has(returnTo)) result.set('returnTo', returnTo)
  return result
}

export function loginDestination(role, params) {
  if (params.get('next') === 'profile') return profilePathFor(role)
  const returnTo = params.get('returnTo')
  if (destinationRoles.get(returnTo)?.includes(role)) return returnTo
  return workspaceByRole[role]?.to || '/'
}
