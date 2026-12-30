import { profilePathFor } from '../../../shared/utils/profilePath.js'

export const workspaceByRole = {
  STUDENT: { to: '/student-dashboard', label: 'Mở trang tổng quan', roleLabel: 'Học sinh' },
  TEACHER: { to: '/teacher-dashboard', label: 'Mở tổng quan giáo viên', roleLabel: 'Giáo viên' },
  ADMIN: { to: '/admin/accounts', label: 'Quản lý tài khoản', roleLabel: 'Quản trị viên' },
}

const destinationRoles = new Map([
  ['/teacher-dashboard', ['TEACHER']],
  ['/student-dashboard', ['STUDENT']],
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

function rolesForDestination(value) {
  if (destinationRoles.has(value)) return destinationRoles.get(value)
  if (typeof value !== 'string' || value.length > 200) return undefined
  if (/^\/exercises\/steps\/[1-9]\d*$/.test(value)) return ['STUDENT']
  const lesson = value.match(/^\/curriculum\/lessons\/[1-9]\d*(?:\?([^#]+))?$/)
  if (!lesson) return undefined
  if (lesson[1]) {
    const params = new URLSearchParams(lesson[1])
    for (const [key, id] of params) {
      if (!['stepId', 'classroom', 'program'].includes(key) || !/^[1-9]\d*$/.test(id) || params.getAll(key).length !== 1) return undefined
    }
    if (!/^(?:[a-zA-Z]+=[1-9]\d*)(?:&[a-zA-Z]+=[1-9]\d*)*$/.test(lesson[1])) return undefined
  }
  return ['STUDENT']
}

export function loginReturnParams(params) {
  const result = new URLSearchParams()
  if (params.get('next') === 'profile') result.set('next', 'profile')
  const returnTo = params.get('returnTo')
  if (rolesForDestination(returnTo)) result.set('returnTo', returnTo)
  return result
}

export function loginDestination(role, params) {
  if (params.get('next') === 'profile') return profilePathFor(role)
  const returnTo = params.get('returnTo')
  if (rolesForDestination(returnTo)?.includes(role)) return returnTo
  return workspaceByRole[role]?.to || '/'
}
