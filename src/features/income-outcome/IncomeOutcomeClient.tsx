'use client'

import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, ConfirmDialog, DataTable, Field, Input, Modal, Select, type Column } from '@/components/ui'
import type { LedgerEntry } from '@/lib/income-outcome'
import { apiErrors, apiFetch, type Meta } from '@/lib/api-client'
import { useDebounce } from '@/lib/useDebounce'
import { cn, fmtDate, inr, ymd } from '@/lib/utils'

type LedgerMeta = Meta & {
  summary?: {
    total_in: number
    total_out: number
    net_balance: number
  }
}

const day = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return ymd(d)
}

const PRESETS: { label: string; range: () => [string, string] }[] = [
  { label: 'All time', range: () => ['', ''] },
  { label: 'Today', range: () => [ymd(), ymd()] },
  { label: 'Yesterday', range: () => [day(1), day(1)] },
  { label: 'Last 7 days', range: () => [day(6), ymd()] },
  {
    label: 'This month',
    range: () => {
      const d = new Date()
      return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), ymd()]
    },
  },
]

export default function IncomeOutcomeClient() {
  const qc = useQueryClient()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [busyFmt, setBusyFmt] = useState('')

  // Quick Add Expense form
  const [amount, setAmount] = useState('')
  const [expDate, setExpDate] = useState(ymd())
  const [note, setNote] = useState('')
  const [formErrs, setFormErrs] = useState<Record<string, string>>({})

  // Edit / Delete Expense
  const [editing, setEditing] = useState<LedgerEntry | null>(null)
  const [editAmt, setEditAmt] = useState('')
  const [editDate, setEditDate] = useState(ymd())
  const [editNote, setEditNote] = useState('')
  const [editErrs, setEditErrs] = useState<Record<string, string>>({})
  const [del, setDel] = useState<LedgerEntry | null>(null)

  const q = useDebounce(search, 400)

  const sp = new URLSearchParams({
    ...(from ? { date_from: from } : {}),
    ...(to ? { date_to: to } : {}),
    ...(q ? { search: q } : {}),
    ...(typeFilter ? { type: typeFilter } : {}),
    page: String(page),
    limit: String(limit),
  })

  const { data, isFetching } = useQuery({
    queryKey: ['income-outcome', sp.toString()],
    queryFn: () =>
      apiFetch<LedgerEntry[]>(`/income-outcome?${sp.toString()}`) as Promise<{
        success: boolean
        data: LedgerEntry[]
        meta: LedgerMeta
        message: string
      }>,
    placeholderData: keepPreviousData,
  })

  const addExpense = useMutation({
    mutationFn: () =>
      apiFetch('/income-outcome', {
        method: 'POST',
        body: JSON.stringify({ amount, expense_date: expDate, note }),
      }),
    onSuccess: () => {
      toast.success('Expense saved')
      setAmount('')
      setNote('')
      setFormErrs({})
      qc.invalidateQueries({ queryKey: ['income-outcome'] })
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setFormErrs(fields)
      else toast.error(message)
    },
  })

  const updateExpense = useMutation({
    mutationFn: () =>
      apiFetch(`/income-outcome/${editing?.raw_id}`, {
        method: 'PUT',
        body: JSON.stringify({ amount: editAmt, expense_date: editDate, note: editNote }),
      }),
    onSuccess: () => {
      toast.success('Expense updated')
      setEditing(null)
      setEditErrs({})
      qc.invalidateQueries({ queryKey: ['income-outcome'] })
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setEditErrs(fields)
      else toast.error(message)
    },
  })

  const deleteExpense = useMutation({
    mutationFn: (rawId: number) => apiFetch(`/income-outcome/${rawId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Expense deleted')
      setDel(null)
      qc.invalidateQueries({ queryKey: ['income-outcome'] })
    },
    onError: (e) => toast.error(apiErrors(e).message),
  })

  const download = async (format: 'xlsx' | 'csv' | 'xls') => {
    setBusyFmt(format)
    try {
      const expSp = new URLSearchParams({
        format,
        ...(from ? { date_from: from } : {}),
        ...(to ? { date_to: to } : {}),
        ...(q ? { search: q } : {}),
        ...(typeFilter ? { type: typeFilter } : {}),
      })
      const res = await fetch(`/api/admin/income-outcome/export?${expSp.toString()}`, {
        credentials: 'include',
      })
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { message?: string } | null
        throw new Error(j?.message || 'Export failed')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = Object.assign(document.createElement('a'), {
        href: url,
        download: `income-outcome-${from || 'all'}_${to || 'all'}.${format}`,
      })
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success(`${format.toUpperCase()} downloaded`)
    } catch (e) {
      toast.error(apiErrors(e).message)
    } finally {
      setBusyFmt('')
    }
  }

  const summary = data?.meta.summary ?? { total_in: 0, total_out: 0, net_balance: 0 }
  const isOverdrawn = summary.net_balance < 0

  const cols: Column<LedgerEntry>[] = [
    { key: 'entry_date', header: 'Date', render: (r) => fmtDate(r.entry_date) },
    {
      key: 'kind',
      header: 'Type',
      render: (r) => (
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-semibold',
            r.kind === 'in' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger',
          )}
        >
          {r.kind === 'in' ? 'IN · Paid' : 'OUT · Expense'}
        </span>
      ),
    },
    {
      key: 'ticket_code',
      header: 'Ticket ID',
      render: (r) => <span className="font-mono text-xs">{r.ticket_code || '-'}</span>,
    },
    {
      key: 'customer_name',
      header: 'Customer / Particulars',
      render: (r) => (
        <div>
          <p className="font-medium">{r.customer_name}</p>
          {r.mobile_no && (
            <p className="text-xs text-muted">
              {r.mobile_no}
              {r.application_no ? ` · ${r.application_no}` : ''}
              {r.branch_name ? ` · ${r.branch_name}` : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'note',
      header: 'Mode / Note',
      render: (r) => (
        <span className="text-muted">
          {r.kind === 'in'
            ? `${(r.method || 'cash').toUpperCase()}${r.note ? ` · ${r.note}` : ''}`
            : r.note || 'Expense'}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      className: 'text-right',
      render: (r) => (
        <span className={cn('font-semibold', r.kind === 'in' ? 'text-success' : 'text-danger')}>
          {r.kind === 'in' ? '+' : '-'} {inr(r.amount)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (r) =>
        r.kind === 'out' ? (
          <div className="flex justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              aria-label="Edit expense"
              onClick={() => {
                setEditing(r)
                setEditAmt(String(r.amount))
                setEditDate(r.entry_date)
                setEditNote(r.note ?? '')
                setEditErrs({})
              }}
            >
              <Pencil className="size-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Delete expense"
              className="text-danger"
              onClick={() => setDel(r)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <div className="space-y-4">
      {/* Quick Add Expense (OUT) */}
      <Card className="p-4">
        <h2 className="mb-3 text-sm font-semibold">Add Expense (Subtract from Paid)</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setFormErrs({})
            addExpense.mutate()
          }}
          className="grid items-end gap-3 sm:grid-cols-4"
          noValidate
        >
          <Field label="Amount (Rs.)" required error={formErrs.amount}>
            <Input
              inputMode="decimal"
              placeholder="e.g. 1000"
              value={amount}
              onChange={(e) =>
                setAmount(
                  e.target.value.replace(/[^\d.]/g, '').replace(/^(\d*\.\d{0,2}).*$/, '$1'),
                )
              }
            />
          </Field>
          <Field label="Date" required error={formErrs.expense_date}>
            <Input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
          </Field>
          <Field label="Reason / Note" error={formErrs.note}>
            <Input
              maxLength={250}
              placeholder="Paper, ink, rent, etc. (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <Button type="submit" loading={addExpense.isPending}>
            <Plus className="size-4" /> Save Expense
          </Button>
        </form>
      </Card>

      {/* Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-muted">Total Paid (IN)</p>
          <p className="mt-1 text-2xl font-semibold text-success">{inr(summary.total_in)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-muted">Total Expense (OUT)</p>
          <p className="mt-1 text-2xl font-semibold text-danger">-{inr(summary.total_out)}</p>
        </Card>
        <Card className={cn('p-4', isOverdrawn && 'border-danger/50 bg-danger/5')}>
          <p className="text-xs uppercase tracking-wide text-muted">Net Balance (Paid - Expense)</p>
          <p className={cn('mt-1 text-2xl font-bold', isOverdrawn ? 'text-danger' : 'text-success')}>
            {isOverdrawn ? `-${inr(Math.abs(summary.net_balance))}` : inr(summary.net_balance)}
          </p>
          {isOverdrawn && (
            <p className="mt-0.5 text-xs font-medium text-danger">
              Expenses exceed total paid amount
            </p>
          )}
        </Card>
      </div>

      {/* Filters */}
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button
              key={p.label}
              size="sm"
              variant="outline"
              onClick={() => {
                const [a, b] = p.range()
                setFrom(a)
                setTo(b)
                setPage(1)
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="space-y-1 text-xs text-muted">
            From
            <Input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value)
                setPage(1)
              }}
            />
          </label>
          <label className="space-y-1 text-xs text-muted">
            To
            <Input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value)
                setPage(1)
              }}
            />
          </label>
          <label className="space-y-1 text-xs text-muted">
            Type
            <Select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All (IN &amp; OUT)</option>
              <option value="in">Paid only (IN)</option>
              <option value="out">Expense only (OUT)</option>
            </Select>
          </label>
          <label className="relative space-y-1 text-xs text-muted">
            Search
            <Search className="absolute bottom-3 left-3 size-4" />
            <Input
              className="pl-9"
              placeholder="Name, mobile, ticket, note"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </label>
        </div>
      </Card>

      {/* Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{data?.meta.total ?? 0} entries</p>
        <div className="flex gap-2">
          {(['xlsx', 'xls', 'csv'] as const).map((f) => (
            <Button
              key={f}
              variant="outline"
              size="sm"
              loading={busyFmt === f}
              disabled={!data?.meta.total}
              onClick={() => download(f)}
            >
              <Download className="size-4" /> {f.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>

      <DataTable
        columns={cols}
        rows={data?.data ?? []}
        loading={isFetching}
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

      {/* Edit Expense Modal */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Expense">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setEditErrs({})
            updateExpense.mutate()
          }}
          className="space-y-4"
          noValidate
        >
          <Field label="Amount (Rs.)" required error={editErrs.amount}>
            <Input
              inputMode="decimal"
              value={editAmt}
              onChange={(e) =>
                setEditAmt(
                  e.target.value.replace(/[^\d.]/g, '').replace(/^(\d*\.\d{0,2}).*$/, '$1'),
                )
              }
            />
          </Field>
          <Field label="Date" required error={editErrs.expense_date}>
            <Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
          </Field>
          <Field label="Reason / Note" error={editErrs.note}>
            <Input maxLength={250} value={editNote} onChange={(e) => setEditNote(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={updateExpense.isPending}>
              Update
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!del}
        title="Delete expense"
        message={`Delete expense of ${inr(del?.amount ?? 0)} dated ${fmtDate(del?.entry_date)}?`}
        loading={deleteExpense.isPending}
        onConfirm={() => del && deleteExpense.mutate(del.raw_id)}
        onClose={() => setDel(null)}
      />
    </div>
  )
}
