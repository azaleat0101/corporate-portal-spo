import { useState } from 'react'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../demoAccounts'
import { isMock } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { useTitle } from '../hooks/useAsync'
import { Banner, Field } from '../components/ui'

export function LoginPage() {
  useTitle('Вход')
  const { login, authError } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event, nextEmail = email, nextPassword = password) {
    event?.preventDefault()
    if (pending) return
    setError('')
    if (!nextEmail.trim() || !nextPassword) {
      setError('Введите email и пароль')
      return
    }
    setPending(true)
    try {
      await login(nextEmail.trim(), nextPassword)
    } catch (err) {
      setError(err.message || 'Не удалось войти')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="login">
      <aside className="login-aside">
        <div className="brand-row">
          <span className="mark" aria-hidden="true">
            П
          </span>
          <div className="brand-text">
            <strong>Портал</strong>
            <span>Единый вход для сотрудников</span>
          </div>
        </div>
        <div className="aside-copy">
          <h1>Новости, люди и заявки в одном месте</h1>
          <ul className="aside-list">
            <li>Лента компании и комментарии</li>
            <li>Справочник сотрудников</li>
            <li>Отпуск, больничный и изменение профиля через руководителя</li>
          </ul>
        </div>
        <p className="aside-foot">Учебный проект. Самостоятельная регистрация закрыта: учётную запись создаёт администратор.</p>
      </aside>
      <section className="login-panel">
        <form className="card form-grid" onSubmit={(event) => submit(event)}>
          <div>
            <h2>Вход</h2>
            <p className="lede">Используйте рабочий email и пароль.</p>
          </div>
          {error || authError ? <Banner kind="error">{error || authError}</Banner> : null}
          <Field label="Email">
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field label="Пароль">
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <button className="btn block" type="submit" disabled={pending}>
            {pending ? 'Входим…' : 'Войти'}
          </button>
        </form>
        {isMock || import.meta.env.VITE_DEMO_MODE === 'true' ? <div className="stack tight">
          <p className="muted">Демо-вход, пароль для всех ролей: {DEMO_PASSWORD}</p>
          <div className="demo-grid">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                className="demo-card"
                disabled={pending}
                onClick={(event) => submit(event, account.email, DEMO_PASSWORD)}
              >
                <span>
                  <strong>{account.name}</strong>
                  <span>{account.email}</span>
                </span>
                <span className="muted">{account.hint}</span>
              </button>
            ))}
          </div>
        </div> : null}
      </section>
    </div>
  )
}
