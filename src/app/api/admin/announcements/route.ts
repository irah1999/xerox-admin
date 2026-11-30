import { NextRequest } from 'next/server'
import { revalidatePath } from 'next/cache'
import { jsonFail, jsonOk, requireAdmin, validDate } from '@/lib/admin-guard'
import { generateSlug, presentAnnouncement, type AnnouncementRow } from '@/lib/format'
import { deleteMediaFiles, validateAndProcessImage } from '@/lib/image'
import { parsePageParams } from '@/lib/tickets-query'

const DESC_MAX = 500
const SORT_COLS = new Set(['id', 'title', 'published_at', 'created_at'])
const SELECT_COLS =
  'id, slug, title, description, is_published, published_at, created_at, updated_at, media(disk_path, thumb_path, large_path, webp_path)'

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams
  const [page, limit] = parsePageParams(sp)
  const sortParam = sp.get('sort') ?? 'published_at'
  const sort = SORT_COLS.has(sortParam) ? sortParam : 'published_at'
  const ascending = sp.get('order')?.toLowerCase() === 'asc'

  let q = ctx.supabase
    .from('announcements')
    .select(SELECT_COLS, { count: 'exact' })
    .is('deleted_at', null)

  const search = (sp.get('search') ?? '').trim().replace(/[,%()]/g, '')
  if (search) q = q.or(`title.ilike.%${search}%,description.ilike.%${search}%`)

  const status = sp.get('status')
  if (status === 'published') q = q.eq('is_published', true)
  else if (status === 'draft') q = q.eq('is_published', false)

  const from = validDate(sp.get('date_from'))
  if (from) q = q.gte('published_at', `${from}T00:00:00.000Z`)

  const to = validDate(sp.get('date_to'))
  if (to) q = q.lte('published_at', `${to}T23:59:59.999Z`)

  const rangeFrom = (page - 1) * limit
  const rangeTo = rangeFrom + limit - 1

  const { data, count, error } = await q
    .order(sort, { ascending })
    .order('id', { ascending: false })
    .range(rangeFrom, rangeTo)

  if (error) return jsonFail(error.message, 500)
  const total = count ?? 0

  return jsonOk(
    (data as unknown as AnnouncementRow[]).map((r) => presentAnnouncement(r, true)),
    '',
    { page, limit, total, pages: Math.ceil(total / limit) },
  )
}

export async function POST(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const fd = await request.formData().catch(() => null)
  if (!fd) return jsonFail('Invalid form data.', 400)

  const title = String(fd.get('title') ?? '').trim()
  const description = String(fd.get('description') ?? '').trim()
  const rawPub = fd.get('is_published')
  const isPublished = rawPub === null ? true : ['1', 'true', 'on'].includes(String(rawPub))
  const file = fd.get('image')

  const errors: Record<string, string> = {}
  if (!title) errors.title = 'Title is required.'
  else if (title.length > 25) errors.title = 'Title can be at most 25 characters.'
  if (description.length > DESC_MAX) errors.description = `Description can be at most ${DESC_MAX} characters.`
  if (!(file instanceof File) || file.size <= 0) errors.image = 'Image is required.'

  if (Object.keys(errors).length > 0) {
    return jsonFail('Validation failed.', 422, errors)
  }

  const processed = await validateAndProcessImage(file as File, ctx.supabase)
  if (processed.error || !processed.media) {
    return jsonFail('Validation failed.', 422, { image: processed.error || 'Invalid image.' })
  }

  const { data: mediaRow, error: mediaErr } = await ctx.supabase
    .from('media')
    .insert({ ...processed.media, created_by: ctx.admin.id })
    .select('id')
    .single()

  if (mediaErr || !mediaRow) {
    return jsonFail(mediaErr?.message || 'Could not save media.', 500)
  }

  const slug = generateSlug(title)
  const { data: ann, error: annErr } = await ctx.supabase
    .from('announcements')
    .insert({
      slug,
      title,
      description: description || null,
      media_id: mediaRow.id,
      is_published: isPublished,
      published_at: new Date().toISOString(),
      created_by: ctx.admin.id,
    })
    .select(SELECT_COLS)
    .single()

  if (annErr || !ann) {
    await deleteMediaFiles(ctx.supabase, mediaRow.id)
    return jsonFail(annErr?.message || 'Could not save announcement.', 500)
  }

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'create',
    entity: 'announcement',
    entity_id: ann.id,
    new_values: { title, description: description || null, is_published: isPublished },
  })

  revalidatePath('/')
  revalidatePath(`/a/${slug}`)

  return jsonOk(presentAnnouncement(ann as unknown as AnnouncementRow, true), 'Announcement published.', {}, 201)
}
