import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'

export async function GET() {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)
  return jsonOk({
    id: ctx.admin.id,
    username: ctx.admin.username,
    name: ctx.admin.name,
    last_login_at: ctx.admin.last_login_at,
  })
}
