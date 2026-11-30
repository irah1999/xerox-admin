import crypto from 'node:crypto'

export const STORAGE_BUCKET = 'announcements'

export function storageUrl(path?: string | null): string | null {
  if (!path) return null
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '')
  return `${base}/storage/v1/object/public/${STORAGE_BUCKET}/${path.replace(/^\/+/, '')}`
}

export type MediaColumns = {
  disk_path: string
  thumb_path: string | null
  large_path: string | null
  webp_path: string | null
}

export type AnnouncementRow = {
  id: number
  slug: string
  title: string
  description: string | null
  is_published: boolean
  published_at: string
  created_at: string
  updated_at: string
  media: MediaColumns | MediaColumns[] | null
}

export function presentAnnouncement(r: AnnouncementRow, admin = false) {
  const m = Array.isArray(r.media) ? r.media[0] : r.media
  const disk = m?.disk_path ?? null
  const out = {
    id: Number(r.id),
    slug: r.slug,
    title: r.title,
    description: r.description,
    published_at: r.published_at,
    image: storageUrl(m?.webp_path || disk) ?? '',
    thumb: storageUrl(m?.thumb_path || disk) ?? '',
    large: storageUrl(m?.large_path || disk) ?? '',
  }
  if (admin) {
    return {
      ...out,
      is_published: Boolean(r.is_published),
      created_at: r.created_at,
      updated_at: r.updated_at,
    }
  }
  return out
}

export function generateSlug(title: string): string {
  const s = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const prefix = s ? s.slice(0, 100) : 'announcement'
  return `${prefix}-${crypto.randomBytes(3).toString('hex')}`
}
