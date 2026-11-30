import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { parsePageParams } from '@/lib/tickets-query'

const SORT_COLS = new Set(['id', 'name', 'is_published', 'created_at'])

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams

  // Dropdown mode: return all active/published branches for Ticket select
  if (sp.get('all') === '1') {
    let q = ctx.supabase
      .from('branches')
      .select('id, name, is_published')
      .is('deleted_at', null)
      .order('name', { ascending: true })
    if (sp.get('published') === '1') {
      q = q.eq('is_published', true)
    }
    const { data, error } = await q
    if (error) return jsonFail(error.message, 500)
    return jsonOk(data ?? [])
  }

  const [page, limit] = parsePageParams(sp)
  const sortParam = sp.get('sort') ?? 'id'
  const sort = SORT_COLS.has(sortParam) ? sortParam : 'id'
  const ascending = sp.get('order')?.toLowerCase() === 'asc'

  let q = ctx.supabase
    .from('branches')
    .select('id, name, is_published, created_at, updated_at', { count: 'exact' })
    .is('deleted_at', null)

  const search = (sp.get('search') ?? '').trim().replace(/[,%()]/g, '')
  if (search) q = q.ilike('name', `%${search}%`)

  const status = sp.get('status')
  if (status === 'published') q = q.eq('is_published', true)
  else if (status === 'unpublished') q = q.eq('is_published', false)

  const from = (page - 1) * limit
  const to = from + limit - 1

  const { data, count, error } = await q
    .order(sort, { ascending })
    .order('id', { ascending: false })
    .range(from, to)

  if (error) return jsonFail(error.message, 500)
  const total = count ?? 0

  return jsonOk(data ?? [], '', {
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
  })
}

export async function POST(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const name = String(body.name ?? '').trim()
  const isPublished = body.is_published === undefined ? true : Boolean(body.is_published)

  const errors: Record<string, string> = {}
  if (!name) errors.name = 'Branch name is required.'
  else if (name.length > 100) errors.name = 'Branch name can be at most 100 characters.'

  if (!errors.name) {
    const { count } = await ctx.supabase
      .from('branches')
      .select('id', { count: 'exact', head: true })
      .ilike('name', name)
      .is('deleted_at', null)
    if ((count ?? 0) > 0) {
      errors.name = 'This branch name already exists.'
    }
  }

  if (Object.keys(errors).length > 0) {
    return jsonFail('Validation failed.', 422, errors)
  }

  const { data, error } = await ctx.supabase
    .from('branches')
    .insert({
      name,
      is_published: isPublished,
      created_by: ctx.admin.id,
    })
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
    action: 'create',
    entity: 'branch',
    entity_id: data.id,
    new_values: { name, is_published: isPublished },
  })

  return jsonOk(data, 'Branch created.', {}, 201)
}
