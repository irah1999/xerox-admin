import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { getTicketDetail } from '../../route'

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; paymentId: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const { id, paymentId } = await params
  const tid = Number(id)
  const pid = Number(paymentId)

  const { error } = await ctx.supabase.rpc('remove_ticket_payment', {
    p_ticket_id: tid,
    p_payment_id: pid,
  })

  if (error) {
    if (error.code === 'P0002') return jsonFail(error.message, 404)
    if (error.message.startsWith('LOCKED:')) return jsonFail(error.message.replace('LOCKED: ', ''), 423)
    return jsonFail(error.message, 500)
  }

  const detail = await getTicketDetail(ctx.supabase, tid)
  return jsonOk(detail, 'Payment removed.')
}
