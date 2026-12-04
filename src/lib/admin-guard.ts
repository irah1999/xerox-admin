import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export type AdminRow = {
  id: number
  auth_user_id: string
  username: string
  name: string
  is_active: boolean
  is_hidden: boolean
  last_login_at: string | null
}

export function jsonOk<T>(
  data: T,
  message = '',
  meta: Record<string, unknown> = {},
  status = 200,
) {
  return NextResponse.json(
    { success: true, data, meta, message, errors: {} },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
}

export function jsonFail(
  message: string,
  status = 400,
  errors: Record<string, string> = {},
) {
  return NextResponse.json(
    { success: false, data: null, meta: {}, message, errors },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
}

/** Verifies Supabase Auth user via getUser() and checks active row in public.admins. */
export async function requireAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return null
  }

  const { data: admin } = await supabase
    .from('admins')
    .select('id, auth_user_id, username, name, is_active, is_hidden, last_login_at')
    .eq('auth_user_id', user.id)
    .eq('is_active', true)
    .maybeSingle<AdminRow>()

  if (!admin) {
    return null
  }

  return { supabase, user, admin }
}

export function validDate(d?: string | null): string | null {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null
  const [y, m, day] = d.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, day))
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== day
  ) {
    return null
  }
  return d
}
