import { NextResponse } from 'next/server'
import { presentAnnouncement, type AnnouncementRow } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('announcements')
    .select('id, slug, title, description, is_published, published_at, created_at, updated_at, media(disk_path, thumb_path, large_path, webp_path)')
    .eq('is_published', true)
    .is('deleted_at', null)
    .order('published_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(5)

  if (error) {
    return NextResponse.json(
      { success: false, data: null, meta: {}, message: error.message, errors: {} },
      { status: 500 },
    )
  }

  return NextResponse.json(
    {
      success: true,
      data: (data as unknown as AnnouncementRow[]).map((r) => presentAnnouncement(r)),
      meta: {},
      message: '',
      errors: {},
    },
    { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } },
  )
}
