import clsx, { type ClassValue } from 'clsx'

export const cn = (...v: ClassValue[]) => clsx(v)

export const inr = (n: number | string) =>
  'Rs. ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const fmtDate = (d?: string | null) => {
  if (!d) return '-'
  const dt = new Date(d.includes('T') ? d : d.replace(' ', 'T'))
  return isNaN(+dt) ? d : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const fmtDateTime = (d?: string | null) => {
  if (!d) return '-'
  const dt = new Date(d.includes('T') ? d : d.replace(' ', 'T'))
  return isNaN(+dt)
    ? d
    : dt.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export const timeAgo = (d: string) => {
  const s = Math.max(0, (Date.now() - new Date(d.includes('T') ? d : d.replace(' ', 'T')).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} hours ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} days ago`
  return fmtDate(d)
}

export const isNew = (d: string) => Date.now() - new Date(d.includes('T') ? d : d.replace(' ', 'T')).getTime() < 48 * 3600 * 1000

/** yyyy-mm-dd in local (IST for the shop) time */
export const ymd = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
