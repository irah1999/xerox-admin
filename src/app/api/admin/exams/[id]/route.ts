import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { validateOptionalUrl } from '@/lib/exam-validation'

export async function getExamDetail(
  supabase: NonNullable<Awaited<ReturnType<typeof requireAdmin>>>['supabase'],
  id: number,
) {
  const { data: exam } = await supabase
    .from('exams')
    .select('id, title, description, drive_link, status, completed_at, created_at, updated_at')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!exam) return null

  const { data: topics } = await supabase
    .from('exam_topics')
    .select('id, exam_id, sort_order, title, drive_link, is_completed, completed_at, created_at, updated_at')
    .eq('exam_id', id)
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true })

  const list = topics ?? []
  return {
    ...exam,
    total_topics: list.length,
    completed_topics: list.filter((t) => t.is_completed).length,
    topics: list,
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Exam not found.', 404)

  const detail = await getExamDetail(ctx.supabase, id)
  return detail ? jsonOk(detail) : jsonFail('Exam not found.', 404)
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Exam not found.', 404)

  const { data: old } = await ctx.supabase
    .from('exams')
    .select('id, title, description, drive_link')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Exam not found.', 404)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const title = String(body.title ?? '').trim()
  const description = String(body.description ?? '').trim()
  const commonDrive = validateOptionalUrl(body.drive_link, 'Common Drive link')

  const errors: Record<string, string> = {}
  if (!title) errors.title = 'Exam title is required.'
  else if (title.length > 150) errors.title = 'Title can be at most 150 characters.'
  if (description.length > 500) errors.description = 'Description can be at most 500 characters.'
  if (commonDrive.error) errors.drive_link = commonDrive.error

  if (Object.keys(errors).length > 0) return jsonFail('Validation failed.', 422, errors)

  const { error } = await ctx.supabase
    .from('exams')
    .update({
      title,
      description: description || null,
      drive_link: commonDrive.value,
      updated_by: ctx.admin.id,
    })
    .eq('id', id)

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'exam',
    entity_id: id,
    old_values: old,
    new_values: { title, description: description || null, drive_link: commonDrive.value },
  })

  return jsonOk(await getExamDetail(ctx.supabase, id), 'Exam updated.')
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Exam not found.', 404)

  const { data: old } = await ctx.supabase
    .from('exams')
    .select('id, title')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Exam not found.', 404)

  const { error } = await ctx.supabase
    .from('exams')
    .update({ deleted_at: new Date().toISOString(), updated_by: ctx.admin.id })
    .eq('id', id)

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'delete',
    entity: 'exam',
    entity_id: id,
    old_values: old,
  })

  return jsonOk(null, 'Exam deleted.')
}
