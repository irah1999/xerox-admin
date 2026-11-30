import type { SupabaseClient } from '@supabase/supabase-js'
import { validDate } from '@/lib/admin-guard'

export const TICKET_SELECT =
  'id, ticket_code, name, mobile_no, application_no, total_amount, advance_amount, balance_amount, address, ticket_date, status, closed_at, created_at, updated_at'

export const TICKET_SORT_COLS = new Set([
  'id',
  'ticket_code',
  'status',
  'name',
  'mobile_no',
  'application_no',
  'total_amount',
  'advance_amount',
  'balance_amount',
  'ticket_date',
  'created_at',
])

export function parsePageParams(sp: URLSearchParams): [number, number] {
  const rawLimit = Number(sp.get('limit') ?? 10)
  const limit = [10, 25, 50, 100].includes(rawLimit) ? rawLimit : 10
  const page = Math.max(1, Number(sp.get('page') ?? 1) || 1)
  return [page, limit]
}

export function buildFilteredTicketsQuery(
  supabase: SupabaseClient,
  sp: URLSearchParams,
  selectCols = TICKET_SELECT,
  withCount = false,
) {
  let q = supabase
    .from('tickets')
    .select(selectCols, withCount ? { count: 'exact' } : undefined)
    .is('deleted_at', null)

  const search = (sp.get('search') ?? '').trim().replace(/[,%()]/g, '')
  if (search) {
    q = q.or(
      `name.ilike.%${search}%,mobile_no.ilike.%${search}%,application_no.ilike.%${search}%,ticket_code.ilike.%${search}%`,
    )
  }

  const from = validDate(sp.get('date_from'))
  if (from) q = q.gte('ticket_date', from)

  const to = validDate(sp.get('date_to'))
  if (to) q = q.lte('ticket_date', to)

  const status = sp.get('status')
  if (status === 'open' || status === 'paid') {
    q = q.eq('status', status)
  }

  const balance = sp.get('balance')
  if (balance === 'pending') {
    q = q.gt('balance_amount', 0)
  } else if (balance === 'cleared') {
    q = q.eq('balance_amount', 0)
  }

  const min = sp.get('min')
  if (min && /^\d+(\.\d+)?$/.test(min)) {
    q = q.gte('total_amount', Number(min))
  }

  const max = sp.get('max')
  if (max && /^\d+(\.\d+)?$/.test(max)) {
    q = q.lte('total_amount', Number(max))
  }

  return q
}

export function validateTicketPayload(body: Record<string, unknown>) {
  const name = String(body.name ?? '').trim()
  const mobile_no = String(body.mobile_no ?? '').trim()
  const application_no = String(body.application_no ?? '').trim()
  const totalStr = String(body.total_amount ?? '').trim()
  const advRaw = String(body.advance_amount ?? '').trim()
  const advanceStr = advRaw === '' ? '0' : advRaw
  const address = String(body.address ?? '').trim()
  const ticket_date = String(body.ticket_date ?? '').trim() || new Date().toISOString().slice(0, 10)

  const errors: Record<string, string> = {}

  if (!name) errors.name = 'Name is required.'
  else if (name.length > 25) errors.name = 'Name can be at most 25 characters.'
  else if (!/^[\p{L}\p{N} .'-]+$/u.test(name)) errors.name = 'Name contains invalid characters.'

  if (!mobile_no) errors.mobile_no = 'Mobile number is required.'
  else if (!/^[6-9][0-9]{9}$/.test(mobile_no)) {
    errors.mobile_no = 'Enter a valid 10 digit Indian mobile number.'
  }

  if (!application_no) errors.application_no = 'Application number is required.'
  else if (application_no.length > 52) errors.application_no = 'At most 52 characters.'
  else if (!/^[A-Za-z0-9\-/\\_.]+$/.test(application_no)) {
    errors.application_no = 'Only letters, numbers and - / \\ _ . are allowed.'
  }

  const totalNum = Number(totalStr)
  if (!/^\d+(\.\d{1,2})?$/.test(totalStr) || isNaN(totalNum)) {
    errors.total_amount = 'Enter a valid amount.'
  } else if (totalNum <= 0) {
    errors.total_amount = 'Total must be greater than 0.'
  } else if (totalNum > 100000) {
    errors.total_amount = 'Maximum is 1,00,000.'
  }

  const advNum = Number(advanceStr)
  if (!/^\d+(\.\d{1,2})?$/.test(advanceStr) || isNaN(advNum)) {
    errors.advance_amount = 'Enter a valid amount.'
  } else if (advNum < 0 || advNum > 100000) {
    errors.advance_amount = 'Maximum is 1,00,000.'
  }

  if (!errors.total_amount && !errors.advance_amount && advNum > totalNum) {
    errors.advance_amount = 'Advance cannot be more than total amount.'
  }

  if (address.length > 250) {
    errors.address = 'Address can be at most 250 characters.'
  }

  if (!validDate(ticket_date)) {
    errors.ticket_date = 'Enter a valid date.'
  }

  return {
    errors,
    clean: {
      name,
      mobile_no,
      application_no,
      total_amount: Math.round(totalNum * 100) / 100,
      advance_amount: Math.round(advNum * 100) / 100,
      address: address || null,
      ticket_date,
    },
  }
}
