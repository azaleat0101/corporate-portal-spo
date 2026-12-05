import { useState } from 'react'
import { approveRequest, inbox, rejectRequest } from '../api/endpoints'
import { useAuth } from '../auth/AuthContext'
import { RequestCard } from '../components/RequestCard'
import { Banner, Field, PageHeader, QueryState } from '../components/ui'
import { isAdmin } from '../domain'
import { useAsync, useTitle } from '../hooks/useAsync'

export function ApprovalsPage() {
  useTitle('Согласование')
  const { user, refreshUser } = useAuth()
  const [message, setMessage] = useState('')
  const state = useAsync(() => inbox(), [])

  return (
    <section className="page stack">
      <PageHeader
        title="Согласование"
        text={
          isAdmin(user)
            ? 'Вы видите все заявки, которые ещё не рассмотрены.'
            : 'Здесь заявки ваших непосредственных подчинённых.'
        }
      />
      {message ? <Banner kind="success">{message}</Banner> : null}
      <QueryState {...state}>
        {(items) =>
          items.length === 0 ? (
            <div className="empty">Нет заявок, ожидающих вашего решения.</div>
          ) : (
            <div className="stack">
              {items.map((item) => (
                <DecisionCard
                  key={item.id}
                  request={item}
                  onDone={async (action) => {
                    setMessage(action === 'approve' ? 'Заявка одобрена.' : 'Заявка отклонена.')
                    await refreshUser()
                    state.reload()
                  }}
                />
              ))}
            </div>
          )
        }
      </QueryState>
    </section>
  )
}

function DecisionCard({ request, onDone }) {
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function decide(action) {
    setPending(true)
    setError('')
    try {
      if (action === 'approve') await approveRequest(request.id, comment)
      else await rejectRequest(request.id, comment)
      await onDone(action)
    } catch (err) {
      setError(err.message || 'Не удалось сохранить решение')
    } finally {
      setPending(false)
    }
  }

  return (
    <RequestCard request={request}>
      <form
        className="form-grid"
        onSubmit={(event) => {
          event.preventDefault()
          decide('approve')
        }}
      >
        {error ? <Banner kind="error">{error}</Banner> : null}
        <Field label="Комментарий, если нужен">
          <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={3} />
        </Field>
        <div className="row">
          <button className="btn" type="submit" disabled={pending}>
            Одобрить
          </button>
          <button className="btn danger" type="button" disabled={pending} onClick={() => decide('reject')}>
            Отклонить
          </button>
        </div>
      </form>
    </RequestCard>
  )
}
