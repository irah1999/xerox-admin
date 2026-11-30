'use client'

import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, DataTable, Input, type Column } from '@/components/ui'
import type { Ticket } from '@/features/tickets/types'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { useDebounce } from '@/lib/useDebounce'
import { fmtDate, inr, ymd } from '@/lib/utils'

const day = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return ymd(d)
}

const PRESETS: { label: string; range: () => [string, string] }[] = [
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

export default function ReportsClient() {
  const [from, setFrom] = useState(day(6))
  const [to, setTo] = useState(ymd())
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [busy, setBusy] = useState('')
  const q = useDebounce(search, 400)

  const sp = new URLSearchParams({
    ...(from ? { date_from: from } : {}),
    ...(to ? { date_to: to } : {}),
    ...(q ? { search: q } : {}),
    page: String(page),
    limit: String(limit),
  })

  const { data, isFetching } = useQuery({
    queryKey: ['report', sp.toString()],
    queryFn: () => apiFetch<Ticket[]>(`/reports/tickets?${sp.toString()}`),
    placeholderData: keepPreviousData,
  })

  const download = async (format: 'xlsx' | 'csv' | 'xls') => {
    setBusy(format)
    try {
      const expSp = new URLSearchParams({
        format,
        ...(from ? { date_from: from } : {}),
        ...(to ? { date_to: to } : {}),
        ...(q ? { search: q } : {}),
      })
      const res = await fetch(`/api/admin/reports/tickets/export?${expSp.toString()}`, {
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
        download: `tickets-report-${from || 'all'}_${to || 'all'}.${format}`,
      })
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success(`${format.toUpperCase()} downloaded`)
    } catch (e) {
      toast.error(apiErrors(e).message)
    } finally {
      setBusy('')
    }
  }

  const t = data?.meta.totals
  const cols: Column<Ticket>[] = [
    {
      key: 'c',
      header: 'Ticket ID',
      render: (r) => <span className="font-mono text-xs">{r.ticket_code}</span>,
    },
    { key: 'd', header: 'Date', render: (r) => fmtDate(r.ticket_date) },
    { key: 'br', header: 'Branch', render: (r) => r.branch_name || '-' },
    { key: 'n', header: 'Name', render: (r) => r.name },
    { key: 'm', header: 'Mobile', render: (r) => r.mobile_no },
    { key: 'a', header: 'Application No', render: (r) => r.application_no || '-' },
    { key: 't', header: 'Total', className: 'text-right', render: (r) => inr(r.total_amount) },
    { key: 'ad', header: 'Paid', className: 'text-right', render: (r) => inr(r.advance_amount) },
    { key: 'b', header: 'Balance', className: 'text-right', render: (r) => inr(r.balance_amount) },
    { key: 's', header: 'Status', render: (r) => (r.status === 'paid' ? 'Paid' : 'Pending') },
  ]

  return (
    <div className="space-y-4">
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
        <div className="grid gap-3 sm:grid-cols-3">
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
          <label className="relative space-y-1 text-xs text-muted">
            Search
            <Search className="absolute bottom-3 left-3 size-4" />
            <Input
              className="pl-9"
              placeholder="Name, mobile, application no"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </label>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Total', t?.total],
          ['Paid', t?.advance],
          ['Balance', t?.balance],
        ].map(([l, v]) => (
          <Card key={l as string} className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted">{l}</p>
            <p className="mt-1 text-2xl font-semibold">{inr(Number(v ?? 0))}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{data?.meta.total ?? 0} records</p>
        <div className="flex gap-2">
          {(['xlsx', 'xls', 'csv'] as const).map((f) => (
            <Button
              key={f}
              variant="outline"
              size="sm"
              loading={busy === f}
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
    </div>
  )
}
