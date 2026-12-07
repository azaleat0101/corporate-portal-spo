import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createLeave, createProfileChange, myRequests } from '../api/endpoints'
import { useAuth } from '../auth/AuthContext'
import { RequestCard } from '../components/RequestCard'
import { Banner, Field, PageHeader, QueryState } from '../components/ui'
import { FIELD_LABEL, PROFILE_FIELDS } from '../domain'
import { useAsync, useTitle } from '../hooks/useAsync'

export function RequestsPage() {
  useTitle('Заявки')
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const mode = params.get('tab') === 'profile' ? 'profile' : 'leave'
  const [message, setMessage] = useState('')
  const state = useAsync(() => myRequests(), [])

  function setMode(next) {
    setMessage('')
    setParams(next === 'profile' ? { tab: 'profile' } : {})
  }

  return (
    <section className="page stack">
      <PageHeader
        title="Заявки"
        text={
          user.manager_name && user.manager_can_approve !== false
            ? `Новая заявка уйдёт руководителю: ${user.manager_name}.`
            : 'Руководитель не назначен. Заявку сможет рассмотреть администратор.'
        }
      />
      <div className="tabs" role="tablist">
        <button type="button" className={mode === 'leave' ? 'tab active' : 'tab'} onClick={() => setMode('leave')}>
          Отпуск и больничный
        </button>
        <button
          type="button"
          className={mode === 'profile' ? 'tab active' : 'tab'}
          onClick={() => setMode('profile')}
        >
          Изменение данных
        </button>
      </div>
      {message ? <Banner kind="success">{message}</Banner> : null}
      {mode === 'leave' ? (
        <LeaveForm
          onCreated={() => {
            setMessage('Заявка отправлена на согласование.')
            state.reload()
          }}
        />
      ) : (
        <ProfileForm
          user={user}
          onCreated={() => {
            setMessage('Заявка на изменение данных отправлена.')
            state.reload()
          }}
        />
      )}
      <QueryState {...state}>
        {(items) =>
          items.length === 0 ? (
            <div className="empty">Вы ещё не подавали заявок.</div>
          ) : (
            <div className="stack">
              {items.map((item) => (
                <RequestCard key={item.id} request={item} />
              ))}
            </div>
          )
        }
      </QueryState>
    </section>
  )
}

function LeaveForm({ onCreated }) {
  const [leaveType, setLeaveType] = useState('vacation')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setError('')
    if (!startDate || !endDate) {
      setError('Укажите даты начала и окончания')
      return
    }
    if (endDate < startDate) {
      setError('Дата окончания не может быть раньше даты начала')
      return
    }
    setPending(true)
    try {
      await createLeave({ leave_type: leaveType, start_date: startDate, end_date: endDate })
      setStartDate('')
      setEndDate('')
      onCreated()
    } catch (err) {
      setError(err.message || 'Не удалось отправить заявку')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="card form-grid" onSubmit={submit}>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <div className="form-row">
        <Field label="Тип">
          <select value={leaveType} onChange={(event) => setLeaveType(event.target.value)}>
            <option value="vacation">Отпуск</option>
            <option value="sick_leave">Больничный</option>
          </select>
        </Field>
        <Field label="Начало">
          <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </Field>
        <Field label="Окончание">
          <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </Field>
      </div>
      <button className="btn" type="submit" disabled={pending}>
        {pending ? 'Отправляем…' : 'Отправить заявку'}
      </button>
    </form>
  )
}

function ProfileForm({ user, onCreated }) {
  const [field, setField] = useState('phone')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const oldValue = user?.[field] || ''

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setError('')
    setPending(true)
    try {
      await createProfileChange({ field_name: field, new_value: value })
      setValue('')
      onCreated()
    } catch (err) {
      setError(err.message || 'Не удалось отправить заявку')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="card form-grid" onSubmit={submit}>
      {error ? <Banner kind="error">{error}</Banner> : null}
      <div className="form-row">
        <Field label="Поле">
          <select
            value={field}
            onChange={(event) => {
              setField(event.target.value)
              setValue('')
            }}
          >
            {PROFILE_FIELDS.map((item) => (
              <option key={item} value={item}>
                {FIELD_LABEL[item]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Сейчас">
          <input value={oldValue || '—'} disabled />
        </Field>
        <Field label="Новое значение">
          <input type={field === 'email' ? 'email' : 'text'} value={value} onChange={(event) => setValue(event.target.value)} />
        </Field>
      </div>
      <button className="btn" type="submit" disabled={pending}>
        {pending ? 'Отправляем…' : 'Отправить заявку'}
      </button>
    </form>
  )
}
