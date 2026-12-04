import { NextRequest } from 'next/server'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'

export async function PUT(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  if (ctx.admin.is_hidden) {
    return jsonFail('Hidden account credentials cannot be modified.', 403)
  }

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

  const normalizedUsername = username.toLowerCase()
  const emailChanged = normalizedUsername !== (ctx.user.email ?? '').toLowerCase()
  const passwordChanged = newPassword !== ''

  if (emailChanged) {
    const { error: rpcErr } = await ctx.supabase.rpc('update_own_admin_credentials', {
      p_new_username: normalizedUsername,
    })
    if (rpcErr) {
      const msg = rpcErr.message.replace(/^[A-Z_]+:\s*/, '')
      return jsonFail('Validation failed.', 422, { username: msg })
    }
  }

  if (passwordChanged) {
    const { error: updAuthErr } = await ctx.supabase.auth.updateUser({
      password: newPassword,
    })
    if (updAuthErr) {
      return jsonFail(updAuthErr.message, 422, { new_password: updAuthErr.message })
    }
  }

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'admin_credentials',
    entity_id: ctx.admin.id,
    old_values: { username: ctx.admin.username },
    new_values: { username: normalizedUsername, password_changed: passwordChanged },
  })

  await ctx.supabase.auth.signOut({ scope: 'global' })

  return jsonOk(null, 'Login details updated. Please login again.')
}
