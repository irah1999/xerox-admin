import { presentAnnouncement, type AnnouncementRow } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'
import type { PublicConfig } from '@/features/public/publicApi'

export async function getServerPublicConfig(): Promise<PublicConfig> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('settings')
    .select('setting_key, setting_value')
    .in('setting_key', ['whatsapp_number', 'shop_name', 'whatsapp_message_template'])

  const map = Object.fromEntries((data ?? []).map((r) => [r.setting_key, r.setting_value ?? '']))
  return {
    whatsapp_number: map.whatsapp_number ?? '',
    shop_name: map.shop_name ?? 'Xerox & Online Service',
    message_template:
      map.whatsapp_message_template || 'Vanakkam 🙏 I want to apply for: {title}. Link: {link}',
    site_url: (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, ''),
  }
}

export async function getServerPublicFeed(limit = 10) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('announcements')
    .select(
      'id, slug, title, description, is_published, published_at, created_at, updated_at, media(disk_path, thumb_path, large_path, webp_path)',
    )
    .eq('is_published', true)
    .is('deleted_at', null)
    .order('published_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit)

  return ((data ?? []) as unknown as AnnouncementRow[]).map((r) => presentAnnouncement(r))
}

export async function getServerAnnouncementBySlug(slug: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('announcements')
    .select(
      'id, slug, title, description, is_published, published_at, created_at, updated_at, media(disk_path, thumb_path, large_path, webp_path)',
    )
    .eq('slug', slug)
    .eq('is_published', true)
    .is('deleted_at', null)
    .maybeSingle()

  return data ? presentAnnouncement(data as unknown as AnnouncementRow) : null
}
