import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { Layout } from './components/Layout'
import { Loading } from './components/ui'
import { canApproveRequests, isAdmin } from './domain'
import { AdminUsersPage } from './pages/AdminUsersPage'
import { ApprovalsPage } from './pages/ApprovalsPage'
import { DirectoryPage } from './pages/DirectoryPage'
import { LoginPage } from './pages/LoginPage'
import { NewsDetailPage } from './pages/NewsDetailPage'
import { NewsPage } from './pages/NewsPage'
import { ProfilePage } from './pages/ProfilePage'
import { RequestsPage } from './pages/RequestsPage'

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<NewsPage />} />
        <Route path="news/:id" element={<NewsDetailPage />} />
        <Route path="directory" element={<DirectoryPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="requests" element={<RequestsPage />} />
        <Route
          path="approvals"
          element={
            <RequireRole check={canApproveRequests}>
              <ApprovalsPage />
            </RequireRole>
          }
        />
        <Route
          path="admin/users"
          element={
            <RequireRole check={isAdmin}>
              <AdminUsersPage />
            </RequireRole>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

function GuestOnly({ children }) {
  const { user, ready } = useAuth()
  if (!ready) return <Loading screen label="Открываем портал…" />
  if (user) return <Navigate to="/" replace />
  return children
}

function RequireAuth({ children }) {
  const { user, ready } = useAuth()
  if (!ready) return <Loading screen label="Открываем портал…" />
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireRole({ check, children }) {
  const { user } = useAuth()
  if (!check(user)) {
    return (
      <section className="page stack">
        <h1>Недостаточно прав</h1>
        <p className="lede">Этот раздел недоступен для вашей роли. Сервер на такой запрос отвечает кодом 403.</p>
      </section>
    )
  }
  return children
}

function NotFound() {
  return (
    <section className="page stack">
      <h1>Страница не найдена</h1>
      <p className="lede">Проверьте адрес или вернитесь к ленте новостей.</p>
    </section>
  )
}
