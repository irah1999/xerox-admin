export type ActivityCategory = 'activity' | 'meeting' | 'reminder' | 'task'
export type ActivityColor = 'blue' | 'green' | 'red' | 'amber' | 'purple'
export type CalendarView = 'day' | 'week' | 'month' | 'year'

export interface Activity {
  id: number
  activity_date: string
  end_date: string
  start_time: string | null
  title: string
  description: string | null
  category: ActivityCategory
  color: ActivityColor
  is_completed: boolean
  created_at: string
  updated_at: string
}

export const CATEGORY_OPTIONS: { value: ActivityCategory; label: string }[] = [
  { value: 'activity', label: 'Activity' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'reminder', label: 'Reminder' },
  { value: 'task', label: 'Task' },
]

export const COLOR_PALETTE: Record<
  ActivityColor,
  {
    label: string
    dot: string
    pill: string
    card: string
    ring: string
  }
> = {
  blue: {
    label: 'Blue',
    dot: 'bg-sky-500',
    pill: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800',
    card: 'border-l-4 border-l-sky-500',
    ring: 'ring-sky-500',
  },
  green: {
    label: 'Green',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    card: 'border-l-4 border-l-emerald-500',
    ring: 'ring-emerald-500',
  },
  red: {
    label: 'Red',
    dot: 'bg-rose-500',
    pill: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
    card: 'border-l-4 border-l-rose-500',
    ring: 'ring-rose-500',
  },
  amber: {
    label: 'Amber',
    dot: 'bg-amber-500',
    pill: 'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
    card: 'border-l-4 border-l-amber-500',
    ring: 'ring-amber-500',
  },
  purple: {
    label: 'Purple',
    dot: 'bg-violet-500',
    pill: 'bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-800',
    card: 'border-l-4 border-l-violet-500',
    ring: 'ring-violet-500',
  },
}
