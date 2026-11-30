export type Meta = {
  page: number
  limit: number
  total: number
  pages: number
  totals?: { total: number; advance: number; balance: number }
}

export type Envelope<T> = {
  success: boolean
  data: T
  meta: Meta
  message: string
  errors: Record<string, string>
}

export class ApiClientError extends Error {
  status: number
  fields: Record<string, string>
  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<Envelope<T>> {
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  })

  if (res.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('auth:expired'))
  }

  const json = (await res.json().catch(() => null)) as Envelope<T> | null
  if (!res.ok || !json?.success) {
    throw new ApiClientError(
      res.status,
      json?.message || 'Something went wrong.',
      res.status === 422 ? (json?.errors ?? {}) : {},
    )
  }
  return json
}

export function apiErrors(e: unknown): { message: string; fields: Record<string, string> } {
  if (e instanceof ApiClientError) {
    return { message: e.message, fields: e.fields }
  }
  if (e instanceof Error) {
    return { message: e.message, fields: {} }
  }
  return { message: 'Something went wrong.', fields: {} }
}
