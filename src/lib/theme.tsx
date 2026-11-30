'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Theme = 'system' | 'light' | 'dark'
type ThemeCtx = { theme: Theme; resolvedDark: boolean; setTheme: (t: Theme) => void }

const Ctx = createContext<ThemeCtx>({ theme: 'system', resolvedDark: false, setTheme: () => {} })

const read = (): Theme => {
  if (typeof window === 'undefined') return 'system'
  try {
    return (localStorage.getItem('theme') as Theme) || 'system'
  } catch {
    return 'system'
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(read)
  const [systemDark, setSystemDark] = useState(false)

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      setSystemDark(mq.matches)
      const isDark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', isDark)
    }
    sync()
    try {
      localStorage.setItem('theme', theme)
    } catch {
      /* ignore */
    }
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [theme])

  const resolvedDark = theme === 'dark' || (theme === 'system' && systemDark)

  return <Ctx.Provider value={{ theme, resolvedDark, setTheme }}>{children}</Ctx.Provider>
}

export const useTheme = () => useContext(Ctx)
