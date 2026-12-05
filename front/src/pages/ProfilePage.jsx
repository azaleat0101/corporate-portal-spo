import { Link } from 'react-router-dom'
import { myRequests } from '../api/endpoints'
import { useAuth } from '../auth/AuthContext'
import { RequestCard } from '../components/RequestCard'
import { PageHeader, QueryState } from '../components/ui'
import { useAsync, useTitle } from '../hooks/useAsync'

export function ProfilePage() {
  useTitle('Мой профиль')
  const { refreshUser } = useAuth()
  const state = useAsync(async () => {
    const profile = await refreshUser()
    const requests = await myRequests()
    return {
      profile,
      requests: requests.filter((item) => item.type === 'profile_change'),
    }
  }, [])

  return (
    <section className="page stack">
      <PageHeader
        title="Мой профиль"
        text="Данные нельзя править напрямую. Любое изменение уходит заявкой непосредственному руководителю."
      >
        <Link className="btn" to="/requests?tab=profile">
          Запросить изменение
        </Link>
      </PageHeader>
      <QueryState {...state}>
        {({ profile, requests }) => (
          <>
            <section className="card">
              <dl className="profile-grid">
                <div>
                  <dt>ФИО</dt>
                  <dd>{profile.full_name}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{profile.email}</dd>
                </div>
                <div>
                  <dt>Телефон</dt>
                  <dd>{profile.phone || '—'}</dd>
                </div>
                <div>
                  <dt>Отдел</dt>
                  <dd>{profile.department_name || '—'}</dd>
                </div>
                <div>
                  <dt>Должность</dt>
                  <dd>{profile.position || '—'}</dd>
                </div>
                <div>
                  <dt>Руководитель</dt>
                  <dd>{profile.manager_name || '—'}</dd>
                </div>
                <div>
                  <dt>Роль</dt>
                  <dd>{profile.role_name}</dd>
                </div>
              </dl>
            </section>
            <section className="stack">
              <h2>Заявки на изменение данных</h2>
              {requests.length === 0 ? (
                <div className="empty">Таких заявок ещё не было.</div>
              ) : (
                requests.map((item) => <RequestCard key={item.id} request={item} />)
              )}
            </section>
          </>
        )}
      </QueryState>
    </section>
  )
}
