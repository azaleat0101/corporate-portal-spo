import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { isMock, resetDemoData } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { canApproveRequests, isAdmin } from '../domain'

export function Layout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const newsActive = location.pathname === '/' || location.pathname.startsWith('/news')

  function reset() {
    resetDemoData()
    window.location.assign('/')
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand-row">
          <span className="mark" aria-hidden="true">
            П
          </span>
          <div className="brand-text">
            <strong>Портал</strong>
            <span>Корпоративная система</span>
          </div>
        </div>
        <nav>
          <NavLink to="/" end className={() => (newsActive ? 'nav-link active' : 'nav-link')}>
            Новости
          </NavLink>
          <NavLink to="/directory" className={navClass}>
            Сотрудники
          </NavLink>
          <NavLink to="/profile" className={navClass}>
            Мой профиль
          </NavLink>
          <NavLink to="/requests" className={navClass}>
            Заявки
          </NavLink>
          {canApproveRequests(user) ? (
            <NavLink to="/approvals" className={navClass}>
              Согласование
            </NavLink>
          ) : null}
          {isAdmin(user) ? (
            <NavLink to="/admin/users" className={navClass}>
              Учётные записи
            </NavLink>
          ) : null}
        </nav>
        <div className="side-user">
          <strong>{user.full_name}</strong>
          <span>{user.role_name}</span>
          {isMock ? <p className="mock-note">Демо-режим: сервер не используется</p> : null}
        </div>
        <div className="side-actions">
          {isMock ? (
            <button type="button" className="text-btn" onClick={reset}>
              Сбросить демо-данные
            </button>
          ) : null}
          <button type="button" className="btn ghost" onClick={logout}>
            Выйти
          </button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}

function navClass({ isActive }) {
  return isActive ? 'nav-link active' : 'nav-link'
}
