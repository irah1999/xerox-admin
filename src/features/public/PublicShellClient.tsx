'use client'

import Link from 'next/link'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/lib/theme'
import { usePublicConfig, type PublicConfig } from './publicApi'

export default function PublicShellClient({
  initialConfig,
  children,
}: {
  initialConfig: PublicConfig
  children: React.ReactNode
}) {
  const { data } = usePublicConfig(initialConfig)
  const { resolvedDark, setTheme } = useTheme()

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-fg">X</span>
            <span className="truncate">{data?.shop_name || 'Job Announcements'}</span>
          </Link>
          <button
            onClick={() => setTheme(resolvedDark ? 'light' : 'dark')}
            aria-label={`Switch to ${resolvedDark ? 'light' : 'dark'} mode`}
            className="rounded-lg border border-border p-2 text-muted hover:text-fg"
          >
            {resolvedDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </header>
      {children}
      <footer className="mx-auto max-w-7xl px-4 py-10 text-center text-sm text-muted">
        © {new Date().getFullYear()} {data?.shop_name}
      </footer>
    </div>
  )
}
