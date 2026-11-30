'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  ListPlus,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, ConfirmDialog, Field, Input, Modal, Textarea } from '@/components/ui'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { cn, fmtDateTime } from '@/lib/utils'
import ExamFormModal, { type ExamFormPayload } from './ExamFormModal'
import type { ExamDetail, ExamTopic } from './types'

export default function ExamDetailClient({ examId }: { examId: number }) {
  const qc = useQueryClient()
  const [newTitle, setNewTitle] = useState('')
  const [newDrive, setNewDrive] = useState('')
  const [addErrs, setAddErrs] = useState<Record<string, string>>({})
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkText, setBulkText] = useState('')

  const [editExamOpen, setEditExamOpen] = useState(false)
  const [examErrs, setExamErrs] = useState<Record<string, string>>({})

  const [editTopic, setEditTopic] = useState<ExamTopic | null>(null)
  const [tTitle, setTTitle] = useState('')
  const [tDrive, setTDrive] = useState('')
  const [tErrs, setTErrs] = useState<Record<string, string>>({})

  const [delTopic, setDelTopic] = useState<ExamTopic | null>(null)

  const { data: exam, isLoading } = useQuery({
    queryKey: ['exam', examId],
    queryFn: async () => (await apiFetch<ExamDetail>(`/exams/${examId}`)).data,
  })

  const syncDetail = (detail?: ExamDetail | null) => {
    if (detail) qc.setQueryData(['exam', examId], detail)
    qc.invalidateQueries({ queryKey: ['exams'] })
  }

  const updateExam = useMutation({
    mutationFn: (v: ExamFormPayload) =>
      apiFetch<ExamDetail>(`/exams/${examId}`, {
        method: 'PUT',
        body: JSON.stringify(v),
      }),
    onSuccess: (res) => {
      toast.success(res.message)
      setEditExamOpen(false)
      syncDetail(res.data)
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setExamErrs(fields)
      else toast.error(message)
    },
  })

  const addTopic = useMutation({
    mutationFn: (payload: { title?: string; drive_link?: string; topics?: Array<{ title: string; drive_link?: string }> }) =>
      apiFetch<ExamDetail>(`/exams/${examId}/topics`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      toast.success(res.message)
      setNewTitle('')
      setNewDrive('')
      setBulkText('')
      setBulkOpen(false)
      setAddErrs({})
      syncDetail(res.data)
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setAddErrs(fields)
      else toast.error(message)
    },
  })

  const toggleTopic = useMutation({
    mutationFn: (t: ExamTopic) =>
      apiFetch<ExamDetail>(`/exams/${examId}/topics/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_completed: !t.is_completed }),
      }),
    onSuccess: (res) => {
      toast.success(res.message)
      syncDetail(res.data)
    },
    onError: (e) => toast.error(apiErrors(e).message),
  })

  const saveTopicEdit = useMutation({
    mutationFn: () =>
      apiFetch<ExamDetail>(`/exams/${examId}/topics/${editTopic?.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: tTitle.trim(), drive_link: tDrive.trim() }),
      }),
    onSuccess: (res) => {
      toast.success(res.message)
      setEditTopic(null)
      syncDetail(res.data)
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setTErrs(fields)
      else toast.error(message)
    },
  })

  const removeTopic = useMutation({
    mutationFn: (topicId: number) =>
      apiFetch<ExamDetail>(`/exams/${examId}/topics/${topicId}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast.success(res.message)
      setDelTopic(null)
      syncDetail(res.data)
    },
    onError: (e) => toast.error(apiErrors(e).message),
  })

  if (isLoading || !exam) {
    return <div className="skeleton h-64" />
  }

  const pct = exam.total_topics ? Math.round((exam.completed_topics / exam.total_topics) * 100) : 0

  return (
    <div className="space-y-5">
      <Link href="/admin/exam" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> All Exams
      </Link>

      {/* Exam Course Header + Common Drive Link */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold">{exam.title}</h2>
              {exam.status === 'completed' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
                  <CheckCircle2 className="size-3.5" /> Completed
                  {exam.completed_at ? ` · ${fmtDateTime(exam.completed_at)}` : ''}
                </span>
              ) : (
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-primary">
                  In Progress
                </span>
              )}
            </div>
            {exam.description && <p className="text-sm text-muted">{exam.description}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {exam.drive_link && (
              <a
                href={exam.drive_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-fg hover:opacity-90"
              >
                <ExternalLink className="size-4" /> Open Common Course Drive
              </a>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setExamErrs({})
                setEditExamOpen(true)
              }}
            >
              <Pencil className="size-4" /> Edit Course
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-medium">
            <span>
              Progress: {exam.completed_topics} of {exam.total_topics} topics completed
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-border">
            <div
              className={cn(
                'h-full transition-all',
                exam.status === 'completed' ? 'bg-success' : 'bg-primary',
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </Card>

      {/* Add Topic Card */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Add Topic</h3>
          <Button size="sm" variant="outline" onClick={() => setBulkOpen((v) => !v)}>
            <ListPlus className="size-4" /> {bulkOpen ? 'Single Add' : 'Bulk Add Topics'}
          </Button>
        </div>

        {bulkOpen ? (
          <div className="space-y-2">
            <Textarea
              rows={4}
              placeholder={'Paste multiple topics (one per line), e.g.\nPolity\nEconomy\nCurrent Affairs'}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
            />
            <div className="flex justify-end">
              <Button
                loading={addTopic.isPending}
                onClick={() => {
                  const list = bulkText
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((title) => ({ title }))
                  addTopic.mutate({ topics: list })
                }}
              >
                <Plus className="size-4" /> Add All Topics
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setAddErrs({})
              addTopic.mutate({ title: newTitle, drive_link: newDrive })
            }}
            className="space-y-3"
            noValidate
          >
            <Field label="Topic Name" required error={addErrs.title}>
              <Input
                maxLength={200}
                placeholder="e.g. Topic 1: Indian Polity"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </Field>
            <Field label="Topic Drive Link" error={addErrs.drive_link}>
              <Input
                type="url"
                maxLength={500}
                placeholder="https://drive.google.com/... (optional)"
                value={newDrive}
                onChange={(e) => setNewDrive(e.target.value)}
              />
            </Field>
            <div className="flex justify-end">
              <Button type="submit" loading={addTopic.isPending}>
                <Plus className="size-4" /> Add Topic
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Step-by-Step Topic Checklist */}
      <div className="space-y-2.5">
        {exam.topics.length === 0 ? (
          <Card className="p-10 text-center text-sm text-muted">
            No topics added yet. Add your study topics above.
          </Card>
        ) : (
          exam.topics.map((t, idx) => (
            <Card
              key={t.id}
              className={cn(
                'flex flex-col gap-3 p-4 transition sm:flex-row sm:items-center sm:justify-between',
                t.is_completed && 'bg-accent/40 opacity-60',
              )}
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={t.is_completed}
                  disabled={toggleTopic.isPending}
                  onChange={() => toggleTopic.mutate(t)}
                  aria-label={`Mark ${t.title} as ${t.is_completed ? 'incomplete' : 'completed'}`}
                  className="mt-1 size-5 shrink-0 cursor-pointer accent-[var(--primary)]"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                      Step {idx + 1}
                    </span>
                    <p className={cn('font-medium', t.is_completed && 'line-through text-muted')}>
                      {t.title}
                    </p>
                    {t.is_completed && t.completed_at && (
                      <span className="text-xs text-success">
                        Completed · {fmtDateTime(t.completed_at)}
                      </span>
                    )}
                  </div>
                  {t.drive_link && (
                    <div>
                      <a
                        href={t.drive_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline"
                      >
                        <ExternalLink className="size-3.5" /> Open Topic Drive Link
                      </a>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Edit topic"
                  onClick={() => {
                    setEditTopic(t)
                    setTTitle(t.title)
                    setTDrive(t.drive_link ?? '')
                    setTErrs({})
                  }}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger"
                  aria-label="Delete topic"
                  onClick={() => setDelTopic(t)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Edit Exam Modal */}
      <ExamFormModal
        open={editExamOpen}
        item={exam}
        serverErrors={examErrs}
        busy={updateExam.isPending}
        onClose={() => setEditExamOpen(false)}
        onSubmit={(v) => {
          setExamErrs({})
          updateExam.mutate(v)
        }}
      />

      {/* Edit Topic Modal */}
      <Modal open={!!editTopic} onClose={() => setEditTopic(null)} title="Edit Topic">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setTErrs({})
            saveTopicEdit.mutate()
          }}
          className="space-y-4"
          noValidate
        >
          <Field label="Topic Name" required error={tErrs.title}>
            <Input
              maxLength={200}
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              autoFocus
            />
          </Field>
          <Field label="Topic Drive Link" error={tErrs.drive_link}>
            <Input
              type="url"
              maxLength={500}
              placeholder="https://drive.google.com/..."
              value={tDrive}
              onChange={(e) => setTDrive(e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditTopic(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveTopicEdit.isPending}>
              Update
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!delTopic}
        title="Delete topic"
        message={`Remove topic "${delTopic?.title}"?`}
        loading={removeTopic.isPending}
        onConfirm={() => delTopic && removeTopic.mutate(delTopic.id)}
        onClose={() => setDelTopic(null)}
      />
    </div>
  )
}
