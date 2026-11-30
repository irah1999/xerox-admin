'use client'

import { ExternalLink, History, Printer } from 'lucide-react'
import { Button, Modal } from '@/components/ui'
import { cn, fmtDate, fmtDateTime, inr } from '@/lib/utils'
import { useTicketDetail } from './TicketView'

export default function TicketDetailModal({
  ticketId,
  onClose,
  onPrint,
  onHistory,
}: {
  ticketId: number | null
  onClose: () => void
  onPrint: (id: number) => void
  onHistory: (id: number) => void
}) {
  const { data: t, isLoading } = useTicketDetail(ticketId)

  return (
    <Modal
      open={ticketId !== null}
      onClose={onClose}
      title={t ? `Ticket Details · ${t.ticket_code}` : 'Ticket Details'}
      wide
    >
      {isLoading || !t ? (
        <div className="skeleton h-64" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <p className="text-xs text-muted">Ticket ID</p>
              <p className="font-mono text-lg font-bold">{t.ticket_code}</p>
            </div>
            <span
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold',
                t.status === 'paid' ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger',
              )}
            >
              {t.status === 'paid' ? 'Paid' : 'Pending'}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['Name', t.name],
              ['Mobile No', t.mobile_no],
              ['Application No', t.application_no || '-'],
              ['Branch', t.branch_name || '-'],
              ['Date', fmtDate(t.ticket_date)],
              ['Closed On', t.closed_at ? fmtDateTime(t.closed_at) : '-'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-accent/50 px-3 py-2">
                <p className="text-xs text-muted">{k}</p>
                <p className="font-medium">{v}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              ['Total', Number(t.total_amount) > 0 ? inr(t.total_amount) : '-'],
              ['Paid', inr(t.advance_amount)],
              ['Balance', inr(t.balance_amount)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border p-3 text-center">
                <p className="text-xs text-muted">{k}</p>
                <p className="mt-0.5 font-semibold">{v}</p>
              </div>
            ))}
          </div>

          {t.drive_link && (
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted">Drive Link</p>
              <a
                href={t.drive_link}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1.5 break-all text-sm font-medium text-primary underline"
              >
                <ExternalLink className="size-4 shrink-0" />
                {t.drive_link}
              </a>
            </div>
          )}

          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted">Address</p>
            <p className="mt-1 whitespace-pre-line text-sm">{t.address || '-'}</p>
          </div>

          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted">Enquiry</p>
            <p className="mt-1 whitespace-pre-line text-sm">{t.enquiry || '-'}</p>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onClose()
                onHistory(t.id)
              }}
            >
              <History className="size-4" /> Payment History
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onClose()
                onPrint(t.id)
              }}
            >
              <Printer className="size-4" /> Print Receipt
            </Button>
            <Button size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
