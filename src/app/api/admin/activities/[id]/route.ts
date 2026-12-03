import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { ACTIVITY_SELECT, validateActivityPayload } from '@/lib/activities'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Activity not found.', 404)

  const { data: old } = await ctx.supabase
    .from('activities')
    .select(ACTIVITY_SELECT)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Activity not found.', 404)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const validated = validateActivityPayload(body)
  if (validated.errors || !validated.data) {
    return jsonFail('Validation failed.', 422, validated.errors ?? {})
  }

  const { data, error } = await ctx.supabase
    .from('activities')
    .update({
      ...validated.data,
      is_completed:
        validated.data.is_completed === undefined
          ? old.is_completed
          : validated.data.is_completed,
      updated_by: ctx.admin.id,
    })
    .eq('id', id)
    .select(ACTIVITY_SELECT)
    .single()

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'activity',
    entity_id: id,
    old_values: old,
    new_values: data,
  })

  return jsonOk(data, 'Activity updated.')
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Activity not found.', 404)

  const { data: old } = await ctx.supabase
    .from('activities')
    .select('id, is_completed')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Activity not found.', 404)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const nextCompleted =
    typeof body.is_completed === 'boolean' ? body.is_completed : !old.is_completed

  const { data, error } = await ctx.supabase
    .from('activities')
    .update({ is_completed: nextCompleted, updated_by: ctx.admin.id })
    .eq('id', id)
    .select(ACTIVITY_SELECT)
    .single()

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'activity',
    entity_id: id,
    old_values: { is_completed: old.is_completed },
    new_values: { is_completed: nextCompleted },
  })

  return jsonOk(data, nextCompleted ? 'Marked completed.' : 'Marked pending.')
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Activity not found.', 404)

  const { data: old } = await ctx.supabase
    .from('activities')
    .select('id, title, activity_date')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Activity not found.', 404)

  const { error } = await ctx.supabase
    .from('activities')
    .update({ deleted_at: new Date().toISOString(), updated_by: ctx.admin.id })
    .eq('id', id)

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'delete',
    entity: 'activity',
    entity_id: id,
    old_values: old,
  })

  return jsonOk(null, 'Activity deleted.')
}
