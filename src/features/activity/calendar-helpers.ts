import type { Activity, CalendarView } from './types'

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export const WEEKDAY_SHORT = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

export function parseYmd(str: string): Date {
  const [y, m, d] = str.split('-').map(Number)
  return new Date(y || 2025, (m || 1) - 1, d || 1)
}

export function formatYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(d: Date, days: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
  return next
}

export function addMonths(d: Date, months: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + months, 1)
}

export function startOfWeek(d: Date): Date {
  return addDays(d, -d.getDay())
}

export function getMonthGridDays(year: number, monthIndex: number): Date[] {
  const first = new Date(year, monthIndex, 1)
  const start = startOfWeek(first)
  const last = new Date(year, monthIndex + 1, 0)
  const totalCells = first.getDay() + last.getDate() > 35 ? 42 : 35
  return Array.from({ length: totalCells }, (_, i) => addDays(start, i))
}

export function getWeekDays(d: Date): Date[] {
  const start = startOfWeek(d)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** Date range fetched for the main calendar + left mini-month panel. */
export function getFetchRange(
  view: CalendarView,
  cursor: Date,
  miniMonth: Date,
): { dateFrom: string; dateTo: string } {
  const ranges: Date[] = []

  const miniDays = getMonthGridDays(miniMonth.getFullYear(), miniMonth.getMonth())
  ranges.push(miniDays[0], miniDays[miniDays.length - 1])

  if (view === 'year') {
    ranges.push(new Date(cursor.getFullYear(), 0, 1), new Date(cursor.getFullYear(), 11, 31))
  } else if (view === 'month') {
    const mDays = getMonthGridDays(cursor.getFullYear(), cursor.getMonth())
    ranges.push(mDays[0], mDays[mDays.length - 1])
  } else if (view === 'week') {
    const wDays = getWeekDays(cursor)
    ranges.push(wDays[0], wDays[6])
  } else {
    ranges.push(addDays(cursor, -1), addDays(cursor, 7))
  }

  let min = ranges[0]
  let max = ranges[0]
  for (const dt of ranges) {
    if (dt.getTime() < min.getTime()) min = dt
    if (dt.getTime() > max.getTime()) max = dt
  }
  return { dateFrom: formatYmd(min), dateTo: formatYmd(max) }
}

/** Label shown above/beside the toolbar for the current calendar range. */
export function formatRangeTitle(view: CalendarView, cursor: Date): string {
  if (view === 'year') return String(cursor.getFullYear())
  if (view === 'month') return `${MONTH_NAMES[cursor.getMonth()]} ${cursor.getFullYear()}`
  if (view === 'day') {
    return cursor.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }
  const wDays = getWeekDays(cursor)
  const start = wDays[0]
  const end = wDays[6]
  const sameMonth = start.getMonth() === end.getMonth()
  if (sameMonth) {
    return `${MONTH_NAMES[start.getMonth()]} ${start.getDate()} - ${end.getDate()}, ${end.getFullYear()}`
  }
  return `${MONTH_NAMES[start.getMonth()].slice(0, 3)} ${start.getDate()} - ${MONTH_NAMES[end.getMonth()].slice(0, 3)} ${end.getDate()}, ${end.getFullYear()}`
}

/** Human-friendly heading for agenda groups (`TODAY 12/3/2026`, `TOMORROW ...`, `MONDAY ...`). */
export function formatAgendaDayHeading(dateStr: string, todayStr: string): string {
  const dt = parseYmd(dateStr)
  const tomorrowStr = formatYmd(addDays(parseYmd(todayStr), 1))
  const shortDate = `${dt.getDate()}/${dt.getMonth() + 1}/${String(dt.getFullYear()).slice(-2)}`
  if (dateStr === todayStr) return `TODAY ${shortDate}`
  if (dateStr === tomorrowStr) return `TOMORROW ${shortDate}`
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase()
  return `${weekday} ${shortDate}`
}

/** Number of inclusive days between two YYYY-MM-DD dates. */
export function daySpanCount(startStr: string, endStr: string): number {
  if (!startStr || !endStr || endStr < startStr) return 1
  const s = parseYmd(startStr)
  const e = parseYmd(endStr)
  return Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1
}

/** Format compact date label like `Dec 5` for multi-day pills. */
export function fmtShortDay(dateStr: string): string {
  const dt = parseYmd(dateStr)
  return `${MONTH_NAMES[dt.getMonth()].slice(0, 3)} ${dt.getDate()}`
}

/** Expand single-day and date-range activities onto each visible YYYY-MM-DD date key. */
export function expandActivitiesByDate(
  activities: Activity[],
  rangeFrom: string,
  rangeTo: string,
): Map<string, Activity[]> {
  const map = new Map<string, Activity[]>()
  for (const item of activities) {
    const itemEnd = item.end_date && item.end_date >= item.activity_date ? item.end_date : item.activity_date
    const fromStr = item.activity_date > rangeFrom ? item.activity_date : rangeFrom
    const toStr = itemEnd < rangeTo ? itemEnd : rangeTo
    if (toStr < fromStr) continue

    let cursor = parseYmd(fromStr)
    for (let step = 0; step <= 450; step++) {
      const key = formatYmd(cursor)
      if (key > toStr) break
      const arr = map.get(key)
      if (arr) arr.push(item)
      else map.set(key, [item])
      cursor = addDays(cursor, 1)
    }
  }
  return map
}
