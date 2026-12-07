import { FIELD_LABEL, LEAVE_LABEL, REQUEST_LABEL } from '../domain'
import { formatDate, formatDateTime } from '../utils/format'
import { Status } from './ui'

export function RequestCard({ request, children }) {
  return (
    <article className="request-card" data-request-id={request.id}>
      <header>
        <div>
          <h3>{REQUEST_LABEL[request.type] || 'Заявка'}</h3>
          <p className="muted">{summary(request)}</p>
        </div>
        <Status value={request.status} />
      </header>
      <dl className="meta-list">
        <div>
          <dt>Сотрудник</dt>
          <dd>
            {request.employee_name}
            {request.employee_position ? ` · ${request.employee_position}` : ''}
          </dd>
        </div>
        <div>
          <dt>Отдел</dt>
          <dd>{request.employee_department || '—'}</dd>
        </div>
        <div>
          <dt>Согласующий</dt>
          <dd>{request.approver_name || 'Не назначен'}</dd>
        </div>
        <div>
          <dt>Подана</dt>
          <dd>{formatDateTime(request.created_at)}</dd>
        </div>
        <div>
          <dt>Решение</dt>
          <dd>{request.decided_at ? formatDateTime(request.decided_at) : '—'}</dd>
        </div>
      </dl>
      {request.comment ? <p className="comment-note">Комментарий: {request.comment}</p> : null}
      {children}
    </article>
  )
}

function summary(request) {
  if (request.type === 'leave' && request.leave) {
    const kind = LEAVE_LABEL[request.leave.leave_type] || 'Отсутствие'
    return `${kind} · ${formatDate(request.leave.start_date)} — ${formatDate(request.leave.end_date)}`
  }
  if (request.type === 'profile_change' && request.profile_change) {
    const field = FIELD_LABEL[request.profile_change.field_name] || request.profile_change.field_name
    const previous = request.profile_change.old_value || '—'
    return `${field}: ${previous} → ${request.profile_change.new_value}`
  }
  return ''
}
