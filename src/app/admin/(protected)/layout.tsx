import { redirect } from 'next/navigation'
import AdminShell from '@/components/AdminShell'
import { requireAdmin } from '@/lib/admin-guard'

export const dynamic = 'force-dynamic'

export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAdmin()
  if (!ctx) {
    redirect('/admin/login')
  }

  return (
    <AdminShell
      admin={{
        id: ctx.admin.id,
        username: ctx.admin.username,
        name: ctx.admin.name,
        last_login_at: ctx.admin.last_login_at,
      }}
    >
      {children}
    </AdminShell>
  )
}
