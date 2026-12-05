import { useState } from 'react'
import { createUser, listDepartments, listUsers } from '../api/endpoints'
import { Banner, Field, PageHeader, QueryState } from '../components/ui'
import { ROLE_LABEL, ROLES } from '../domain'
import { useAsync, useTitle } from '../hooks/useAsync'

const EMPTY = {
  full_name: '',
  email: '',
  password: '',
  phone: '',
  position: '',
  role: 'employee',
  department_id: '',
  manager_id: '',
}

export function AdminUsersPage() {
  useTitle('Учётные записи')
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const state = useAsync(
    () => Promise.all([listDepartments(), listUsers({ page_size: 100 })]).then(([departments, users]) => ({
      departments,
      users,
    })),
    [],
  )

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setPending(true)
    try {
      await createUser({
        ...form,
        department_id: form.department_id || null,
        manager_id: form.manager_id || null,
      })
      setForm(EMPTY)
      setMessage('Сотрудник добавлен и может войти с указанным email.')
      state.reload()
    } catch (err) {
      setError(err.message || 'Не удалось создать сотрудника')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="page stack">
      <PageHeader
        title="Учётные записи"
        text="Самостоятельной регистрации нет. Нового сотрудника добавляет администратор."
      />
      {message ? <Banner kind="success">{message}</Banner> : null}
      <form className="card form-grid" onSubmit={submit}>
        {error ? <Banner kind="error">{error}</Banner> : null}
        <div className="form-row">
          <Field label="ФИО">
            <input value={form.full_name} onChange={(event) => update('full_name', event.target.value)} />
          </Field>
          <Field label="Email">
            <input
              type="email"
              value={form.email}
              autoComplete="off"
              onChange={(event) => update('email', event.target.value)}
            />
          </Field>
          <Field label="Пароль">
            <input
              type="password"
              value={form.password}
              autoComplete="new-password"
              onChange={(event) => update('password', event.target.value)}
            />
          </Field>
          <Field label="Телефон">
            <input value={form.phone} onChange={(event) => update('phone', event.target.value)} />
          </Field>
          <Field label="Должность">
            <input value={form.position} onChange={(event) => update('position', event.target.value)} />
          </Field>
          <Field label="Роль">
            <select value={form.role} onChange={(event) => update('role', event.target.value)}>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Отдел">
            <select value={form.department_id} onChange={(event) => update('department_id', event.target.value)}>
              <option value="">Без отдела</option>
              {state.data?.departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Руководитель">
            <select value={form.manager_id} onChange={(event) => update('manager_id', event.target.value)}>
              <option value="">Не назначен</option>
              {state.data?.users.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <button className="btn" type="submit" disabled={pending}>
          {pending ? 'Сохраняем…' : 'Добавить сотрудника'}
        </button>
      </form>

      <QueryState {...state}>
        {(data) => (
          <div className="card table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Сотрудник</th>
                  <th>Email</th>
                  <th>Роль</th>
                  <th>Отдел</th>
                  <th>Должность</th>
                </tr>
              </thead>
              <tbody>
                {data.users.items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.full_name}</td>
                    <td>{item.email}</td>
                    <td>{item.role_name}</td>
                    <td>{item.department_name || '—'}</td>
                    <td>{item.position || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
    </section>
  )
}
