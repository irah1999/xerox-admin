'use client'

import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, ConfirmDialog, DataTable, Input, Select, type Column } from '@/components/ui'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { useDebounce } from '@/lib/useDebounce'
import { cn, fmtDateTime } from '@/lib/utils'
import AnnouncementForm from './AnnouncementForm'
import type { Announcement } from './types'

export default function AnnouncementsClient() {
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('published_at')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [f, setF] = useState({ status: '', date_from: '', date_to: '' })
  const [editing, setEditing] = useState<Announcement | null>(null)
  const [open, setOpen] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [del, setDel] = useState<Announcement | null>(null)
  const q = useDebounce(search, 400)

  const sp = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    sort,
    order,
    ...(q ? { search: q } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.date_from ? { date_from: f.date_from } : {}),
    ...(f.date_to ? { date_to: f.date_to } : {}),
  })

  const { data, isFetching } = useQuery({
    queryKey: ['announcements', sp.toString()],
    queryFn: () => apiFetch<Announcement[]>(`/announcements?${sp.toString()}`),
    placeholderData: keepPreviousData,
  })

  const save = useMutation({
    mutationFn: (fd: FormData) =>
      apiFetch<Announcement>(editing ? `/announcements/${editing.id}` : '/announcements', {
        method: 'POST',
        body: fd,
      }),
    onSuccess: () => {
      toast.success(editing ? 'Announcement updated' : 'Announcement published')
      setOpen(false)
      qc.invalidateQueries({ queryKey: ['announcements'] })
      qc.invalidateQueries({ queryKey: ['featured'] })
      qc.invalidateQueries({ queryKey: ['feed'] })
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setErrs(fields)
      else toast.error(message)
    },
  })

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/announcements/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Announcement deleted')
      setDel(null)
      qc.invalidateQueries({ queryKey: ['announcements'] })
      qc.invalidateQueries({ queryKey: ['featured'] })
      qc.invalidateQueries({ queryKey: ['feed'] })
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
  const setFilter = (k: keyof typeof f, v: string) => {
    setF({ ...f, [k]: v })
    setPage(1)
  }

  const cols: Column<Announcement>[] = [
    {
      key: 'image',
      header: 'Image',
      render: (r) => (
        <img src={r.thumb} alt="" loading="lazy" className="h-12 w-20 rounded-md object-cover" />
      ),
    },
    {
      key: 'title',
      header: 'Title',
      sortable: true,
      render: (r) => <span className="font-medium">{r.title}</span>,
    },
    {
      key: 'description',
      header: 'Description',
      className: 'max-w-xs',
      render: (r) => <span className="line-clamp-2 text-muted">{r.description || '-'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-xs font-medium',
            r.is_published ? 'bg-success/10 text-success' : 'bg-muted/20 text-muted',
          )}
        >
          {r.is_published ? 'Published' : 'Draft'}
        </span>
      ),
    },
    {
      key: 'published_at',
      header: 'Posted',
      sortable: true,
      render: (r) => fmtDateTime(r.published_at),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (r) => (
        <div className="flex justify-end gap-1">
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
            placeholder="Search title or description"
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
          <Plus className="size-4" /> Add Announcement
        </Button>
      </div>
      <Card className="grid gap-3 p-4 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-muted">
          Status
          <Select value={f.status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">All</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </Select>
        </label>
        <label className="space-y-1 text-xs text-muted">
          From
          <Input
            type="date"
            value={f.date_from}
            onChange={(e) => setFilter('date_from', e.target.value)}
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          To
          <Input
            type="date"
            value={f.date_to}
            onChange={(e) => setFilter('date_to', e.target.value)}
          />
        </label>
      </Card>
      <DataTable
        columns={cols}
        rows={data?.data ?? []}
        loading={isFetching}
        sort={sort}
        order={order}
        onSort={toggleSort}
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
      <AnnouncementForm
        open={open}
        item={editing}
        serverErrors={errs}
        busy={save.isPending}
        onClose={() => setOpen(false)}
        onSubmit={(fd) => {
          setErrs({})
          save.mutate(fd)
        }}
      />
      <ConfirmDialog
        open={!!del}
        title="Delete announcement"
        message={`Delete "${del?.title}"? It will be removed from the public site.`}
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate(del.id)}
        onClose={() => setDel(null)}
      />
    </div>
  )
}
