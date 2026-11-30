import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { validateOptionalUrl } from '@/lib/exam-validation'
import { getExamDetail } from '../route'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const examId = Number((await params).id)
  const { data: exam } = await ctx.supabase
    .from('exams')
    .select('id')
    .eq('id', examId)
    .is('deleted_at', null)
    .maybeSingle()

  if (!exam) return jsonFail('Exam not found.', 404)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const items = Array.isArray(body.topics) ? body.topics : [body]

  const { data: maxRow } = await ctx.supabase
    .from('exam_topics')
    .select('sort_order')
    .eq('exam_id', examId)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle()

  let nextOrder = (maxRow?.sort_order ?? 0) + 1
  const toInsert: Array<{ exam_id: number; title: string; drive_link: string | null; sort_order: number }> = []

  for (const raw of items) {
    const obj = (raw ?? {}) as Record<string, unknown>
    const title = String(obj.title ?? '').trim()
    if (!title) {
      if (items.length === 1) return jsonFail('Validation failed.', 422, { title: 'Topic title is required.' })
      continue
    }
    if (title.length > 200) {
      return jsonFail('Validation failed.', 422, { title: 'Topic title can be at most 200 characters.' })
    }
    const drive = validateOptionalUrl(obj.drive_link, 'Topic Drive link')
    if (drive.error) {
      return jsonFail('Validation failed.', 422, { drive_link: drive.error })
    }
    toInsert.push({ exam_id: examId, title, drive_link: drive.value, sort_order: nextOrder++ })
  }

  if (toInsert.length === 0) {
    return jsonFail('Validation failed.', 422, { title: 'Enter at least one topic.' })
  }

  const { error } = await ctx.supabase.from('exam_topics').insert(toInsert)
  if (error) return jsonFail(error.message, 500)

  return jsonOk(await getExamDetail(ctx.supabase, examId), 'Topic added.', {}, 201)
}
