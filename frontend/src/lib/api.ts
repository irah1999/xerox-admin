import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'

export type Meta = { page: number; limit: number; total: number; pages: number; totals?: { total: number; advance: number; balance: number } }
export type Envelope<T> = { success: boolean; data: T; meta: Meta; message: string; errors: Record<string, string> }

const BASE = '/api/v1'

const getCookie = (n: string) => document.cookie.split('; ').find((r) => r.startsWith(n + '='))?.split('=')[1] ?? ''

/** Admin client: httpOnly cookies + CSRF double-submit header + refresh-on-401 */
export const api = axios.create({ baseURL: BASE, withCredentials: true })

api.interceptors.request.use((cfg) => {
  if (cfg.method && !['get', 'head', 'options'].includes(cfg.method)) {
    cfg.headers['X-CSRF-Token'] = getCookie('csrf_token')
  }
  return cfg
})

let refreshing: Promise<void> | null = null

api.interceptors.response.use(
  (r) => r,
  async (err: AxiosError) => {
    const cfg = err.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined
    const url = cfg?.url ?? ''
    if (err.response?.status === 401 && cfg && !cfg._retry && !url.includes('/auth/')) {
      cfg._retry = true
      try {
        refreshing ??= api.post('/auth/refresh').then(() => undefined).finally(() => (refreshing = null))
        await refreshing
        return api(cfg)
      } catch {
        window.dispatchEvent(new Event('auth:expired'))
      }
    }
    return Promise.reject(err)
  },
)

/** Public client: no credentials, no auth redirects */
export const pub = axios.create({ baseURL: BASE + '/public' })

/** Extract { field: message } from a 422 response (and a generic message). */
export function apiErrors(e: unknown): { message: string; fields: Record<string, string> } {
  const ax = e as AxiosError<Envelope<null>>
  return {
    message: ax.response?.data?.message || (ax.response ? 'Something went wrong.' : 'Cannot reach server.'),
    fields: ax.response?.status === 422 ? ax.response.data.errors ?? {} : {},
  }
}
