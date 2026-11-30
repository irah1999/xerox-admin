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
    username: ctx.admin.username,
    whatsapp_number: data?.setting_value ?? '',
  })
}
