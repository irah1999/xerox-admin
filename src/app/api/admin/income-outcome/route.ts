import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin, validDate } from '@/lib/admin-guard'
import { fetchIncomeOutcomeLedger } from '@/lib/income-outcome'
import { parsePageParams } from '@/lib/tickets-query'
import { ymd } from '@/lib/utils'

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams
  const [page, limit] = parsePageParams(sp)

  try {
    const { entries, summary } = await fetchIncomeOutcomeLedger(ctx.supabase, sp)
    const total = entries.length
    const from = (page - 1) * limit
    const rows = entries.slice(from, from + limit)

    return jsonOk(rows, '', {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
      summary,
    })
  } catch (e) {
    return jsonFail((e as Error).message, 500)
  }
}

export async function POST(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const amtStr = String(body.amount ?? '').trim()
  const expenseDate = String(body.expense_date ?? '').trim() || ymd()
  const note = String(body.note ?? '').trim()

  const err: Record<string, string> = {}
  const amt = Number(amtStr)
  if (!/^\d+(\.\d{1,2})?$/.test(amtStr) || isNaN(amt) || amt <= 0) {
    err.amount = 'Enter a valid amount greater than 0.'
  } else if (amt > 1000000) {
    err.amount = 'Maximum is 10,00,000.'
  }
  if (!validDate(expenseDate)) {
    err.expense_date = 'Enter a valid date.'
  }
  if (note.length > 250) {
    err.note = 'Note can be at most 250 characters.'
  }

  if (Object.keys(err).length > 0) {
    return jsonFail('Validation failed.', 422, err)
  }

  const { data, error } = await ctx.supabase
    .from('expenses')
    .insert({
      amount: Math.round(amt * 100) / 100,
      expense_date: expenseDate,
      note: note || null,
      created_by: ctx.admin.id,
    })
    .select('id, amount, expense_date, note, created_at')
    .single()

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'create',
    entity: 'expense',
    entity_id: data.id,
    new_values: data,
  })

  return jsonOk(data, 'Expense saved.', {}, 201)
}
