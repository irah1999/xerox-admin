import { NextRequest, NextResponse } from 'next/server'
import { presentAnnouncement, type AnnouncementRow } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params
  const supabase = await createClient()
  const { data } = await supabase
    .from('announcements')
    .select('id, slug, title, description, is_published, published_at, created_at, updated_at, media(disk_path, thumb_path, large_path, webp_path)')
    .eq('slug', slug)
    .eq('is_published', true)
    .is('deleted_at', null)
    .maybeSingle()

  if (!data) {
    return NextResponse.json(
      { success: false, data: null, meta: {}, message: 'Announcement not found.', errors: {} },
      { status: 404 },
    )
  }

  return NextResponse.json(
    {
      success: true,
      data: presentAnnouncement(data as unknown as AnnouncementRow),
      meta: {},
      message: '',
      errors: {},
    },
    { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } },
  )
}
