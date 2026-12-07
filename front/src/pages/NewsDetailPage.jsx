import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createComment, deleteComment, deleteNews, getNews, updateNews } from '../api/endpoints'
import { useAuth } from '../auth/AuthContext'
import { Banner, Field, PageHeader, QueryState } from '../components/ui'
import { canPublishNews, isAdmin } from '../domain'
import { useAsync, useTitle } from '../hooks/useAsync'
import { formatDateTime, plural } from '../utils/format'

export function NewsDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const state = useAsync(() => getNews(id), [id])
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useTitle(state.data?.title || 'Новость')

  function startEdit() {
    setTitle(state.data.title)
    setContent(state.data.content)
    setEditing(true)
    setError('')
  }

  async function save(event) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    try {
      await updateNews(id, { title, content })
      setEditing(false)
      state.reload()
    } catch (err) {
      setError(err.message || 'Не удалось сохранить новость')
    } finally {
      setPending(false)
    }
  }

  async function removeNews() {
    if (pending) return
    if (!window.confirm('Удалить новость вместе с комментариями?')) return
    setPending(true)
    setError('')
    try {
      await deleteNews(id)
      navigate('/')
    } catch (err) {
      setError(err.message || 'Не удалось удалить новость')
      setPending(false)
    }
  }

  async function sendComment(event) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    try {
      await createComment(id, comment)
      setComment('')
      state.reload()
    } catch (err) {
      setError(err.message || 'Не удалось отправить комментарий')
    } finally {
      setPending(false)
    }
  }

  async function removeComment(commentId) {
    if (pending) return
    setError('')
    setPending(true)
    try {
      await deleteComment(commentId)
      state.reload()
    } catch (err) {
      setError(err.message || 'Не удалось удалить комментарий')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="page stack">
      <Link className="back-link" to="/">
        ← К ленте
      </Link>
      <QueryState {...state}>
        {(news) => (
          <>
            <article className="card stack">
              {editing ? (
                <form className="form-grid" onSubmit={save}>
                  <Field label="Заголовок">
                    <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
                  </Field>
                  <Field label="Текст">
                    <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={8} />
                  </Field>
                  <div className="row">
                    <button className="btn" type="submit" disabled={pending}>
                      Сохранить
                    </button>
                    <button className="btn ghost" type="button" onClick={() => setEditing(false)}>
                      Отмена
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <PageHeader title={news.title} text={`${news.author_name} · ${formatDateTime(news.created_at)}`} />
                  {news.updated_at !== news.created_at ? (
                    <p className="muted">Обновлено {formatDateTime(news.updated_at)}</p>
                  ) : null}
                  <div className="article">{news.content}</div>
                  {canPublishNews(user) ? (
                    <div className="row">
                      <button type="button" className="btn ghost" onClick={startEdit}>
                        Редактировать
                      </button>
                      <button type="button" className="btn danger" onClick={removeNews} disabled={pending}>
                        Удалить
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </article>

            {error ? <Banner kind="error">{error}</Banner> : null}

            <section className="stack">
              <h2>
                {news.comments_count} {plural(news.comments_count, 'комментарий', 'комментария', 'комментариев')}
              </h2>
              {news.comments.length === 0 ? <div className="empty">Комментариев пока нет.</div> : null}
              <div className="stack tight">
                {news.comments.map((item) => (
                  <article key={item.id} className="comment">
                    <header>
                      <strong>{item.author_name}</strong>
                      <span className="muted">{formatDateTime(item.created_at)}</span>
                    </header>
                    <p>{item.content}</p>
                    {item.author_id === user.id || isAdmin(user) ? (
                      <button type="button" className="text-btn dark" disabled={pending} onClick={() => removeComment(item.id)}>
                        Удалить
                      </button>
                    ) : null}
                  </article>
                ))}
              </div>
              <form className="card form-grid" onSubmit={sendComment}>
                <Field label="Комментарий">
                  <textarea
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    rows={3}
                    placeholder="Напишите комментарий"
                  />
                </Field>
                <button className="btn" type="submit" disabled={pending}>
                  Отправить
                </button>
              </form>
            </section>
          </>
        )}
      </QueryState>
    </section>
  )
}
