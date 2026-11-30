import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'
import {
  buildFilteredTicketsQuery,
  parsePageParams,
  presentTicket,
  TICKET_SORT_COLS,
  validateTicketPayload,
  type DbTicketRow,
} from '@/lib/tickets-query'

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams
  const [page, limit] = parsePageParams(sp)
  const sortParam = sp.get('sort') ?? 'id'
  const sort = TICKET_SORT_COLS.has(sortParam) ? sortParam : 'id'
  const ascending = sp.get('order')?.toLowerCase() === 'asc'

  const from = (page - 1) * limit
  const to = from + limit - 1

  const { data, count, error } = await buildFilteredTicketsQuery(ctx.supabase, sp, undefined, true)
    .order(sort, { ascending })
    .order('id', { ascending: false })
    .range(from, to)

  if (error) return jsonFail(error.message, 500)
  const total = count ?? 0
  const rows = ((data ?? []) as unknown as DbTicketRow[]).map((r) => presentTicket(r))

  return jsonOk(rows, '', {
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
  })
}

export async function POST(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { errors, clean } = validateTicketPayload(body)

  if (!errors.application_no && clean.application_no) {
    const { count } = await ctx.supabase
      .from('tickets')
      .select('id', { count: 'exact', head: true })
      .eq('application_no', clean.application_no)
      .is('deleted_at', null)
    if ((count ?? 0) > 0) {
      errors.application_no = 'This application number already exists.'
    }
  }

  if (Object.keys(errors).length > 0) {
    return jsonFail('Validation failed.', 422, errors)
  }

  const { data: ticket, error } = await ctx.supabase.rpc('create_ticket_with_payment', {
    p_name: clean.name,
    p_mobile_no: clean.mobile_no,
    p_application_no: clean.application_no,
    p_total_amount: clean.total_amount,
    p_advance_amount: clean.advance_amount,
    p_address: clean.address,
    p_ticket_date: clean.ticket_date,
    p_branch_id: clean.branch_id,
    p_drive_link: clean.drive_link,
    p_enquiry: clean.enquiry,
  })

  if (error || !ticket) {
    if (error?.message.startsWith('INVALID_BRANCH:')) {
      return jsonFail('Validation failed.', 422, {
        branch_id: error.message.replace('INVALID_BRANCH: ', ''),
      })
    }
    if (error?.code === '23505') {
      return jsonFail('Validation failed.', 422, {
        application_no: 'This application number already exists.',
      })
    }
    return jsonFail(error?.message || 'Could not save ticket.', 500)
  }

  const [{ data: payments }, { data: shopRow }, { data: branchRow }] = await Promise.all([
    ctx.supabase
      .from('ticket_payments')
      .select('id, amount, paid_on, method, note, created_at')
      .eq('ticket_id', ticket.id)
      .order('paid_on', { ascending: true })
      .order('id', { ascending: true }),
    ctx.supabase
      .from('settings')
      .select('setting_value')
      .eq('setting_key', 'shop_name')
      .maybeSingle(),
    ticket.branch_id
      ? ctx.supabase.from('branches').select('name').eq('id', ticket.branch_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const paid = ticket.status === 'paid'
  return jsonOk(
    {
      ...ticket,
      branch_name: branchRow?.name ?? null,
      payments: payments ?? [],
      shop_name: shopRow?.setting_value ?? '',
    },
    paid ? 'Ticket created and marked as paid.' : 'Ticket created.',
    {},
    201,
  )
}
