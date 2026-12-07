import { useState } from 'react'
import { deleteDepartment, saveDepartment } from '../api/endpoints'
import { Banner, Field } from '../components/ui'

const EMPTY = { id: null, name: '', head_id: '' }

export function DepartmentAdmin({ departments, users, onSaved }) {
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const candidates = users.filter((item) =>
    item.department_id === form.id && item.is_active && item.role !== 'employee',
  )

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    await change(
      () => saveDepartment(form.id, { name: form.name, head_id: form.head_id || null }),
      'Отдел сохранён.',
    )
  }

  async function change(action, success) {
    setPending(true)
    setError('')
    setMessage('')
    try {
      await action()
      setForm(EMPTY)
      setMessage(success)
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="card stack">
      <h2>Отделы</h2>
      <Banner kind="error">{error}</Banner>
      <Banner kind="success">{message}</Banner>
      <form className="form-grid" onSubmit={submit}>
        <div className="form-row">
          <Field label="Название отдела">
            <input required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          {form.id ? (
            <Field label="Руководитель отдела">
              <select value={form.head_id} onChange={(event) => setForm({ ...form, head_id: event.target.value })}>
                <option value="">Не назначен</option>
                {candidates.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
              </select>
            </Field>
          ) : null}
        </div>
        <div className="row">
          <button className="btn" disabled={pending} type="submit">{form.id ? 'Сохранить отдел' : 'Добавить отдел'}</button>
          {form.id ? <button className="btn ghost" disabled={pending} type="button" onClick={() => setForm(EMPTY)}>Отмена</button> : null}
        </div>
      </form>
      {departments.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Отдел</th><th>Руководитель</th><th>Управление</th></tr></thead>
            <tbody>
              {departments.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{item.head_name || '—'}</td>
                  <td><div className="row">
                    <button className="text-btn dark" disabled={pending} type="button" onClick={() => setForm({ ...item, head_id: item.head_id ?? '' })}>
                      Изменить
                    </button>
                    <button className="text-btn dark" disabled={pending} type="button" onClick={() => {
                      if (window.confirm(`Удалить отдел «${item.name}»?`)) {
                        change(() => deleteDepartment(item.id), 'Отдел удалён.')
                      }
                    }}>Удалить</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="empty">Отделов пока нет.</div>}
    </section>
  )
}
