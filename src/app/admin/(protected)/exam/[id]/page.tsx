import { notFound } from 'next/navigation'
import ExamDetailClient from '@/features/exam/ExamDetailClient'

export default async function ExamDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) notFound()
  return <ExamDetailClient examId={id} />
}
