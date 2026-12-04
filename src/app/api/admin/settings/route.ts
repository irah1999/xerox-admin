import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'

export async function GET() {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const { data } = await ctx.supabase
    .from('settings')
    .select('setting_value')
    .eq('setting_key', 'whatsapp_number')
    .maybeSingle()

  return jsonOk({
    username: ctx.admin.is_hidden ? '' : ctx.admin.username,
    is_hidden_user: ctx.admin.is_hidden,
    whatsapp_number: data?.setting_value ?? '',
  })
}
