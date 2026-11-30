import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { validateOptionalUrl } from '@/lib/exam-validation'
import { getExamDetail } from '../../route'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; topicId: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const { id, topicId } = await params
  const examId = Number(id)
  const tid = Number(topicId)

  const { data: existing } = await ctx.supabase
    .from('exam_topics')
    .select('id, title, drive_link, is_completed')
    .eq('id', tid)
    .eq('exam_id', examId)
    .maybeSingle()

  if (!existing) return jsonFail('Topic not found.', 404)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const patch: Record<string, unknown> = {}

  if (typeof body.is_completed === 'boolean') {
    patch.is_completed = body.is_completed
    patch.completed_at = body.is_completed ? new Date().toISOString() : null
  }

  if (body.title !== undefined) {
    const title = String(body.title ?? '').trim()
    if (!title) return jsonFail('Validation failed.', 422, { title: 'Topic title is required.' })
    if (title.length > 200) {
      return jsonFail('Validation failed.', 422, { title: 'Topic title can be at most 200 characters.' })
    }
    patch.title = title
  }

  if (body.drive_link !== undefined) {
    const drive = validateOptionalUrl(body.drive_link, 'Topic Drive link')
    if (drive.error) return jsonFail('Validation failed.', 422, { drive_link: drive.error })
    patch.drive_link = drive.value
  }

  if (Object.keys(patch).length === 0) {
    return jsonOk(await getExamDetail(ctx.supabase, examId))
  }

  const { error } = await ctx.supabase
    .from('exam_topics')
    .update(patch)
    .eq('id', tid)
    .eq('exam_id', examId)

  if (error) return jsonFail(error.message, 500)

  const detail = await getExamDetail(ctx.supabase, examId)
  const msg =
    typeof body.is_completed === 'boolean'
      ? detail?.status === 'completed'
        ? 'All topics completed! Exam marked as Completed.'
        : body.is_completed
          ? 'Topic marked as completed.'
          : 'Topic reopened.'
      : 'Topic updated.'

  return jsonOk(detail, msg)
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; topicId: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const { id, topicId } = await params
  const examId = Number(id)
  const tid = Number(topicId)

  const { error } = await ctx.supabase
    .from('exam_topics')
    .delete()
    .eq('id', tid)
    .eq('exam_id', examId)

  if (error) return jsonFail(error.message, 500)

  return jsonOk(await getExamDetail(ctx.supabase, examId), 'Topic removed.')
}
