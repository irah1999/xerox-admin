'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ExternalLink, ListChecks, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, ConfirmDialog, DataTable, Input, Select, type Column } from '@/components/ui'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { useDebounce } from '@/lib/useDebounce'
import { cn, fmtDateTime } from '@/lib/utils'
import ExamFormModal, { type ExamFormPayload } from './ExamFormModal'
import type { Exam } from './types'

export default function ExamsClient() {
  const router = useRouter()
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('id')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [editing, setEditing] = useState<Exam | null>(null)
  const [open, setOpen] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [del, setDel] = useState<Exam | null>(null)

  const q = useDebounce(search, 400)
  const sp = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    sort,
    order,
    ...(q ? { search: q } : {}),
    ...(status ? { status } : {}),
  })

  const { data, isFetching } = useQuery({
    queryKey: ['exams', sp.toString()],
    queryFn: () => apiFetch<Exam[]>(`/exams?${sp.toString()}`),
    placeholderData: keepPreviousData,
  })

  const save = useMutation({
    mutationFn: (v: ExamFormPayload) =>
      editing
        ? apiFetch<Exam>(`/exams/${editing.id}`, {
            method: 'PUT',
            body: JSON.stringify(v),
          })
        : apiFetch<Exam>('/exams', {
            method: 'POST',
            body: JSON.stringify(v),
          }),
    onSuccess: (res) => {
      toast.success(res.message)
      setOpen(false)
      qc.invalidateQueries({ queryKey: ['exams'] })
      if (!editing && res.data?.id) {
        router.push(`/admin/exam/${res.data.id}`)
      }
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setErrs(fields)
      else toast.error(message)
    },
  })

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/exams/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Exam deleted')
      setDel(null)
      qc.invalidateQueries({ queryKey: ['exams'] })
    },
    onError: (e) => toast.error(apiErrors(e).message),
  })

  const toggleSort = (k: string) => {
    if (sort === k) setOrder(order === 'asc' ? 'desc' : 'asc')
    else {
      setSort(k)
      setOrder('asc')
    }
    setPage(1)
  }

  const cols: Column<Exam>[] = [
    {
      key: 'title',
      header: 'Exam / Course',
      sortable: true,
      render: (r) => (
        <div>
          <p className="font-semibold text-primary hover:underline">{r.title}</p>
          {r.description && <p className="line-clamp-1 text-xs text-muted">{r.description}</p>}
        </div>
      ),
    },
    {
      key: 'progress',
      header: 'Topics Progress',
      render: (r) => {
        const pct = r.total_topics ? Math.round((r.completed_topics / r.total_topics) * 100) : 0
        return (
          <div className="min-w-36 space-y-1">
            <div className="flex justify-between text-xs">
              <span>
                {r.completed_topics} / {r.total_topics} topics
              </span>
              <span className="text-muted">{pct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
              <div
                className={cn(
                  'h-full transition-all',
                  r.status === 'completed' ? 'bg-success' : 'bg-primary',
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      },
    },
    {
      key: 'drive_link',
      header: 'Course Drive',
      render: (r) =>
        r.drive_link ? (
          <a
            href={r.drive_link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-primary hover:bg-accent"
          >
            <ExternalLink className="size-3.5" /> Open Drive
          </a>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      key: 'status',
      header: 'Status & Completed Date',
      sortable: true,
      render: (r) =>
        r.status === 'completed' ? (
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success">
              <CheckCircle2 className="size-3.5" /> Completed
            </span>
            {r.completed_at && (
              <p className="mt-0.5 text-xs text-muted">{fmtDateTime(r.completed_at)}</p>
            )}
          </div>
        ) : (
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-primary">
            In Progress
          </span>
        ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (r) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            size="sm"
            variant="outline"
            aria-label="Open topics"
            onClick={() => router.push(`/admin/exam/${r.id}`)}
          >
            <ListChecks className="size-4" /> Topics
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Edit"
            onClick={() => {
              setEditing(r)
              setErrs({})
              setOpen(true)
            }}
          >
            <Pencil className="size-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Delete"
            className="text-danger"
            onClick={() => setDel(r)}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            className="pl-9"
            placeholder="Search exam title or notes"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
        <Button
          onClick={() => {
            setEditing(null)
            setErrs({})
            setOpen(true)
          }}
        >
          <Plus className="size-4" /> Add Exam
        </Button>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-muted">
          Status
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </Select>
        </label>
      </Card>

      <DataTable
        columns={cols}
        rows={data?.data ?? []}
        loading={isFetching}
        sort={sort}
        order={order}
        onSort={toggleSort}
        onRowClick={(r) => router.push(`/admin/exam/${r.id}`)}
        page={page}
        pages={data?.meta.pages ?? 1}
        total={data?.meta.total ?? 0}
        limit={limit}
        onPage={setPage}
        onLimit={(l) => {
          setLimit(l)
          setPage(1)
        }}
      />

      <ExamFormModal
        open={open}
        item={editing}
        serverErrors={errs}
        busy={save.isPending}
        onClose={() => setOpen(false)}
        onSubmit={(v) => {
          setErrs({})
          save.mutate(v)
        }}
      />

      <ConfirmDialog
        open={!!del}
        title="Delete exam"
        message={`Delete "${del?.title}" and all its topics? This cannot be undone.`}
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate(del.id)}
        onClose={() => setDel(null)}
      />
    </div>
  )
}
