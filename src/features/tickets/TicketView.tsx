'use client'

import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { Button, Modal } from '@/components/ui'
import { apiFetch } from '@/lib/api-client'
import Receipt from './Receipt'
import type { TicketDetail } from './types'

export const useTicketDetail = (id: number | null) =>
  useQuery({
    queryKey: ['ticket', id],
    enabled: id !== null,
    queryFn: async () => (await apiFetch<TicketDetail>(`/tickets/${id}`)).data,
  })

export default function TicketView({
  ticketId,
  onClose,
}: {
  ticketId: number | null
  onClose: () => void
}) {
  const { data, isLoading } = useTicketDetail(ticketId)
  const printedAt =
    typeof window !== 'undefined' && data
      ? new Date().toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : ''

  return (
    <Modal open={ticketId !== null} onClose={onClose} title="Ticket details" wide>
      {isLoading || !data ? (
        <div className="skeleton h-80" />
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-border">
            <Receipt t={data} printedAt={printedAt} />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" /> Print
            </Button>
          </div>
          {typeof document !== 'undefined' &&
            createPortal(
              <div className="print-root">
                <Receipt t={data} printedAt={printedAt} />
              </div>,
              document.body,
            )}
        </>
      )}
    </Modal>
  )
}
