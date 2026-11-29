import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { Button, Modal } from '@/components/ui'
import { api, type Envelope } from '@/lib/api'
import Receipt from './Receipt'
import type { TicketDetail } from './types'

export const useTicketDetail = (id: number | null) =>
  useQuery({
    queryKey: ['ticket', id],
    enabled: id !== null,
    queryFn: async () => (await api.get<Envelope<TicketDetail>>(`/tickets/${id}`)).data.data,
  })

export default function TicketView({ ticketId, onClose }: { ticketId: number | null; onClose: () => void }) {
  const { data, isLoading } = useTicketDetail(ticketId)
  return (
    <Modal open={ticketId !== null} onClose={onClose} title="Ticket details" wide>
      {isLoading || !data ? <div className="skeleton h-80" /> : (
        <>
          <div className="overflow-hidden rounded-lg border border-border"><Receipt t={data} /></div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button onClick={() => window.print()}><Printer className="size-4" /> Print</Button>
          </div>
          {/* Only this copy is visible when printing (see .print-root in index.css) */}
          {createPortal(<div className="print-root"><Receipt t={data} /></div>, document.body)}
        </>
      )}
    </Modal>
  )
}
