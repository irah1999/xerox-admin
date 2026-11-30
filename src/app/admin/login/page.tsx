import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import LoginClient from '@/features/auth/LoginClient'
import { requireAdmin } from '@/lib/admin-guard'

export const dynamic = 'force-dynamic'

export default async function AdminLoginPage() {
  const ctx = await requireAdmin()
  if (ctx) {
    redirect('/admin/tickets')
  }

  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-muted">Loading…</div>}>
      <LoginClient />
    </Suspense>
  )
}
