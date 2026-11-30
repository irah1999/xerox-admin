import { NextRequest, NextResponse } from 'next/server'
import { presentAnnouncement, type AnnouncementRow } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const limit = Math.min(20, Math.max(1, Number(sp.get('limit') ?? 10) || 10))
  const search = (sp.get('search') ?? '').trim().slice(0, 60).replace(/[,%()]/g, '')
  const cursor = (sp.get('cursor') ?? '').trim()

  let after: [string, number] | null = null
  if (cursor) {
    try {
      const decoded = Buffer.from(cursor, 'base64url').toString('utf8')
      const [ts, idStr] = decoded.split('|')
      if (ts && !isNaN(Date.parse(ts)) && /^\d+$/.test(idStr)) {
        after = [ts, Number(idStr)]
      } else {
        return NextResponse.json(
          { success: false, data: null, meta: {}, message: 'Invalid cursor.', errors: {} },
          { status: 422 },
        )
      }
    } catch {
      return NextResponse.json(
        { success: false, data: null, meta: {}, message: 'Invalid cursor.', errors: {} },
        { status: 422 },
      )
    }
  }

  const supabase = await createClient()
  let q = supabase
    .from('announcements')
    .select(
      'id, slug, title, description, is_published, published_at, created_at, updated_at, media(disk_path, thumb_path, large_path, webp_path)',
    )
    .eq('is_published', true)
    .is('deleted_at', null)

  if (search) {
    q = q.or(`title.ilike.%${search}%,description.ilike.%${search}%`)
  }
  if (after) {
    q = q.or(`published_at.lt.${after[0]},and(published_at.eq.${after[0]},id.lt.${after[1]})`)
  }

  const { data, error } = await q
    .order('published_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1)

  if (error) {
    return NextResponse.json(
      { success: false, data: null, meta: {}, message: error.message, errors: {} },
      { status: 500 },
    )
  }

  const rows = (data ?? []) as unknown as AnnouncementRow[]
  const hasMore = rows.length > limit
  const sliced = rows.slice(0, limit)
  let nextCursor: string | null = null
  if (hasMore && sliced.length > 0) {
    const last = sliced[sliced.length - 1]
    nextCursor = Buffer.from(`${last.published_at}|${last.id}`, 'utf8').toString('base64url')
  }

  return NextResponse.json(
    {
      success: true,
      data: sliced.map((r) => presentAnnouncement(r)),
      meta: { next_cursor: nextCursor, has_more: hasMore },
      message: '',
      errors: {},
    },
    { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } },
  )
}
