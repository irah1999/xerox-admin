import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { validateOptionalUrl } from '@/lib/exam-validation'
import { parsePageParams } from '@/lib/tickets-query'

const SORT_COLS = new Set(['id', 'title', 'status', 'completed_at', 'created_at'])

type ExamTopicMini = { id: number; is_completed: boolean }

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams
  const [page, limit] = parsePageParams(sp)
  const sortParam = sp.get('sort') ?? 'id'
  const sort = SORT_COLS.has(sortParam) ? sortParam : 'id'
  const ascending = sp.get('order')?.toLowerCase() === 'asc'

  let q = ctx.supabase
    .from('exams')
    .select(
      'id, title, description, drive_link, status, completed_at, created_at, updated_at, exam_topics(id, is_completed)',
      { count: 'exact' },
    )
    .is('deleted_at', null)

  const search = (sp.get('search') ?? '').trim().replace(/[,%()]/g, '')
  if (search) q = q.or(`title.ilike.%${search}%,description.ilike.%${search}%`)

  const status = sp.get('status')
  if (status === 'in_progress' || status === 'completed') {
    q = q.eq('status', status)
  }

  const from = (page - 1) * limit
  const to = from + limit - 1

  const { data, count, error } = await q
    .order(sort, { ascending })
    .order('id', { ascending: false })
    .range(from, to)

  if (error) return jsonFail(error.message, 500)

  const rows = (data ?? []).map((r) => {
    const topics = (r.exam_topics ?? []) as ExamTopicMini[]
    const total_topics = topics.length
    const completed_topics = topics.filter((t) => t.is_completed).length
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      drive_link: r.drive_link,
      status: r.status,
      completed_at: r.completed_at,
      created_at: r.created_at,
      updated_at: r.updated_at,
      total_topics,
      completed_topics,
    }
  })

  const total = count ?? 0
  return jsonOk(rows, '', { page, limit, total, pages: Math.ceil(total / limit) })
}

export async function POST(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const title = String(body.title ?? '').trim()
  const description = String(body.description ?? '').trim()
  const commonDrive = validateOptionalUrl(body.drive_link, 'Common Drive link')
  const rawTopics = Array.isArray(body.topics) ? body.topics : []

  const errors: Record<string, string> = {}
  if (!title) errors.title = 'Exam title is required.'
  else if (title.length > 150) errors.title = 'Title can be at most 150 characters.'
  if (description.length > 500) errors.description = 'Description can be at most 500 characters.'
  if (commonDrive.error) errors.drive_link = commonDrive.error

  const cleanTopics: Array<{ title: string; drive_link: string | null; sort_order: number }> = []
  for (let i = 0; i < rawTopics.length; i++) {
    const item = (rawTopics[i] ?? {}) as Record<string, unknown>
    const tTitle = String(item.title ?? '').trim()
    if (!tTitle) continue
    if (tTitle.length > 200) {
      errors[`topics.${i}.title`] = 'Topic title can be at most 200 characters.'
      break
    }
    const tDrive = validateOptionalUrl(item.drive_link, `Topic ${i + 1} Drive link`)
    if (tDrive.error) {
      errors[`topics.${i}.drive_link`] = tDrive.error
      break
    }
    cleanTopics.push({ title: tTitle, drive_link: tDrive.value, sort_order: cleanTopics.length + 1 })
  }

  if (Object.keys(errors).length > 0) {
    return jsonFail('Validation failed.', 422, errors)
  }

  const { data: exam, error: examErr } = await ctx.supabase
    .from('exams')
    .insert({
      title,
      description: description || null,
      drive_link: commonDrive.value,
      created_by: ctx.admin.id,
    })
    .select('id, title, description, drive_link, status, completed_at, created_at, updated_at')
    .single()

  if (examErr || !exam) return jsonFail(examErr?.message || 'Could not create exam.', 500)

  if (cleanTopics.length > 0) {
    const { error: topErr } = await ctx.supabase
      .from('exam_topics')
      .insert(cleanTopics.map((t) => ({ ...t, exam_id: exam.id })))
    if (topErr) {
      await ctx.supabase.from('exams').delete().eq('id', exam.id)
      return jsonFail(topErr.message, 500)
    }
  }

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'create',
    entity: 'exam',
    entity_id: exam.id,
    new_values: { title, topics_count: cleanTopics.length },
  })

  return jsonOk(
    { ...exam, total_topics: cleanTopics.length, completed_topics: 0 },
    'Exam created.',
    {},
    201,
  )
}
