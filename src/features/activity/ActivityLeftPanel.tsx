'use client'

import { CheckCircle2, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  CATEGORY_OPTIONS,
  COLOR_PALETTE,
  type Activity,
  type ActivityCategory,
} from './types'
import {
  MONTH_NAMES,
  WEEKDAY_SHORT,
  fmtShortDay,
  formatAgendaDayHeading,
  formatYmd,
  getMonthGridDays,
} from './calendar-helpers'

interface Props {
  miniMonth: Date
  selectedDate: string
  todayStr: string
  byDate: Map<string, Activity[]>
  categoryFilter: ActivityCategory | 'all'
  onCategoryChange: (cat: ActivityCategory | 'all') => void
  onPrevMiniMonth: () => void
  onNextMiniMonth: () => void
  onSelectDate: (dateStr: string) => void
  onAddActivity: (dateStr: string) => void
  onEditActivity: (activity: Activity, dateStr?: string) => void
}

export default function ActivityLeftPanel({
  miniMonth,
  selectedDate,
  todayStr,
  byDate,
  categoryFilter,
  onCategoryChange,
  onPrevMiniMonth,
  onNextMiniMonth,
  onSelectDate,
  onAddActivity,
  onEditActivity,
}: Props) {
  const year = miniMonth.getFullYear()
  const monthIdx = miniMonth.getMonth()
  const days = getMonthGridDays(year, monthIdx)

  // Group expanded activities chronologically from selectedDate/today across both single-day and multi-day ranges
  const anchor = selectedDate < todayStr ? selectedDate : todayStr
  const agendaGroups: [string, Activity[]][] = []
  for (const dateKey of Array.from(byDate.keys()).sort()) {
    if (dateKey < anchor) continue
    const list = byDate.get(dateKey) ?? []
    if (list.length > 0) agendaGroups.push([dateKey, list])
    if (agendaGroups.length >= 12) break
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-zinc-800 bg-[#1e1f22] text-zinc-100 lg:w-[304px] lg:border-b-0 lg:border-r">
      {/* Top bar matching macOS window chrome + quick Add button */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-rose-500/90" />
          <span className="size-2.5 rounded-full bg-amber-400/90" />
          <span className="size-2.5 rounded-full bg-emerald-500/90" />
          <span className="ml-2 text-[11px] font-medium tracking-wide text-zinc-400 uppercase">
            Planner
          </span>
        </div>
        <button
          type="button"
          onClick={() => onAddActivity(selectedDate)}
          title={`Add activity on ${selectedDate}`}
          aria-label="Quick add activity"
          className="inline-flex size-7 items-center justify-center rounded-md bg-zinc-700/80 text-zinc-100 transition hover:bg-zinc-600"
        >
          <Plus className="size-4" />
        </button>
      </div>

      {/* Month Year heading + mini calendar arrows */}
      <div className="flex items-center justify-between px-4 py-2">
        <div className="flex items-baseline gap-1.5">
          <span className="text-xl font-bold tracking-tight text-white">
            {MONTH_NAMES[monthIdx]}
          </span>
          <span className="text-xl font-normal text-rose-500">{year}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevMiniMonth}
            aria-label="Previous month"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={onNextMiniMonth}
            aria-label="Next month"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {/* Mini Month Calendar */}
      <div className="px-3 pb-3">
        <div className="grid grid-cols-7 text-center text-[10px] font-semibold tracking-wider text-zinc-500">
          {WEEKDAY_SHORT.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {days.map((d) => {
            const key = formatYmd(d)
            const inMonth = d.getMonth() === monthIdx
            const isToday = key === todayStr
            const isSelected = key === selectedDate
            const items = byDate.get(key) ?? []

            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDate(key)}
                className={cn(
                  'group flex flex-col items-center justify-center rounded-md py-1 transition',
                  isSelected ? 'bg-zinc-800/90' : 'hover:bg-zinc-800/60',
                )}
              >
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full text-xs',
                    isSelected
                      ? 'bg-sky-500 font-semibold text-white'
                      : isToday
                        ? 'font-semibold text-rose-400 ring-1 ring-rose-500/70'
                        : inMonth
                          ? 'text-zinc-200'
                          : 'text-zinc-600',
                  )}
                >
                  {d.getDate()}
                </span>
                <span className="mt-0.5 flex h-1.5 items-center gap-0.5">
                  {items.slice(0, 3).map((item) => (
                    <span
                      key={item.id}
                      className={cn('size-1 rounded-full', COLOR_PALETTE[item.color].dot)}
                    />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Scrollable Agenda List */}
      <div className="flex-1 overflow-y-auto border-t border-zinc-800 px-4 py-3 lg:max-h-[440px]">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
            Schedule
          </span>
          <button
            type="button"
            onClick={() => onAddActivity(selectedDate)}
            className="text-[11px] font-medium text-sky-400 hover:text-sky-300"
          >
            + Add on {selectedDate}
          </button>
        </div>

        {agendaGroups.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-700/80 px-3 py-5 text-center text-xs text-zinc-400">
            No activities queued for upcoming dates.
            <button
              type="button"
              onClick={() => onAddActivity(selectedDate)}
              className="mt-2 block w-full font-medium text-sky-400 hover:underline"
            >
              Add your first activity
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {agendaGroups.map(([dateStr, dayItems]) => {
              const isSelectedDay = dateStr === selectedDate
              return (
                <div key={dateStr} className="space-y-1.5">
                  <div
                    className={cn(
                      'text-[11px] font-bold tracking-wide',
                      dateStr === todayStr
                        ? 'text-sky-400'
                        : isSelectedDay
                          ? 'text-rose-400'
                          : 'text-zinc-400',
                    )}
                  >
                    {formatAgendaDayHeading(dateStr, todayStr)}
                  </div>
                  <div className="space-y-1.5">
                    {dayItems.map((item) => {
                      const isRange = Boolean(item.end_date && item.end_date > item.activity_date)
                      return (
                        <button
                          key={`${dateStr}-${item.id}`}
                          type="button"
                          onClick={() => onEditActivity(item, dateStr)}
                          className="flex w-full items-start gap-2 rounded-md px-1.5 py-1 text-left transition hover:bg-zinc-800/80"
                        >
                          <span
                            className={cn(
                              'mt-1.5 size-2 shrink-0 rounded-full',
                              COLOR_PALETTE[item.color].dot,
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            {(item.start_time || isRange) && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-400">
                                {item.start_time && <span>{item.start_time}</span>}
                                {isRange && (
                                  <span className="rounded bg-zinc-800 px-1 py-0.2 text-[9px] text-zinc-300">
                                    {fmtShortDay(item.activity_date)} – {fmtShortDay(item.end_date)}
                                  </span>
                                )}
                              </div>
                            )}
                            <div
                              className={cn(
                                'flex items-center gap-1 truncate text-xs font-medium text-zinc-100',
                                item.is_completed && 'text-zinc-400 line-through',
                              )}
                            >
                              {item.is_completed && (
                                <CheckCircle2 className="size-3 shrink-0 text-emerald-400" />
                              )}
                              <span className="truncate">{item.title}</span>
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Category Filter Footer */}
      <div className="border-t border-zinc-800 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onCategoryChange('all')}
            className={cn(
              'rounded px-2 py-1 text-[11px] font-medium transition',
              categoryFilter === 'all'
                ? 'bg-zinc-700 text-white'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200',
            )}
          >
            All
          </button>
          {CATEGORY_OPTIONS.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => onCategoryChange(c.value)}
              className={cn(
                'rounded px-2 py-1 text-[11px] font-medium transition',
                categoryFilter === c.value
                  ? 'bg-zinc-700 text-white'
                  : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </aside>
  )
}
