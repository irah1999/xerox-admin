import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { pub, type Envelope } from '@/lib/api'
import type { Announcement } from '@/features/announcements/types'

export type PublicConfig = { whatsapp_number: string; shop_name: string; message_template: string; site_url: string }

export const usePublicConfig = () =>
  useQuery({ queryKey: ['pub-config'], staleTime: 60_000, queryFn: async () => (await pub.get<Envelope<PublicConfig>>('/config')).data.data })

export const fetchFeatured = async () => (await pub.get<Envelope<Announcement[]>>('/announcements/featured')).data.data

export const fetchPage = async (cursor: string | null, search: string) => {
  const r = (await pub.get<Envelope<Announcement[]> & { meta: { next_cursor: string | null; has_more: boolean } }>('/announcements', {
    params: { limit: 10, cursor: cursor ?? undefined, search: search || undefined },
  })).data
  return { items: r.data, next: r.meta.has_more ? r.meta.next_cursor : null }
}

/** wa.me link: "Vanakkam ... {title} ... {link}" */
export function whatsappLink(cfg: PublicConfig | undefined, a: Pick<Announcement, 'title' | 'slug'>) {
  if (!cfg?.whatsapp_number) return '#'
  const site = cfg.site_url || window.location.origin
  const msg = (cfg.message_template || 'Vanakkam I want to apply for: {title}. Link: {link}')
    .replaceAll('{title}', a.title)
    .replaceAll('{link}', `${site}/a/${a.slug}`)
  return `https://wa.me/91${cfg.whatsapp_number}?text=${encodeURIComponent(msg)}`
}

/** Minimal SEO: title + description + og tags for SPA navigation */
export function useSeo(title: string, description?: string, image?: string) {
  useEffect(() => {
    const prev = document.title
    document.title = title
    const set = (sel: string, attr: string, val?: string) => {
      if (!val) return
      let el = document.head.querySelector<HTMLMetaElement>(sel)
      if (!el) { el = document.createElement('meta'); el.setAttribute(attr.split('=')[0], attr.split('=')[1]); document.head.appendChild(el) }
      el.setAttribute('content', val)
    }
    set('meta[name="description"]', 'name=description', description)
    set('meta[property="og:title"]', 'property=og:title', title)
    set('meta[property="og:description"]', 'property=og:description', description)
    set('meta[property="og:image"]', 'property=og:image', image)
    return () => { document.title = prev }
  }, [title, description, image])
}
