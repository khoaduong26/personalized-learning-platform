import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { ForgotPasswordPage, LoginPage, RegistrationPage, RegistrationCompletePage } from '../../features/auth'
import { HomePage } from '../../features/home'
import AcademicPage from '../../features/academic/pages/AcademicPage'
import AcademicLessonPage from '../../features/academic/pages/AcademicLessonPage'
import AccountsPage from '../../features/accounts/pages/AccountsPage'
import AssessmentsPage from '../../features/assessments/pages/AssessmentsPage'
import AssessmentDetailPage from '../../features/assessments/pages/AssessmentDetailPage'
import AssessmentBuilderPage from '../../features/assessments/pages/AssessmentBuilderPage'
import ClassroomsPage from '../../features/classrooms/pages/ClassroomsPage'
import PublicLayout from '../layouts/PublicLayout'
import SystemPage from '../layouts/SystemPage'
import WorkspacePage from '../layouts/WorkspacePage'
import NotFoundPage from '../pages/NotFoundPage'
import ProfilePage from '../../features/profile/pages/ProfilePage'
import StudentLearningPathPage from '../../features/learningpath/pages/StudentLearningPathPage'
import StudentDashboardPage from '../../features/home/pages/StudentDashboardPage'
import TeacherDashboardPage from '../../features/home/pages/TeacherDashboardPage'
import TeacherLearningPathsPage from '../../features/learningpath/pages/TeacherLearningPathsPage'
import StudentCurriculumPage from '../../features/academic/pages/StudentCurriculumPage'
import StudentLessonPage from '../../features/academic/pages/StudentLessonPage'
import ExercisesPage from '../../features/exercises/pages/ExercisesPage'
import AdminDashboardPage from '../../features/admin/pages/AdminDashboardPage'
import { NotificationProvider } from '../../shared/components/notifications/NotificationContext'

function LoginRoute() {
  const [params] = useSearchParams()
  // Keep links from the previous registration flow working.
  return params.get('registered') === '1'
    ? <Navigate to="/register/complete" replace />
    : <LoginPage />
}

export default function AppRoutes() {
  return (
    <NotificationProvider><Routes>
      <Route path="classrooms" element={<ClassroomsPage SystemPage={SystemPage} />} />
      <Route path="admin" element={<AdminDashboardPage SystemPage={SystemPage} />} />
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="profile" element={<ProfilePage key="profile" />} />
        <Route path="profile/teacher" element={<ProfilePage key="teacher-profile" teacherOnly />} />
        <Route path="profile/student" element={<ProfilePage key="student-profile" />} />
        <Route path="teacher/profile" element={<Navigate to="/profile/teacher" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="register" element={<RegistrationPage />} />
      <Route path="register/complete" element={<RegistrationCompletePage />} />
      <Route path="login" element={<LoginRoute />} />
      <Route path="forgot-password" element={<ForgotPasswordPage />} />
      <Route path="academic" element={<AcademicPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="academic/lessons/:lessonId" element={<AcademicLessonPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="admin/accounts" element={<AccountsPage SystemPage={SystemPage} />} />
      <Route path="assessments" element={<AssessmentsPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="assessments/new" element={<AssessmentBuilderPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="assessments/:assessmentId" element={<AssessmentDetailPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="my-learning-path" element={<StudentLearningPathPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="student-dashboard" element={<StudentDashboardPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="teacher-dashboard" element={<TeacherDashboardPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="learning-paths" element={<TeacherLearningPathsPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="curriculum" element={<StudentCurriculumPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="curriculum/lessons/:lessonId" element={<StudentLessonPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="exercises/review" element={<ExercisesPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
      <Route path="exercises/steps/:stepId" element={<ExercisesPage WorkspacePage={WorkspacePage} SystemPage={SystemPage} />} />
    </Routes></NotificationProvider>
  )
}
