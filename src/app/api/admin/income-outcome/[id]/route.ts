import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin, validDate } from '@/lib/admin-guard'
import { ymd } from '@/lib/utils'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Expense not found.', 404)

  const { data: old } = await ctx.supabase
    .from('expenses')
    .select('id, amount, expense_date, note')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Expense not found.', 404)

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
  if (Object.keys(err).length > 0) return jsonFail('Validation failed.', 422, err)

  const { data, error } = await ctx.supabase
    .from('expenses')
    .update({
      amount: Math.round(amt * 100) / 100,
      expense_date: expenseDate,
      note: note || null,
      updated_by: ctx.admin.id,
    })
    .eq('id', id)
    .select('id, amount, expense_date, note, created_at')
    .single()

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'expense',
    entity_id: id,
    old_values: old,
    new_values: data,
  })

  return jsonOk(data, 'Expense updated.')
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return jsonFail('Expense not found.', 404)

  const { data: old } = await ctx.supabase
    .from('expenses')
    .select('id, amount, expense_date, note')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!old) return jsonFail('Expense not found.', 404)

  const { error } = await ctx.supabase
    .from('expenses')
    .update({ deleted_at: new Date().toISOString(), updated_by: ctx.admin.id })
    .eq('id', id)

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'delete',
    entity: 'expense',
    entity_id: id,
    old_values: old,
  })

  return jsonOk(null, 'Expense deleted.')
}
