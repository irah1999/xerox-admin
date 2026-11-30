'use client'

import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, History, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, ConfirmDialog, DataTable, Input, Select, type Column } from '@/components/ui'
import type { BranchOption } from '@/features/master/branches/types'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { useDebounce } from '@/lib/useDebounce'
import { cn, fmtDate, inr } from '@/lib/utils'
import PaymentsModal from './PaymentsModal'
import TicketDetailModal from './TicketDetailModal'
import TicketForm, { type TicketValues } from './TicketForm'
import TicketView from './TicketView'
import type { Ticket } from './types'

function DriveIcon() {
  return (
    <svg viewBox="0 0 87.3 78" className="size-4" aria-hidden="true">
      <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
      <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
      <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
    </svg>
  )
}

const truncate30 = (s?: string | null) => {
  if (!s) return '-'
  return s.length > 30 ? `${s.slice(0, 30)}...` : s
}

export default function TicketsClient() {
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('id')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [f, setF] = useState({
    date_from: '',
    date_to: '',
    branch_id: '',
    status: '',
    min: '',
    max: '',
  })
  const [editing, setEditing] = useState<Ticket | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [del, setDel] = useState<Ticket | null>(null)
  const [viewId, setViewId] = useState<number | null>(null)
  const [histId, setHistId] = useState<number | null>(null)
  const [detailId, setDetailId] = useState<number | null>(null)
  const q = useDebounce(search, 400)

  const { data: branchesRes } = useQuery({
    queryKey: ['branch-options', 'all'],
    queryFn: () => apiFetch<BranchOption[]>('/branches?all=1'),
  })

  const sp = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    sort,
    order,
    ...(q ? { search: q } : {}),
    ...(f.date_from ? { date_from: f.date_from } : {}),
    ...(f.date_to ? { date_to: f.date_to } : {}),
    ...(f.branch_id ? { branch_id: f.branch_id } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.min ? { min: f.min } : {}),
    ...(f.max ? { max: f.max } : {}),
  })

  const { data, isFetching } = useQuery({
    queryKey: ['tickets', sp.toString()],
    queryFn: () => apiFetch<Ticket[]>(`/tickets?${sp.toString()}`),
    placeholderData: keepPreviousData,
  })

  const save = useMutation({
    mutationFn: (v: TicketValues) =>
      editing
        ? apiFetch<unknown>(`/tickets/${editing.id}`, {
            method: 'PUT',
            body: JSON.stringify(v),
          })
        : apiFetch<unknown>('/tickets', {
            method: 'POST',
            body: JSON.stringify(v),
          }),
    onSuccess: (res) => {
      toast.success(res.message || (editing ? 'Ticket updated' : 'Ticket created'))
      setFormOpen(false)
      qc.invalidateQueries({ queryKey: ['tickets'] })
      qc.invalidateQueries({ queryKey: ['ticket'] })
    },
  })

  const remove = useMutation({
    mutationFn: (id: number) => apiFetch(`/tickets/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Ticket deleted')
      setDel(null)
      qc.invalidateQueries({ queryKey: ['tickets'] })
    },
    onError: (e) => toast.error(apiErrors(e).message),
  })

  const submit = async (v: TicketValues) => {
    setErrs({})
    try {
      await save.mutateAsync(v)
    } catch (e) {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setErrs(fields)
      else toast.error(message)
    }
  }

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

  const cols: Column<Ticket>[] = [
    {
      key: 'ticket_code',
      header: 'Ticket ID',
      sortable: true,
      render: (r) => <span className="font-mono text-xs font-semibold">{r.ticket_code}</span>,
    },
    { key: 'ticket_date', header: 'Date', sortable: true, render: (r) => fmtDate(r.ticket_date) },
    {
      key: 'branch_name',
      header: 'Branch',
      render: (r) => <span className="text-muted">{r.branch_name || '-'}</span>,
    },
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      render: (r) => <span className="font-medium">{r.name}</span>,
    },
    { key: 'mobile_no', header: 'Mobile', sortable: true, render: (r) => r.mobile_no },
    {
      key: 'application_no',
      header: 'Application No',
      sortable: true,
      render: (r) => r.application_no || '-',
    },
    {
      key: 'enquiry',
      header: 'Enquiry',
      render: (r) => <span className="text-muted">{truncate30(r.enquiry)}</span>,
    },
    {
      key: 'drive_link',
      header: 'Drive',
      className: 'text-center',
      render: (r) =>
        r.drive_link ? (
          <a
            href={r.drive_link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open Drive link"
            title={r.drive_link}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex size-8 items-center justify-center rounded-lg hover:bg-accent"
          >
            <DriveIcon />
          </a>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      key: 'total_amount',
      header: 'Total',
      sortable: true,
      className: 'text-right',
      render: (r) => (Number(r.total_amount) > 0 ? inr(r.total_amount) : '-'),
    },
    {
      key: 'advance_amount',
      header: 'Paid',
      sortable: true,
      className: 'text-right',
      render: (r) => inr(r.advance_amount),
    },
    {
      key: 'balance_amount',
      header: 'Balance',
      sortable: true,
      className: 'text-right',
      render: (r) => inr(r.balance_amount),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (r) => (
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-xs font-medium',
            r.status === 'paid' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger',
          )}
        >
          {r.status === 'paid' ? 'Paid' : 'Pending'}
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
            variant="ghost"
            aria-label="View / Print"
            title="View / Print"
            onClick={() => setViewId(r.id)}
          >
            <Eye className="size-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Payment history"
            title="Payment history"
            onClick={() => setHistId(r.id)}
          >
            <History className="size-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Edit"
            title="Edit"
            onClick={() => {
              setEditing(r)
              setErrs({})
              setFormOpen(true)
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
            placeholder="Search ID, name, mobile, application no, enquiry"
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
            setFormOpen(true)
          }}
        >
          <Plus className="size-4" /> Add Ticket
        </Button>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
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
        <label className="space-y-1 text-xs text-muted">
          Branch
          <Select value={f.branch_id} onChange={(e) => setFilter('branch_id', e.target.value)}>
            <option value="">All</option>
            {(branchesRes?.data ?? []).map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-xs text-muted">
          Status
          <Select value={f.status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">All</option>
            <option value="open">Pending</option>
            <option value="paid">Paid</option>
          </Select>
        </label>
        <label className="space-y-1 text-xs text-muted">
          Min total
          <Input
            inputMode="numeric"
            value={f.min}
            onChange={(e) => setFilter('min', e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          Max total
          <Input
            inputMode="numeric"
            value={f.max}
            onChange={(e) => setFilter('max', e.target.value.replace(/\D/g, ''))}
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
        onRowClick={(r) => setDetailId(r.id)}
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

      <TicketDetailModal
        ticketId={detailId}
        onClose={() => setDetailId(null)}
        onPrint={(id) => setViewId(id)}
        onHistory={(id) => setHistId(id)}
      />
      <TicketView ticketId={viewId} onClose={() => setViewId(null)} />
      <PaymentsModal ticketId={histId} onClose={() => setHistId(null)} />
      <TicketForm
        open={formOpen}
        ticket={editing}
        serverErrors={errs}
        onClose={() => setFormOpen(false)}
        onSubmit={submit}
      />
      <ConfirmDialog
        open={!!del}
        title="Delete ticket"
        message={`Delete ticket for ${del?.name}${del?.application_no ? ` (${del.application_no})` : ''}? This cannot be undone.`}
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate(del.id)}
        onClose={() => setDel(null)}
      />
    </div>
  )
}
