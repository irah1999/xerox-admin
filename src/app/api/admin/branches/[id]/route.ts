import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Branch not found.', 404)

  const { data: old } = await ctx.supabase
    .from('branches')
    .select('id, name, is_published')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Branch not found.', 404)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const name = String(body.name ?? '').trim()
  const isPublished =
    body.is_published === undefined ? old.is_published : Boolean(body.is_published)

  const errors: Record<string, string> = {}
  if (!name) errors.name = 'Branch name is required.'
  else if (name.length > 100) errors.name = 'Branch name can be at most 100 characters.'

  if (!errors.name) {
    const { count } = await ctx.supabase
      .from('branches')
      .select('id', { count: 'exact', head: true })
      .ilike('name', name)
      .is('deleted_at', null)
      .neq('id', id)
    if ((count ?? 0) > 0) {
      errors.name = 'This branch name already exists.'
    }
  }

  if (Object.keys(errors).length > 0) {
    return jsonFail('Validation failed.', 422, errors)
  }

  const { data, error } = await ctx.supabase
    .from('branches')
    .update({
      name,
      is_published: isPublished,
      updated_by: ctx.admin.id,
    })
    .eq('id', id)
    .select('id, name, is_published, created_at, updated_at')
    .single()

  if (error) {
    if (error.code === '23505') {
      return jsonFail('Validation failed.', 422, { name: 'This branch name already exists.' })
    }
    return jsonFail(error.message, 500)
  }

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'branch',
    entity_id: id,
    old_values: { name: old.name, is_published: old.is_published },
    new_values: { name, is_published: isPublished },
  })

  return jsonOk(data, 'Branch updated.')
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Branch not found.', 404)

  const { data: old } = await ctx.supabase
    .from('branches')
    .select('id, name, is_published')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Branch not found.', 404)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const nextPub =
    typeof body.is_published === 'boolean' ? body.is_published : !old.is_published

  const { data, error } = await ctx.supabase
    .from('branches')
    .update({ is_published: nextPub, updated_by: ctx.admin.id })
    .eq('id', id)
    .select('id, name, is_published, created_at, updated_at')
    .single()

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'branch',
    entity_id: id,
    old_values: { is_published: old.is_published },
    new_values: { is_published: nextPub },
  })

  return jsonOk(data, nextPub ? 'Branch published.' : 'Branch unpublished.')
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Branch not found.', 404)

  const { data: old } = await ctx.supabase
    .from('branches')
    .select('id, name')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Branch not found.', 404)

  const { error } = await ctx.supabase
    .from('branches')
    .update({ deleted_at: new Date().toISOString(), updated_by: ctx.admin.id })
    .eq('id', id)

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'delete',
    entity: 'branch',
    entity_id: id,
    old_values: { name: old.name },
  })

  return jsonOk(null, 'Branch deleted.')
}
