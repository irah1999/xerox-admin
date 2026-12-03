import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { ACTIVITY_SELECT, fetchActivities, validateActivityPayload } from '@/lib/activities'

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  try {
    const rows = await fetchActivities(ctx.supabase, request.nextUrl.searchParams)
    return jsonOk(rows, '', { total: rows.length })
  } catch (e) {
    return jsonFail((e as Error).message, 500)
  }
}

export async function POST(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const validated = validateActivityPayload(body)
  if (validated.errors || !validated.data) {
    return jsonFail('Validation failed.', 422, validated.errors ?? {})
  }

  const { data, error } = await ctx.supabase
    .from('activities')
    .insert({
      ...validated.data,
      is_completed: validated.data.is_completed ?? false,
      created_by: ctx.admin.id,
    })
    .select(ACTIVITY_SELECT)
    .single()

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'create',
    entity: 'activity',
    entity_id: data.id,
    new_values: data,
  })

  return jsonOk(data, 'Activity saved.', {}, 201)
}
