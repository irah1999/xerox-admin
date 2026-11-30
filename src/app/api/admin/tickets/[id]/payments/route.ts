import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin, validDate } from '@/lib/admin-guard'
import { ymd } from '@/lib/utils'
import { getTicketDetail } from '../route'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const tid = Number((await params).id)
  const { data: exists } = await ctx.supabase
    .from('tickets')
    .select('id')
    .eq('id', tid)
    .is('deleted_at', null)
    .maybeSingle()

  if (!exists) return jsonFail('Ticket not found.', 404)

  const { data, error } = await ctx.supabase
    .from('ticket_payments')
    .select('id, amount, paid_on, method, note, created_at')
    .eq('ticket_id', tid)
    .order('paid_on', { ascending: true })
    .order('id', { ascending: true })

  if (error) return jsonFail(error.message, 500)
  return jsonOk(data ?? [])
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const tid = Number((await params).id)
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>

  const amountStr = String(body.amount ?? '').trim()
  const paidOn = String(body.paid_on ?? '').trim() || ymd()
  const method = String(body.method ?? '').trim() || 'cash'
  const note = String(body.note ?? '').trim()

  const err: Record<string, string> = {}
  if (!/^\d+(\.\d{1,2})?$/.test(amountStr) || Number(amountStr) <= 0) {
    err.amount = 'Enter a valid amount greater than 0.'
  }
  if (!validDate(paidOn)) {
    err.paid_on = 'Enter a valid date.'
  } else if (paidOn > ymd()) {
    err.paid_on = 'Payment date cannot be in the future.'
  }
  if (!['cash', 'upi', 'other'].includes(method)) {
    err.method = 'Invalid payment method.'
  }
  if (note.length > 100) {
    err.note = 'Note can be at most 100 characters.'
  }
  if (Object.keys(err).length > 0) {
    return jsonFail('Validation failed.', 422, err)
  }

  const { error } = await ctx.supabase.rpc('add_ticket_payment', {
    p_ticket_id: tid,
    p_amount: Number(amountStr),
    p_paid_on: paidOn,
    p_method: method,
    p_note: note || null,
  })

  if (error) {
    if (error.code === 'P0002') return jsonFail('Ticket not found.', 404)
    if (error.message.startsWith('LOCKED:')) return jsonFail(error.message.replace('LOCKED: ', ''), 423)
    if (error.message.startsWith('NO_TOTAL:')) {
      return jsonFail('Validation failed.', 422, { amount: error.message.replace('NO_TOTAL: ', '') })
    }
    if (error.message.startsWith('AMOUNT_EXCEEDS:')) {
      return jsonFail('Validation failed.', 422, { amount: error.message.replace('AMOUNT_EXCEEDS: ', '') })
    }
    return jsonFail(error.message, 500)
  }

  const detail = await getTicketDetail(ctx.supabase, tid)
  const msg =
    detail?.status === 'paid'
      ? 'Payment saved. Ticket is fully paid and closed.'
      : 'Payment saved.'
  return jsonOk(detail, msg, {}, 201)
}
