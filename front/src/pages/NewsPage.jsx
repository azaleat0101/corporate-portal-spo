import { useState } from 'react'
import { Link } from 'react-router-dom'
import { createNews, listNews } from '../api/endpoints'
import { useAuth } from '../auth/AuthContext'
import { Banner, Field, Modal, PageHeader, Pagination, QueryState } from '../components/ui'
import { canPublishNews } from '../domain'
import { useAsync, useTitle } from '../hooks/useAsync'
import { formatDayMonth, plural } from '../utils/format'

const PAGE_SIZE = 4

export function NewsPage() {
  useTitle('Новости')
  const { user } = useAuth()
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(false)
  const state = useAsync(() => listNews({ page, page_size: PAGE_SIZE }), [page])

  function closeForm() {
    setOpen(false)
  }

  return (
    <section className="page stack">
      <PageHeader title="Новости" text="Свежие сообщения компании. Сверху — самые новые.">
        {canPublishNews(user) ? (
          <button type="button" className="btn" onClick={() => setOpen(true)}>
            Новая новость
          </button>
        ) : null}
      </PageHeader>
      <QueryState {...state}>
        {(data) => (
          <>
            {data.items.length === 0 ? (
              <div className="empty">Новостей пока нет.</div>
            ) : (
              <div className="news-list">
                {data.items.map((item) => (
                  <Link key={item.id} to={`/news/${item.id}`} className="news-card">
                    <time dateTime={item.created_at}>{formatDayMonth(item.created_at)}</time>
                    <div>
                      <h2>{item.title}</h2>
                      <p>{excerpt(item.content)}</p>
                      <p className="meta">
                        {item.author_name}
                        <span aria-hidden="true">·</span>
                        {item.comments_count}{' '}
                        {plural(item.comments_count, 'комментарий', 'комментария', 'комментариев')}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
            <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
          </>
        )}
      </QueryState>
      {open ? (
        <NewsForm
          onClose={closeForm}
          onSaved={() => {
            closeForm()
            setPage(1)
            state.reload()
          }}
        />
      ) : null}
    </section>
  )
}

function NewsForm({ onClose, onSaved }) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setError('')
    setPending(true)
    try {
      await createNews({ title, content })
      onSaved()
    } catch (err) {
      setError(err.message || 'Не удалось опубликовать новость')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal title="Новая новость" onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        {error ? <Banner kind="error">{error}</Banner> : null}
        <Field label="Заголовок">
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
        </Field>
        <Field label="Текст">
          <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={6} />
        </Field>
        <div className="row">
          <button className="btn" type="submit" disabled={pending}>
            {pending ? 'Публикуем…' : 'Опубликовать'}
          </button>
          <button className="btn ghost" type="button" onClick={onClose}>
            Отмена
          </button>
        </div>
      </form>
    </Modal>
  )
}

function excerpt(text) {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= 180) return clean
  return `${clean.slice(0, 180).trim()}…`
}
