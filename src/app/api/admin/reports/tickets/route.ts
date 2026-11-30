import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin, validDate } from '@/lib/admin-guard'
import { buildFilteredTicketsQuery, parsePageParams, presentTicket, type DbTicketRow } from '@/lib/tickets-query'

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams
  const [page, limit] = parsePageParams(sp)
  const from = (page - 1) * limit
  const to = from + limit - 1

  const [listRes, totalsRes] = await Promise.all([
    buildFilteredTicketsQuery(ctx.supabase, sp, undefined, true)
      .order('ticket_date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to),
    ctx.supabase.rpc('get_tickets_report_totals', {
      p_search: (sp.get('search') ?? '').trim() || null,
      p_date_from: validDate(sp.get('date_from')),
      p_date_to: validDate(sp.get('date_to')),
    }),
  ])

  if (listRes.error) return jsonFail(listRes.error.message, 500)
  if (totalsRes.error) return jsonFail(totalsRes.error.message, 500)

  const total = listRes.count ?? 0
  const sum = Array.isArray(totalsRes.data) ? totalsRes.data[0] : totalsRes.data
  const rows = ((listRes.data ?? []) as unknown as DbTicketRow[]).map((r) => presentTicket(r))

  return jsonOk(rows, '', {
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
    totals: {
      total: Number(sum?.total ?? 0),
      advance: Number(sum?.advance ?? 0),
      balance: Number(sum?.balance ?? 0),
    },
  })
}
