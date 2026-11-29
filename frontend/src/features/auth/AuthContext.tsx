import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from '@/lib/api'

export type Admin = { id: number | string; username: string; name: string; last_login_at: string | null }
type Ctx = { admin: Admin | null; loading: boolean; login: (u: string, p: string) => Promise<void>; logout: () => Promise<void> }
const AuthCtx = createContext<Ctx>(null!)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/auth/me').then((r) => setAdmin(r.data.data)).catch(() => setAdmin(null)).finally(() => setLoading(false))
    const expired = () => setAdmin(null)
    window.addEventListener('auth:expired', expired)
    return () => window.removeEventListener('auth:expired', expired)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const r = await api.post('/auth/login', { username, password })
    setAdmin(r.data.data)
  }, [])

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout') } finally { setAdmin(null) }
  }, [])

  return <AuthCtx.Provider value={{ admin, loading, login, logout }}>{children}</AuthCtx.Provider>
}

export const useAuth = () => useContext(AuthCtx)
