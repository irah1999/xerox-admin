export type Announcement = {
  id: number
  slug: string
  title: string
  description: string | null
  published_at: string
  image: string
  thumb: string
  large: string
  is_published?: boolean
}

export const DESC_MAX = 500
