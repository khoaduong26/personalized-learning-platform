import { httpRequest } from '../../../shared/services/httpClient'

const classroomQuery = classroomId => classroomId ? `?classroomId=${encodeURIComponent(classroomId)}` : ''
export const getMasteryProfile = (studentId, classroomId) => httpRequest(`/api/students/${studentId}/mastery${classroomQuery(classroomId)}`)
export const getStudentErrors = (studentId, classroomId) => httpRequest(`/api/students/${studentId}/mastery/errors${classroomQuery(classroomId)}`)
export const getKnowledgeGaps = (studentId, classroomId) => httpRequest(`/api/students/${studentId}/mastery/gaps${classroomQuery(classroomId)}`)
export const getMasteryHistory = masteryId => httpRequest(`/api/mastery/${masteryId}/history`)
export const getClassroomMasteryDashboard = classroomId => httpRequest(`/api/mastery/classrooms/${classroomId}/dashboard`)
