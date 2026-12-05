import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { login as loginRequest, logout as logoutRequest, me } from '../api/endpoints'
import { clearToken, getToken, setToken } from '../api/storage'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function boot() {
      if (!getToken()) {
        if (!cancelled) setReady(true)
        return
      }
      try {
        const profile = await me()
        if (!cancelled) setUser(profile)
      } catch {
        clearToken()
      } finally {
        if (!cancelled) setReady(true)
      }
    }

    function onUnauthorized() {
      setUser(null)
    }

    window.addEventListener('portal:unauthorized', onUnauthorized)
    boot()
    return () => {
      cancelled = true
      window.removeEventListener('portal:unauthorized', onUnauthorized)
    }
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await loginRequest(email, password)
    setToken(data.access_token)
    setUser(data.user)
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } catch {
      // Выход остаётся локальным, даже если сервер недоступен.
    }
    clearToken()
    setUser(null)
  }, [])

  const refreshUser = useCallback(async () => {
    const profile = await me()
    setUser(profile)
    return profile
  }, [])

  const value = useMemo(
    () => ({ user, ready, login, logout, refreshUser }),
    [user, ready, login, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth используется внутри AuthProvider')
  return context
}
