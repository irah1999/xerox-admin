import { NextRequest } from 'next/server'
import { revalidatePath } from 'next/cache'
import { jsonFail, jsonOk, requireAdmin } from '@/lib/admin-guard'

export async function PUT(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const num = String(body.whatsapp_number ?? '').trim()
  if (!/^[6-9][0-9]{9}$/.test(num)) {
    return jsonFail('Validation failed.', 422, {
      whatsapp_number: 'Enter a valid 10 digit Indian mobile number.',
    })
  }

  const { data: oldRow } = await ctx.supabase
    .from('settings')
    .select('setting_value')
    .eq('setting_key', 'whatsapp_number')
    .maybeSingle()

  const { error } = await ctx.supabase
    .from('settings')
    .upsert({ setting_key: 'whatsapp_number', setting_value: num }, { onConflict: 'setting_key' })

  if (error) return jsonFail(error.message, 500)

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'update',
    entity: 'settings',
    old_values: { whatsapp_number: oldRow?.setting_value ?? null },
    new_values: { whatsapp_number: num },
  })

  revalidatePath('/')
  return jsonOk({ whatsapp_number: num }, 'WhatsApp number updated.')
}
