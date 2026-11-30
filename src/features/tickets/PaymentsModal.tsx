'use client'

import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Lock, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, ConfirmDialog, Field, Input, Modal, Select } from '@/components/ui'
import { apiErrors, apiFetch, type Envelope } from '@/lib/api-client'
import { cn, fmtDate, inr, ymd } from '@/lib/utils'
import { useTicketDetail } from './TicketView'
import type { Payment, TicketDetail } from './types'

/** Payment history of one ticket + add instalment (open tickets only). */
export default function PaymentsModal({
  ticketId,
  onClose,
}: {
  ticketId: number | null
  onClose: () => void
}) {
  const qc = useQueryClient()
  const { data: t, isLoading } = useTicketDetail(ticketId)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(ymd())
  const [method, setMethod] = useState('cash')
  const [note, setNote] = useState('')
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [del, setDel] = useState<Payment | null>(null)

  useEffect(() => {
    setAmount('')
    setNote('')
    setMethod('cash')
    setDate(ymd())
    setErrs({})
  }, [ticketId])

  const sync = (res: Envelope<TicketDetail>) => {
    qc.setQueryData(['ticket', ticketId], res.data)
    qc.invalidateQueries({ queryKey: ['tickets'] })
    qc.invalidateQueries({ queryKey: ['report'] })
  }

  const add = useMutation({
    mutationFn: () =>
      apiFetch<TicketDetail>(`/tickets/${ticketId}/payments`, {
        method: 'POST',
        body: JSON.stringify({ amount, paid_on: date, method, note }),
      }),
    onSuccess: (res) => {
      toast.success(res.message)
      setAmount('')
      setNote('')
      setErrs({})
      sync(res)
    },
    onError: (e) => {
      const { message, fields } = apiErrors(e)
      if (Object.keys(fields).length) setErrs(fields)
      else toast.error(message)
    },
  })

  const remove = useMutation({
    mutationFn: (p: Payment) =>
      apiFetch<TicketDetail>(`/tickets/${ticketId}/payments/${p.id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast.success(res.message)
      setDel(null)
      sync(res)
    },
    onError: (e) => {
      toast.error(apiErrors(e).message)
      setDel(null)
    },
  })

  const open = t?.status === 'open'

  const rowsWithBalance = useMemo(() => {
    if (!t) return []
    let acc = 0
    return t.payments.map((p) => {
      acc += Number(p.amount)
      return {
        ...p,
        balanceAfter: Math.max(0, Number(t.total_amount) - acc),
      }
    })
  }, [t])

  return (
    <Modal
      open={ticketId !== null}
      onClose={onClose}
      title={t ? `Payment history · ${t.ticket_code}` : 'Payment history'}
      wide
    >
      {isLoading || !t ? (
        <div className="skeleton h-64" />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Customer', t.name],
              ['Total', inr(t.total_amount)],
              ['Paid', inr(t.advance_amount)],
              ['Balance', inr(t.balance_amount)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-accent/60 p-3">
                <p className="text-xs text-muted">{k}</p>
                <p className="truncate font-semibold">{v}</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-accent text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Mode</th>
                  <th className="px-3 py-2">Note</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-right">Balance after</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rowsWithBalance.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-muted">
                      No payments yet
                    </td>
                  </tr>
                )}
                {rowsWithBalance.map((p, i) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="px-3 py-2">{i + 1}</td>
                    <td className="px-3 py-2">{fmtDate(p.paid_on)}</td>
                    <td className="px-3 py-2 uppercase">{p.method}</td>
                    <td className="px-3 py-2 text-muted">{p.note || '-'}</td>
                    <td className="px-3 py-2 text-right font-medium">{inr(p.amount)}</td>
                    <td className="px-3 py-2 text-right text-muted">{inr(p.balanceAfter)}</td>
                    <td className="px-3 py-2 text-right">
                      {open && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger"
                          aria-label="Remove payment"
                          onClick={() => setDel(p)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {open ? (
            Number(t.total_amount) <= 0 ? (
              <p className="rounded-lg border border-border bg-accent/50 p-3 text-sm text-muted">
                Total amount is not set on this ticket yet. Edit the ticket to enter a total amount
                before adding payments.
              </p>
            ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                add.mutate()
              }}
              className="space-y-3 rounded-xl border border-border p-4"
              noValidate
            >
              <h3 className="text-sm font-semibold">Add payment</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Amount"
                  required
                  error={errs.amount}
                  hint={
                    <button
                      type="button"
                      className="text-primary underline"
                      onClick={() => setAmount(String(Number(t.balance_amount)))}
                    >
                      Pay full balance
                    </button>
                  }
                >
                  <Input
                    inputMode="decimal"
                    value={amount}
                    placeholder={`max ${Number(t.balance_amount)}`}
                    onChange={(e) =>
                      setAmount(
                        e.target.value
                          .replace(/[^\d.]/g, '')
                          .replace(/^(\d*\.\d{0,2}).*$/, '$1'),
                      )
                    }
                  />
                </Field>
                <Field label="Date" required error={errs.paid_on}>
                  <Input
                    type="date"
                    max={ymd()}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </Field>
                <Field label="Mode" error={errs.method}>
                  <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="other">Other</option>
                  </Select>
                </Field>
                <Field label="Note" error={errs.note} hint={`${note.length}/100`}>
                  <Input
                    maxLength={100}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </Field>
              </div>
              <p
                className={cn(
                  'text-xs',
                  Number(amount) === Number(t.balance_amount) && amount
                    ? 'text-success'
                    : 'text-muted',
                )}
              >
                {Number(amount) === Number(t.balance_amount) && amount
                  ? 'This payment clears the balance and will close the ticket.'
                  : 'When the full amount is paid the ticket is closed automatically.'}
              </p>
              <div className="flex justify-end">
                <Button type="submit" loading={add.isPending}>
                  Save payment
                </Button>
              </div>
            </form>
            )
          ) : (
            <p className="flex items-center gap-2 rounded-lg bg-success/10 p-3 text-sm text-success">
              <Lock className="size-4" /> Fully paid. This ticket is closed and locked.
            </p>
          )}
        </div>
      )}
      <ConfirmDialog
        open={!!del}
        title="Remove payment"
        message={`Remove the payment of ${inr(del?.amount ?? 0)} dated ${fmtDate(del?.paid_on)}?`}
        confirmText="Remove"
        loading={remove.isPending}
        onConfirm={() => del && remove.mutate(del)}
        onClose={() => setDel(null)}
      />
    </Modal>
  )
}
