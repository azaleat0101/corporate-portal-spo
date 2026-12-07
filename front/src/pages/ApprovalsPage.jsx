import { useState } from 'react'
import { approveRequest, inbox, rejectRequest, requestHistory } from '../api/endpoints'
import { isMock } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { RequestCard } from '../components/RequestCard'
import { Banner, Field, PageHeader, Pagination, QueryState } from '../components/ui'
import { isAdmin } from '../domain'
import { useAsync, useTitle } from '../hooks/useAsync'

export function ApprovalsPage() {
  useTitle('Согласование')
  const { user } = useAuth()
  const [message, setMessage] = useState('')
  const [history, setHistory] = useState(false)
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
      >
        {isAdmin(user) && !isMock ? (
          <button className="btn ghost" type="button" onClick={() => setHistory(!history)}>
            {history ? 'К согласованию' : 'Все заявки'}
          </button>
        ) : null}
      </PageHeader>
      {message ? <Banner kind="success">{message}</Banner> : null}
      {history ? <RequestHistory /> : <QueryState {...state}>
        {(items) =>
          items.length === 0 ? (
            <div className="empty">Нет заявок, ожидающих вашего решения.</div>
          ) : (
            <div className="stack">
              {items.map((item) => (
                <DecisionCard
                  key={item.id}
                  request={item}
                  onDone={(action) => {
                    setMessage(action === 'approve' ? 'Заявка одобрена.' : 'Заявка отклонена.')
                    state.reload()
                  }}
                />
              ))}
            </div>
          )
        }
      </QueryState>}
    </section>
  )
}

function RequestHistory() {
  const [page, setPage] = useState(1)
  const state = useAsync(() => requestHistory({ page }), [page])
  return (
    <QueryState {...state}>
      {(data) => (
        <div className="stack">
          {data.items.length === 0 ? <div className="empty">Заявок пока нет.</div> : null}
          {data.items.map((item) => <RequestCard key={item.id} request={item} />)}
          <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
        </div>
      )}
    </QueryState>
  )
}

function DecisionCard({ request, onDone }) {
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function decide(action) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      if (action === 'approve') await approveRequest(request.id, comment)
      else await rejectRequest(request.id, comment)
      onDone(action)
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
