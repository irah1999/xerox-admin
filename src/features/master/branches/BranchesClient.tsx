'use client'

import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, ConfirmDialog, DataTable, Input, Select, type Column } from '@/components/ui'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { useDebounce } from '@/lib/useDebounce'
import { cn, fmtDateTime } from '@/lib/utils'
import BranchForm, { type BranchValues } from './BranchForm'
import type { Branch } from './types'

export default function BranchesClient() {
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('id')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [editing, setEditing] = useState<Branch | null>(null)
  const [open, setOpen] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [del, setDel] = useState<Branch | null>(null)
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
    queryKey: ['branches', sp.toString()],
    queryFn: () => apiFetch<Branch[]>(`/branches?${sp.toString()}`),
    placeholderData: keepPreviousData,
  })

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['branches'] })
    qc.invalidateQueries({ queryKey: ['branch-options'] })
  }

  const save = useMutation({
    mutationFn: (v: BranchValues) =>
      editing
        ? apiFetch<Branch>(`/branches/${editing.id}`, {
            method: 'PUT',
            body: JSON.stringify(v),
          })
        : apiFetch<Branch>('/branches', {
            method: 'POST',
            body: JSON.stringify(v),
          }),
    onSuccess: (res) => {
      toast.success(res.message || (editing ? 'Branch updated' : 'Branch created'))
      setOpen(false)
      invalidateAll()
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setErrs(fields)
      else toast.error(message)
    },
  })

  const togglePublish = useMutation({
    mutationFn: (b: Branch) =>
      apiFetch<Branch>(`/branches/${b.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_published: !b.is_published }),
      }),
    onSuccess: (res) => {
      toast.success(res.message)
      invalidateAll()
    },
    onError: (e) => toast.error(apiErrors(e).message),
  })

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/branches/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Branch deleted')
      setDel(null)
      invalidateAll()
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

  const cols: Column<Branch>[] = [
    {
      key: 'id',
      header: '#',
      sortable: true,
      render: (r) => <span className="font-mono text-xs text-muted">{r.id}</span>,
    },
    {
      key: 'name',
      header: 'Branch Name',
      sortable: true,
      render: (r) => <span className="font-medium">{r.name}</span>,
    },
    {
      key: 'is_published',
      header: 'Status',
      sortable: true,
      render: (r) => (
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-medium',
            r.is_published ? 'bg-success/10 text-success' : 'bg-muted/20 text-muted',
          )}
        >
          {r.is_published ? 'Published' : 'Unpublished'}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Created',
      sortable: true,
      render: (r) => fmtDateTime(r.created_at),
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
            aria-label={r.is_published ? 'Unpublish' : 'Publish'}
            title={r.is_published ? 'Unpublish branch' : 'Publish branch'}
            disabled={togglePublish.isPending}
            onClick={() => togglePublish.mutate(r)}
          >
            {r.is_published ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Edit"
            title="Edit"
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
            title="Delete"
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
            placeholder="Search branch name"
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
          <Plus className="size-4" /> Add Branch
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
            <option value="published">Published</option>
            <option value="unpublished">Unpublished</option>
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

      <BranchForm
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
        title="Delete branch"
        message={`Delete branch "${del?.name}"? Existing tickets will remain unchanged.`}
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate(del.id)}
        onClose={() => setDel(null)}
      />
    </div>
  )
}
