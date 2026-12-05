import { ApiError } from './errors'
import { mockRequest, resetMockDb } from './mock'
import { clearToken, getToken } from './storage'

// Пока переменная не равна "false", портал работает на демо-данных в браузере.
export const isMock = import.meta.env.VITE_USE_MOCK !== 'false'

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

  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(response.status, detailMessage(data, response.status))
  return data
}

export async function api(path, { method = 'GET', body } = {}) {
  try {
    return isMock ? await mockRequest(path, { method, body }) : await realRequest(path, { method, body })
  } catch (error) {
    const wrapped =
      error instanceof ApiError
        ? error
        : new ApiError(0, 'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.')
    if (wrapped.status === 401 && !path.startsWith('/auth/login')) {
      clearToken()
      window.dispatchEvent(new Event('portal:unauthorized'))
    }
    throw wrapped
  }
}
