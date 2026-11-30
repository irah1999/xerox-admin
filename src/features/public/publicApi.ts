import { useQuery } from '@tanstack/react-query'
import type { Announcement } from '@/features/announcements/types'

export type PublicConfig = {
  whatsapp_number: string
  shop_name: string
  message_template: string
  site_url: string
}

type Envelope<T> = {
  success: boolean
  data: T
  meta: { next_cursor?: string | null; has_more?: boolean }
  message: string
}

async function getJson<T>(url: string): Promise<Envelope<T>> {
  const r = await fetch(url)
  const j = (await r.json()) as Envelope<T>
  if (!r.ok) throw new Error(j.message || 'Request failed')
  return j
}

export const usePublicConfig = (initialData?: PublicConfig) =>
  useQuery({
    queryKey: ['pub-config'],
    staleTime: 60_000,
    initialData,
    queryFn: async () => (await getJson<PublicConfig>('/api/public/config')).data,
  })

export const fetchFeatured = async () =>
  (await getJson<Announcement[]>('/api/public/announcements/featured')).data

export const fetchPage = async (cursor: string | null, search: string) => {
  const sp = new URLSearchParams({ limit: '10' })
  if (cursor) sp.set('cursor', cursor)
  if (search) sp.set('search', search)
  const r = await getJson<Announcement[]>(`/api/public/announcements?${sp.toString()}`)
  return { items: r.data, next: r.meta.has_more ? (r.meta.next_cursor ?? null) : null }
}

export function whatsappLink(
  cfg: PublicConfig | undefined,
  a: Pick<Announcement, 'title' | 'slug'>,
) {
  if (!cfg?.whatsapp_number) return '#'
  const site = cfg.site_url || (typeof window !== 'undefined' ? window.location.origin : '')
  const msg = (
    cfg.message_template || 'Vanakkam 🙏 I want to apply for: {title}. Link: {link}'
  )
    .replaceAll('{title}', a.title)
    .replaceAll('{link}', `${site}/a/${a.slug}`)
  return `https://wa.me/91${cfg.whatsapp_number}?text=${encodeURIComponent(msg)}`
}
