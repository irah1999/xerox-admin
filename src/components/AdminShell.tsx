'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ExternalLink,
  GitBranch,
  GraduationCap,
  Layers,
  LogOut,
  Megaphone,
  Menu,
  Monitor,
  Moon,
  Settings,
  Sun,
  Ticket,
  User,
  Wallet,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTheme, type Theme } from '@/lib/theme'
import { cn, fmtDateTime } from '@/lib/utils'

export type AdminProfile = {
  id: number
  username: string
  name: string
  last_login_at: string | null
}

const TOP_NAV = [
  { to: '/admin/tickets', label: 'Tickets', icon: Ticket },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
]

const MASTER_NAV = [{ to: '/admin/master/branches', label: 'Branch', icon: GitBranch }]

const BOTTOM_NAV = [
  { to: '/admin/reports', label: 'Report', icon: BarChart3 },
  { to: '/admin/income-outcome', label: 'IN/OUT Come', icon: Wallet },
  { to: '/admin/exam', label: 'Exam', icon: GraduationCap },
  { to: '/admin/activity', label: 'Activity', icon: CalendarDays },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const opts: { v: Theme; icon: typeof Sun; label: string }[] = [
    { v: 'light', icon: Sun, label: 'Light' },
    { v: 'dark', icon: Moon, label: 'Dark' },
    { v: 'system', icon: Monitor, label: 'System' },
  ]
  return (
    <div className="flex rounded-lg border border-border bg-card p-0.5" role="group" aria-label="Theme">
      {opts.map(({ v, icon: I, label }) => (
        <button
          key={v}
          onClick={() => setTheme(v)}
          aria-label={label}
          title={label}
          aria-pressed={theme === v}
          className={cn(
            'rounded-md p-1.5',
            theme === v ? 'bg-primary text-primary-fg' : 'text-muted hover:text-fg',
          )}
        >
          <I className="size-4" />
        </button>
      ))}
    </div>
  )
}

export default function AdminShell({
  admin,
  children,
}: {
  admin: AdminProfile
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const inMaster = pathname.startsWith('/admin/master')
  const [masterOpen, setMasterOpen] = useState(inMaster)

  useEffect(() => {
    const expired = () => {
      router.replace('/admin/login')
      router.refresh()
    }
    window.addEventListener('auth:expired', expired)
    return () => window.removeEventListener('auth:expired', expired)
  }, [router])

  const logout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace('/admin/login')
    router.refresh()
  }

  const title =
    MASTER_NAV.find((n) => pathname.startsWith(n.to))?.label ??
    [...TOP_NAV, ...BOTTOM_NAV].find((n) => pathname.startsWith(n.to))?.label ??
    'Admin'

  return (
    <div className="min-h-screen lg:flex">
      {open && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-64 border-r border-border bg-card transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center gap-2 border-b border-border px-5 font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-fg">X</span>{' '}
          Xerox Admin
        </div>
        <nav className="space-y-1 p-3">
          {TOP_NAV.map(({ to, label, icon: I }) => {
            const isActive = pathname.startsWith(to)
            return (
              <Link
                key={to}
                href={to}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
                  isActive ? 'bg-primary text-primary-fg' : 'text-muted hover:bg-accent hover:text-fg',
                )}
              >
                <I className="size-4" /> {label}
              </Link>
            )
          })}

          <div>
            <button
              type="button"
              onClick={() => setMasterOpen((v) => !v)}
              aria-expanded={masterOpen || inMaster}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium',
                inMaster ? 'bg-accent text-fg' : 'text-muted hover:bg-accent hover:text-fg',
              )}
            >
              <span className="flex items-center gap-3">
                <Layers className="size-4" /> Master
              </span>
              <ChevronDown
                className={cn('size-4 transition-transform', (masterOpen || inMaster) && 'rotate-180')}
              />
            </button>
            {(masterOpen || inMaster) && (
              <div className="mt-1 space-y-1 pl-4">
                {MASTER_NAV.map(({ to, label, icon: I }) => {
                  const isActive = pathname.startsWith(to)
                  return (
                    <Link
                      key={to}
                      href={to}
                      onClick={() => setOpen(false)}
                      className={cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                        isActive
                          ? 'bg-primary text-primary-fg'
                          : 'text-muted hover:bg-accent hover:text-fg',
                      )}
                    >
                      <I className="size-4" /> {label}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {BOTTOM_NAV.map(({ to, label, icon: I }) => {
            const isActive = pathname.startsWith(to)
            return (
              <Link
                key={to}
                href={to}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
                  isActive ? 'bg-primary text-primary-fg' : 'text-muted hover:bg-accent hover:text-fg',
                )}
              >
                <I className="size-4" /> {label}
              </Link>
            )
          })}

          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted hover:bg-accent hover:text-fg"
          >
            <ExternalLink className="size-4" /> View public site
          </a>
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              className="rounded-md p-2 hover:bg-accent lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>
            <h1 className="text-lg font-semibold">{title}</h1>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <div className="relative">
              <button
                onClick={() => setMenu(!menu)}
                aria-label="Profile"
                aria-expanded={menu}
                className="grid size-9 place-items-center rounded-full bg-accent text-primary"
              >
                <User className="size-4" />
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                  <div className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-border bg-card p-4 shadow-lg">
                    <p className="font-semibold">{admin.name}</p>
                    <p className="truncate text-sm text-muted">{admin.username}</p>
                    <p className="mt-2 text-xs text-muted">
                      Last login: {fmtDateTime(admin.last_login_at)}
                    </p>
                    <button
                      onClick={logout}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-border py-2 text-sm font-medium text-danger hover:bg-accent"
                    >
                      <LogOut className="size-4" /> Logout
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
