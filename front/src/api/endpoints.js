import { api } from './client'

// Контракт REST. Пути ниже должен реализовать backend.
// Клиент вызывает их как {VITE_API_URL или /api}{path}.
// Ошибка приходит как у FastAPI: { "detail": "текст" } и код 400, 401, 403 или 404.

function withQuery(path, params = {}) {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  })
  const text = query.toString()
  return text ? `${path}?${text}` : path
}

export function login(email, password) {
  return api('/auth/login', { method: 'POST', body: { email, password } })
}

export function logout() {
  return api('/auth/logout', { method: 'POST' })
}

export function me() {
  return api('/auth/me')
}

export function listDepartments() {
  return api('/departments')
}

export function saveDepartment(id, body) {
  const path = id ? `/departments/${id}` : '/departments'
  return api(path, { method: id ? 'PATCH' : 'POST', body })
}

export function deleteDepartment(id) {
  return api(`/departments/${id}`, { method: 'DELETE' })
}

export function listPositions() {
  return api('/positions')
}

export function listUsers(params) {
  return api(withQuery('/users', params))
}

export function getUser(id) {
  return api(`/users/${id}`)
}

export function createUser(body) {
  return api('/users', { method: 'POST', body })
}

export function updateUser(id, body) {
  return api(`/users/${id}`, { method: 'PATCH', body })
}

export async function listAdminUsers() {
  const params = { include_inactive: true, page_size: 100 }
  const first = await listUsers(params)
  const remaining = await Promise.all(Array.from(
    { length: Math.max(0, Math.ceil(first.total / first.page_size) - 1) },
    (_, index) => listUsers({ ...params, page: index + 2 }),
  ))
  return [first, ...remaining].flatMap((page) => page.items)
}

export function listNews(params) {
  return api(withQuery('/news', params))
}

export function getNews(id) {
  return api(`/news/${id}`)
}

export function createNews(body) {
  return api('/news', { method: 'POST', body })
}

export function updateNews(id, body) {
  return api(`/news/${id}`, { method: 'PATCH', body })
}

export function deleteNews(id) {
  return api(`/news/${id}`, { method: 'DELETE' })
}

export function createComment(newsId, content) {
  return api(`/news/${newsId}/comments`, { method: 'POST', body: { content } })
}

export function deleteComment(id) {
  return api(`/comments/${id}`, { method: 'DELETE' })
}

export function myRequests() {
  return api('/requests/mine')
}

export function inbox() {
  return api('/requests/inbox')
}

export function requestHistory(params) {
  return api(withQuery('/requests', params))
}

export function createLeave(body) {
  return api('/requests/leave', { method: 'POST', body })
}

export function createProfileChange(body) {
  return api('/requests/profile-change', { method: 'POST', body })
}

export function approveRequest(id, comment) {
  return api(`/requests/${id}/approve`, { method: 'POST', body: { comment } })
}

export function rejectRequest(id, comment) {
  return api(`/requests/${id}/reject`, { method: 'POST', body: { comment } })
}
