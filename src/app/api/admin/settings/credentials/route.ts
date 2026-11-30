import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'

export async function PUT(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const username = String(body.username ?? '').trim()
  const currentPassword = String(body.current_password ?? '')
  const newPassword = String(body.new_password ?? '')
  const confirmPassword = String(body.confirm_password ?? '')

  const err: Record<string, string> = {}
  if (!username || username.length > 100 || !username.includes('@')) {
    err.username = 'Enter a valid email username (max 100 characters).'
  }
  if (!currentPassword) {
    err.current_password = 'Current password is incorrect.'
  }
  if (newPassword !== '') {
    if (newPassword.length < 8 || newPassword.length > 72) {
      err.new_password = 'New password must be 8 to 72 characters.'
    } else if (newPassword !== confirmPassword) {
      err.confirm_password = 'Passwords do not match.'
    }
  }
  if (Object.keys(err).length > 0) {
    return jsonFail('Validation failed.', 422, err)
  }

  // Verify current password against Supabase Auth
  const { error: verifyErr } = await ctx.supabase.auth.signInWithPassword({
    email: ctx.user.email!,
    password: currentPassword,
  })
  if (verifyErr) {
    return jsonFail('Validation failed.', 422, {
      current_password: 'Current password is incorrect.',
    })
  }

  const emailChanged = username.toLowerCase() !== (ctx.user.email ?? '').toLowerCase()
  const passwordChanged = newPassword !== ''

  if (emailChanged || passwordChanged) {
    const { error: updAuthErr } = await ctx.supabase.auth.updateUser({
      ...(emailChanged ? { email: username } : {}),
      ...(passwordChanged ? { password: newPassword } : {}),
    })
    if (updAuthErr) {
      return jsonFail(
        updAuthErr.message,
        422,
        emailChanged ? { username: updAuthErr.message } : { new_password: updAuthErr.message },
      )
    }
  }

  await ctx.supabase
    .from('admins')
    .update({ username })
    .eq('id', ctx.admin.id)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'admin_credentials',
    entity_id: ctx.admin.id,
    old_values: { username: ctx.admin.username },
    new_values: { username, password_changed: passwordChanged },
  })

  await ctx.supabase.auth.signOut({ scope: 'global' })

  return jsonOk(null, 'Login details updated. Please login again.')
}
