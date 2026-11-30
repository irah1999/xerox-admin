import { NextRequest } from 'next/server'
import { revalidatePath } from 'next/cache'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { presentAnnouncement, type AnnouncementRow } from '@/lib/format'
import { deleteMediaFiles, validateAndProcessImage } from '@/lib/image'

const DESC_MAX = 500
const SELECT_COLS =
  'id, slug, title, description, media_id, is_published, published_at, created_at, updated_at, media(disk_path, thumb_path, large_path, webp_path)'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  const { data } = await ctx.supabase
    .from('announcements')
    .select(SELECT_COLS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  return data
    ? jsonOk(presentAnnouncement(data as unknown as AnnouncementRow, true))
    : jsonFail('Announcement not found.', 404)
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  const { data: old } = await ctx.supabase
    .from('announcements')
    .select('id, slug, title, description, media_id, is_published')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Announcement not found.', 404)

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

  let newMediaId: number | null = null
  if (file instanceof File && file.size > 0) {
    if (Object.keys(errors).length > 0) {
      return jsonFail('Validation failed.', 422, errors)
    }
    const processed = await validateAndProcessImage(file, ctx.supabase)
    if (processed.error || !processed.media) {
      return jsonFail('Validation failed.', 422, { image: processed.error || 'Invalid image.' })
    }
    const { data: mRow, error: mErr } = await ctx.supabase
      .from('media')
      .insert({ ...processed.media, created_by: ctx.admin.id })
      .select('id')
      .single()
    if (mErr || !mRow) return jsonFail(mErr?.message || 'Could not save media.', 500)
    newMediaId = mRow.id
  } else if (Object.keys(errors).length > 0) {
    return jsonFail('Validation failed.', 422, errors)
  }

  const { data: updated, error: updErr } = await ctx.supabase
    .from('announcements')
    .update({
      title,
      description: description || null,
      is_published: isPublished,
      updated_by: ctx.admin.id,
      ...(newMediaId ? { media_id: newMediaId } : {}),
    })
    .eq('id', id)
    .select(SELECT_COLS)
    .single()

  if (updErr || !updated) {
    if (newMediaId) await deleteMediaFiles(ctx.supabase, newMediaId)
    return jsonFail(updErr?.message || 'Could not update announcement.', 500)
  }

  if (newMediaId && old.media_id) {
    await deleteMediaFiles(ctx.supabase, old.media_id)
  }

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'announcement',
    entity_id: id,
    old_values: { title: old.title, description: old.description, is_published: old.is_published },
    new_values: { title, description: description || null, is_published: isPublished },
  })

  revalidatePath('/')
  revalidatePath(`/a/${old.slug}`)

  return jsonOk(presentAnnouncement(updated as unknown as AnnouncementRow, true), 'Announcement updated.')
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  const { data: old } = await ctx.supabase
    .from('announcements')
    .select('id, slug, title, media_id')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Announcement not found.', 404)

  const { error } = await ctx.supabase
    .from('announcements')
    .update({ deleted_at: new Date().toISOString(), updated_by: ctx.admin.id })
    .eq('id', id)

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'delete',
    entity: 'announcement',
    entity_id: id,
    old_values: { title: old.title },
  })

  revalidatePath('/')
  revalidatePath(`/a/${old.slug}`)

  return jsonOk(null, 'Announcement deleted.')
}
