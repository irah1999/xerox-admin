import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import { presentTicket, TICKET_SELECT, validateTicketPayload, type DbTicketRow } from '@/lib/tickets-query'

export async function getTicketDetail(
  supabase: NonNullable<Awaited<ReturnType<typeof requireAdmin>>>['supabase'],
  id: number,
) {
  const { data: ticket } = await supabase
    .from('tickets')
    .select(TICKET_SELECT)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!ticket) return null

  const [{ data: payments }, { data: shopRow }] = await Promise.all([
    supabase
      .from('ticket_payments')
      .select('id, amount, paid_on, method, note, created_at')
      .eq('ticket_id', id)
      .order('paid_on', { ascending: true })
      .order('id', { ascending: true }),
    supabase
      .from('settings')
      .select('setting_value')
      .eq('setting_key', 'shop_name')
      .maybeSingle(),
  ])

  return {
    ...presentTicket(ticket as unknown as DbTicketRow),
    payments: payments ?? [],
    shop_name: shopRow?.setting_value ?? '',
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Ticket not found.', 404)

  const detail = await getTicketDetail(ctx.supabase, id)
  return detail ? jsonOk(detail) : jsonFail('Ticket not found.', 404)
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Ticket not found.', 404)

  const { data: existing } = await ctx.supabase
    .from('tickets')
    .select('id, status, advance_amount')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!existing) return jsonFail('Ticket not found.', 404)
  if (existing.status === 'paid') {
    return jsonFail('This ticket is fully paid and locked. It cannot be edited.', 423)
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { errors, clean } = validateTicketPayload(body)

  if (!errors.application_no) {
    const { count } = await ctx.supabase
      .from('tickets')
      .select('id', { count: 'exact', head: true })
      .eq('application_no', clean.application_no)
      .is('deleted_at', null)
      .neq('id', id)
    if ((count ?? 0) > 0) {
      errors.application_no = 'This application number already exists.'
    }
  }

  if (!errors.total_amount && clean.total_amount < Number(existing.advance_amount)) {
    errors.total_amount = `Total cannot be less than the amount already paid (Rs. ${Number(existing.advance_amount).toFixed(2)}).`
  }

  if (Object.keys(errors).length > 0) {
    return jsonFail('Validation failed.', 422, errors)
  }

  const { error } = await ctx.supabase.rpc('update_ticket_safe', {
    p_id: id,
    p_name: clean.name,
    p_mobile_no: clean.mobile_no,
    p_application_no: clean.application_no,
    p_total_amount: clean.total_amount,
    p_address: clean.address,
    p_ticket_date: clean.ticket_date,
    p_branch_id: clean.branch_id,
    p_drive_link: clean.drive_link,
  })

  if (error) {
    if (error.message.startsWith('LOCKED:')) return jsonFail(error.message.replace('LOCKED: ', ''), 423)
    if (error.message.startsWith('INVALID_BRANCH:')) {
      return jsonFail('Validation failed.', 422, {
        branch_id: error.message.replace('INVALID_BRANCH: ', ''),
      })
    }
    if (error.message.startsWith('MIN_TOTAL:')) {
      return jsonFail('Validation failed.', 422, { total_amount: error.message.replace('MIN_TOTAL: ', '') })
    }
    if (error.code === '23505') {
      return jsonFail('Validation failed.', 422, { application_no: 'This application number already exists.' })
    }
    return jsonFail(error.message, 500)
  }

  const detail = await getTicketDetail(ctx.supabase, id)
  return jsonOk(detail, 'Ticket updated.')
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Ticket not found.', 404)

  const { error } = await ctx.supabase.rpc('soft_delete_ticket', { p_id: id })
  if (error) {
    if (error.code === 'P0002') return jsonFail('Ticket not found.', 404)
    if (error.message.startsWith('LOCKED:')) return jsonFail(error.message.replace('LOCKED: ', ''), 423)
    return jsonFail(error.message, 500)
  }

  return jsonOk(null, 'Ticket deleted.')
}
