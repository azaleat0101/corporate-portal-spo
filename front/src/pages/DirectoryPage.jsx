import { useState } from 'react'
import { getUser, listDepartments, listPositions, listUsers } from '../api/endpoints'
import { Loading, PageHeader, Pagination, QueryState } from '../components/ui'
import { useAsync, useTitle } from '../hooks/useAsync'

export function DirectoryPage() {
  useTitle('Сотрудники')
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [position, setPosition] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [page, setPage] = useState(1)

  const state = useAsync(
    () =>
      Promise.all([
        listDepartments(),
        listPositions(),
        listUsers({ search, department_id: departmentId, position, page, page_size: 50 }),
      ]).then(([departments, positions, users]) => ({ departments, positions, users })),
    [search, departmentId, position, page],
  )

  const detail = useAsync(() => (selectedId ? getUser(selectedId) : Promise.resolve(null)), [selectedId])

  return (
    <section className="page stack">
      <PageHeader
        title="Сотрудники"
        text="Поиск по имени и фильтры по отделу и должности. У каждого указан непосредственный руководитель."
      />
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault()
          setSearch(draft.trim())
          setPage(1)
          setSelectedId(null)
        }}
      >
        <label className="field">
          <span>Имя</span>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Например, Игорь или Козлов"
          />
        </label>
        <label className="field">
          <span>Отдел</span>
          <select
            value={departmentId}
            onChange={(event) => {
              setDepartmentId(event.target.value)
              setPage(1)
              setSelectedId(null)
            }}
          >
            <option value="">Все отделы</option>
            {state.data?.departments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Должность</span>
          <select
            value={position}
            onChange={(event) => {
              setPosition(event.target.value)
              setPage(1)
              setSelectedId(null)
            }}
          >
            <option value="">Все должности</option>
            {state.data?.positions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" type="submit">
          Найти
        </button>
      </form>

      <QueryState {...state}>
        {(data) => (
          <div className="directory-layout">
            <div className="card table-wrap">
              <p className="muted table-count">Найдено: {data.users.total}</p>
              {data.users.items.length === 0 ? (
                <div className="empty">Никого не нашли. Измените запрос или сбросьте фильтры.</div>
              ) : (
                <table className="table clickable">
                  <thead>
                    <tr>
                      <th>Сотрудник</th>
                      <th>Должность</th>
                      <th>Отдел</th>
                      <th>Телефон</th>
                      <th>Руководитель</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.users.items.map((item) => (
                      <tr
                        key={item.id}
                        className={item.id === selectedId ? 'active' : undefined}
                        tabIndex={0}
                        onClick={() => setSelectedId(item.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') setSelectedId(item.id)
                        }}
                      >
                        <td>{item.full_name}</td>
                        <td>{item.position || '—'}</td>
                        <td>{item.department_name || '—'}</td>
                        <td>{item.phone || '—'}</td>
                        <td>{item.manager_name || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <Pagination page={data.users.page} pageSize={data.users.page_size} total={data.users.total} onPage={setPage} />
            </div>
            <aside className="card detail-card stack tight">
              <h2>Карточка</h2>
              {!selectedId ? <p className="muted">Выберите сотрудника в списке.</p> : null}
              {selectedId && detail.loading && !detail.data ? <Loading /> : null}
              {selectedId && detail.error ? <p className="error-text">{detail.error.message}</p> : null}
              {detail.data?.id === selectedId ? <EmployeeCard person={detail.data} /> : null}
            </aside>
          </div>
        )}
      </QueryState>
    </section>
  )
}

function EmployeeCard({ person }) {
  return (
    <dl className="meta-list plain">
      <div>
        <dt>ФИО</dt>
        <dd>{person.full_name}</dd>
      </div>
      <div>
        <dt>Должность</dt>
        <dd>{person.position || '—'}</dd>
      </div>
      <div>
        <dt>Отдел</dt>
        <dd>{person.department_name || '—'}</dd>
      </div>
      <div>
        <dt>Email</dt>
        <dd>{person.email}</dd>
      </div>
      <div>
        <dt>Телефон</dt>
        <dd>{person.phone || '—'}</dd>
      </div>
      <div>
        <dt>Руководитель</dt>
        <dd>{person.manager_name || '—'}</dd>
      </div>
      <div>
        <dt>Роль</dt>
        <dd>{person.role_name}</dd>
      </div>
    </dl>
  )
}
