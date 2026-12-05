import { useEffect } from 'react'
import { STATUS_LABEL } from '../domain'

export function PageHeader({ title, text, children }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {text ? <p className="lede">{text}</p> : null}
      </div>
      {children ? <div className="page-actions">{children}</div> : null}
    </header>
  )
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function Banner({ kind = 'info', children }) {
  if (!children) return null
  return (
    <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

export function Loading({ label = 'Загрузка…', screen = false }) {
  return (
    <div className={screen ? 'loading screen' : 'loading'}>
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>
}

export function Status({ value }) {
  return <span className={`status ${value}`}>{STATUS_LABEL[value] || value}</span>
}

export function QueryState({ loading, error, data, children }) {
  if (loading && data == null) return <Loading />
  return (
    <>
      {error ? <Banner kind="error">{error.message}</Banner> : null}
      {data != null ? children(data) : null}
    </>
  )
}

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return (
    <div className="pagination">
      <span className="muted">
        {from}–{to} из {total}
      </span>
      <div className="row">
        <button type="button" className="btn ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Назад
        </button>
        <button type="button" className="btn ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Дальше
        </button>
      </div>
    </div>
  )
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
