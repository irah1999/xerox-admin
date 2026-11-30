import type { SupabaseClient } from '@supabase/supabase-js'
import { validDate } from '@/lib/admin-guard'

export type LedgerEntry = {
  id: string
  raw_id: number
  kind: 'in' | 'out'
  entry_date: string
  created_at: string
  ticket_code: string | null
  customer_name: string
  mobile_no: string | null
  application_no: string | null
  branch_name: string | null
  note: string | null
  method: string | null
  amount: number
}

type PaymentJoinRow = {
  id: number
  amount: number | string
  paid_on: string
  method: string
  note: string | null
  created_at: string
  ticket:
    | {
        id: number
        ticket_code: string | null
        name: string
        mobile_no: string
        application_no: string | null
        deleted_at: string | null
        branch: { name: string } | { name: string }[] | null
      }
    | {
        id: number
        ticket_code: string | null
        name: string
        mobile_no: string
        application_no: string | null
        deleted_at: string | null
        branch: { name: string } | { name: string }[] | null
      }[]
    | null
}

type ExpenseRow = {
  id: number
  amount: number | string
  expense_date: string
  note: string | null
  created_at: string
}

export async function fetchIncomeOutcomeLedger(
  supabase: SupabaseClient,
  sp: URLSearchParams,
): Promise<{
  entries: LedgerEntry[]
  summary: { total_in: number; total_out: number; net_balance: number }
}> {
  const from = validDate(sp.get('date_from'))
  const to = validDate(sp.get('date_to'))
  const search = (sp.get('search') ?? '').trim().toLowerCase()
  const typeFilter = sp.get('type') ?? ''

  const [sumRes, inRes, outRes] = await Promise.all([
    supabase.rpc('get_income_outcome_summary', {
      p_search: search || null,
      p_date_from: from,
      p_date_to: to,
    }),
    typeFilter === 'out'
      ? Promise.resolve({ data: [], error: null })
      : (() => {
          let q = supabase
            .from('ticket_payments')
            .select(
              'id, amount, paid_on, method, note, created_at, ticket:tickets!inner(id, ticket_code, name, mobile_no, application_no, deleted_at, branch:branches(name))',
            )
            .is('ticket.deleted_at', null)
          if (from) q = q.gte('paid_on', from)
          if (to) q = q.lte('paid_on', to)
          return q.order('paid_on', { ascending: false }).order('id', { ascending: false })
        })(),
    typeFilter === 'in'
      ? Promise.resolve({ data: [], error: null })
      : (() => {
          let q = supabase
            .from('expenses')
            .select('id, amount, expense_date, note, created_at')
            .is('deleted_at', null)
          if (from) q = q.gte('expense_date', from)
          if (to) q = q.lte('expense_date', to)
          return q.order('expense_date', { ascending: false }).order('id', { ascending: false })
        })(),
  ])

  if (sumRes.error) throw new Error(sumRes.error.message)
  if (inRes.error) throw new Error(inRes.error.message)
  if (outRes.error) throw new Error(outRes.error.message)

  const sum = Array.isArray(sumRes.data) ? sumRes.data[0] : sumRes.data
  const entries: LedgerEntry[] = []

  for (const row of (inRes.data ?? []) as unknown as PaymentJoinRow[]) {
    const t = Array.isArray(row.ticket) ? row.ticket[0] : row.ticket
    if (!t || t.deleted_at) continue
    const b = Array.isArray(t.branch) ? t.branch[0] : t.branch
    const item: LedgerEntry = {
      id: `in-${row.id}`,
      raw_id: row.id,
      kind: 'in',
      entry_date: row.paid_on,
      created_at: row.created_at,
      ticket_code: t.ticket_code,
      customer_name: t.name,
      mobile_no: t.mobile_no,
      application_no: t.application_no,
      branch_name: b?.name ?? null,
      note: row.note,
      method: row.method,
      amount: Number(row.amount),
    }
    if (
      search &&
      ![
        item.ticket_code,
        item.customer_name,
        item.mobile_no,
        item.application_no,
        item.note,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(search))
    ) {
      continue
    }
    entries.push(item)
  }

  for (const row of (outRes.data ?? []) as unknown as ExpenseRow[]) {
    const item: LedgerEntry = {
      id: `out-${row.id}`,
      raw_id: row.id,
      kind: 'out',
      entry_date: row.expense_date,
      created_at: row.created_at,
      ticket_code: null,
      customer_name: 'Shop Expense',
      mobile_no: null,
      application_no: null,
      branch_name: null,
      note: row.note,
      method: 'expense',
      amount: Number(row.amount),
    }
    if (search && !(item.note || 'Expense').toLowerCase().includes(search)) {
      continue
    }
    entries.push(item)
  }

  entries.sort((a, b) => {
    if (a.entry_date !== b.entry_date) return a.entry_date < b.entry_date ? 1 : -1
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1
    return b.raw_id - a.raw_id
  })

  return {
    entries,
    summary: {
      total_in: Number(sum?.total_in ?? 0),
      total_out: Number(sum?.total_out ?? 0),
      net_balance: Number(sum?.net_balance ?? 0),
    },
  }
}
