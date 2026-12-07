import { ApiError } from './errors'
import { mockRequest, resetMockDb } from './mock'
import { clearToken, getToken } from './storage'

export const isMock = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK === 'true'

export function resetDemoData() {
  if (!isMock) return
  resetMockDb()
}

function detailMessage(data, status) {
  if (typeof data?.detail === 'string') return data.detail
  if (Array.isArray(data?.detail)) {
    const text = data.detail
      .map((item) => item.msg || item.message)
      .filter(Boolean)
      .join('. ')
    return text || `Ошибка ${status}`
  }
  return data?.message || `Ошибка ${status}`
}

async function realRequest(path, { method, body }) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')
  let response
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.')
  }

  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, detailMessage(data, response.status))
  if (!data) throw new ApiError(response.status, 'Сервер вернул ответ в неожиданном формате.')
  return data
}

export async function api(path, { method = 'GET', body } = {}) {
  const token = getToken()
  try {
    return isMock ? await mockRequest(path, { method, body }) : await realRequest(path, { method, body })
  } catch (error) {
    const wrapped =
      error instanceof ApiError
        ? error
        : new ApiError(0, 'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.')
    if (wrapped.status === 401 && !path.startsWith('/auth/login') && token === getToken()) {
      clearToken()
      window.dispatchEvent(new Event('portal:unauthorized'))
    }
    throw wrapped
  }
}
