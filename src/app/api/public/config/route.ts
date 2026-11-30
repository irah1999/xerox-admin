import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('settings')
    .select('setting_key, setting_value')
    .in('setting_key', ['whatsapp_number', 'shop_name', 'whatsapp_message_template'])

  const map = Object.fromEntries((data ?? []).map((r) => [r.setting_key, r.setting_value ?? '']))

  return NextResponse.json(
    {
      success: true,
      data: {
        whatsapp_number: map.whatsapp_number ?? '',
        shop_name: map.shop_name ?? 'Xerox & Online Service',
        message_template:
          map.whatsapp_message_template || 'Vanakkam 🙏 I want to apply for: {title}. Link: {link}',
        site_url: (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, ''),
      },
      meta: {},
      message: '',
      errors: {},
    },
    { headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' } },
  )
}
