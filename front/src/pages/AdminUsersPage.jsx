import { useState } from 'react'
import { createUser, listAdminUsers, listDepartments, listUsers, updateUser } from '../api/endpoints'
import { isMock } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Banner, Field, PageHeader, QueryState } from '../components/ui'
import { ROLE_LABEL, ROLES } from '../domain'
import { useAsync, useTitle } from '../hooks/useAsync'
import { DepartmentAdmin } from './DepartmentAdmin'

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
  const { user, refreshUser } = useAuth()
  const [form, setForm] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const state = useAsync(
    () => Promise.all([listDepartments(), isMock ? listUsers({ page_size: 100 }).then((data) => data.items) : listAdminUsers()]).then(([departments, users]) => ({
      departments,
      users,
    })),
    [],
  )

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function edit(item) {
    setEditing(item.id)
    setError('')
    setMessage('')
    setForm(Object.fromEntries(Object.keys(EMPTY).map((field) => [field, item[field] ?? ''])))
    setForm((previous) => ({ ...previous, is_active: item.is_active }))
  }

  function reset() {
    setEditing(null)
    setForm(EMPTY)
  }

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setError('')
    setMessage('')
    setPending(true)
    try {
      const { password, ...fields } = form
      const body = {
        ...fields,
        department_id: form.department_id || null,
        manager_id: form.manager_id || null,
      }
      if (editing) await updateUser(editing, body)
      else await createUser({ ...body, password })
      if (editing === user.id) refreshUser().catch(() => {})
      setMessage(editing ? 'Учётная запись обновлена.' : 'Сотрудник добавлен и может войти с указанным email.')
      reset()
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
        {editing ? <h2>Редактирование учётной записи</h2> : null}
        {error ? <Banner kind="error">{error}</Banner> : null}
        <div className="form-row">
          <Field label="ФИО">
            <input disabled={editing === user.id} value={form.full_name} onChange={(event) => update('full_name', event.target.value)} />
          </Field>
          <Field label="Email">
            <input
              type="email"
              disabled={editing === user.id}
              value={form.email}
              autoComplete="off"
              onChange={(event) => update('email', event.target.value)}
            />
          </Field>
          {!editing ? <Field label="Пароль">
            <input
              type="password"
              value={form.password}
              autoComplete="new-password"
              minLength={8}
              onChange={(event) => update('password', event.target.value)}
            />
          </Field> : null}
          <Field label="Телефон">
            <input disabled={editing === user.id} value={form.phone} onChange={(event) => update('phone', event.target.value)} />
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
              {state.data?.users.filter((item) =>
                item.id === Number(form.manager_id) ||
                (item.is_active && item.role !== 'employee' && item.id !== editing),
              ).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name}
                </option>
              ))}
            </select>
          </Field>
          {editing ? <Field label="Статус">
            <select value={String(form.is_active)} onChange={(event) => update('is_active', event.target.value === 'true')}>
              <option value="true">Активна</option>
              <option value="false">Отключена</option>
            </select>
          </Field> : null}
        </div>
        <div className="row">
          <button className="btn" type="submit" disabled={pending}>
            {pending ? 'Сохраняем…' : editing ? 'Сохранить сотрудника' : 'Добавить сотрудника'}
          </button>
          {editing ? <button className="btn ghost" type="button" disabled={pending} onClick={reset}>Отмена</button> : null}
        </div>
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
                  {!isMock ? <th>Управление</th> : null}
                </tr>
              </thead>
              <tbody>
                {data.users.map((item) => (
                  <tr key={item.id}>
                    <td>{item.full_name}</td>
                    <td>{item.email}</td>
                    <td>{item.role_name}</td>
                    <td>{item.department_name || '—'}</td>
                    <td>{item.position || '—'}</td>
                    {!isMock ? <td>
                      <button className="text-btn dark" type="button" disabled={pending} onClick={() => edit(item)}>
                        {item.is_active ? 'Изменить' : 'Изменить (отключена)'}
                      </button>
                    </td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
      {!isMock && state.data ? (
        <DepartmentAdmin departments={state.data.departments} users={state.data.users} onSaved={state.reload} />
      ) : null}
    </section>
  )
}
