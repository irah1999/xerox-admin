'use client'

import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { useDebounce } from '@/lib/useDebounce'
import { cn, ymd } from '@/lib/utils'
import { Button, ConfirmDialog } from '@/components/ui'
import ActivityLeftPanel from './ActivityLeftPanel'
import ActivityModal from './ActivityModal'
import { COLOR_PALETTE, type Activity, type ActivityCategory, type CalendarView } from './types'
import {
  MONTH_NAMES,
  WEEKDAY_SHORT,
  addDays,
  addMonths,
  expandActivitiesByDate,
  fmtShortDay,
  formatRangeTitle,
  formatYmd,
  getFetchRange,
  getMonthGridDays,
  getWeekDays,
  parseYmd,
} from './calendar-helpers'

const VIEW_TABS: { value: CalendarView; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]

export default function ActivityClient() {
  const qc = useQueryClient()
  const todayStr = ymd()
  const [view, setView] = useState<CalendarView>('month')
  const [cursorDate, setCursorDate] = useState<Date>(() => parseYmd(todayStr))
  const [miniMonth, setMiniMonth] = useState<Date>(() => {
    const d = parseYmd(todayStr)
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [selectedDate, setSelectedDate] = useState<string>(todayStr)
  const [search, setSearch] = useState('')
  const dSearch = useDebounce(search, 300)
  const [categoryFilter, setCategoryFilter] = useState<ActivityCategory | 'all'>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [modalDate, setModalDate] = useState(todayStr)
  const [editing, setEditing] = useState<Activity | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { dateFrom, dateTo } = useMemo(
    () => getFetchRange(view, cursorDate, miniMonth),
    [view, cursorDate, miniMonth],
  )

  const queryParams = useMemo(() => {
    const sp = new URLSearchParams({
      date_from: dateFrom,
      date_to: dateTo,
    })
    if (dSearch.trim()) sp.set('search', dSearch.trim())
    if (categoryFilter !== 'all') sp.set('category', categoryFilter)
    return sp.toString()
  }, [dateFrom, dateTo, dSearch, categoryFilter])

  const { data: activities = [], isFetching } = useQuery({
    queryKey: ['activities', queryParams],
    queryFn: async () => {
      const res = await apiFetch<Activity[]>(`/activities?${queryParams}`)
      return res.data ?? []
    },
  })

  const byDate = useMemo(
    () => expandActivitiesByDate(activities, dateFrom, dateTo),
    [activities, dateFrom, dateTo],
  )

  function refresh() {
    void qc.invalidateQueries({ queryKey: ['activities'] })
  }

  function openCreate(dateStr: string) {
    setSelectedDate(dateStr)
    setEditing(null)
    setModalDate(dateStr)
    setModalOpen(true)
  }

  function openEdit(act: Activity, clickedDate?: string) {
    setSelectedDate(clickedDate ?? act.activity_date)
    setEditing(act)
    setModalDate(act.activity_date)
    setModalOpen(true)
  }

  function handleSelectDate(dateStr: string) {
    setSelectedDate(dateStr)
    const parsed = parseYmd(dateStr)
    setCursorDate(parsed)
    setMiniMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1))
  }

  function stepRange(dir: -1 | 1) {
    let next: Date
    if (view === 'day') next = addDays(cursorDate, dir)
    else if (view === 'week') next = addDays(cursorDate, dir * 7)
    else if (view === 'month') next = addMonths(cursorDate, dir)
    else next = new Date(cursorDate.getFullYear() + dir, cursorDate.getMonth(), 1)

    setCursorDate(next)
    setMiniMonth(new Date(next.getFullYear(), next.getMonth(), 1))
    setSelectedDate(formatYmd(next))
  }

  function goToday() {
    const t = parseYmd(todayStr)
    setCursorDate(t)
    setMiniMonth(new Date(t.getFullYear(), t.getMonth(), 1))
    setSelectedDate(todayStr)
  }

  function handleExport(format: 'xlsx' | 'xls' | 'csv') {
    const sp = new URLSearchParams({
      format,
      date_from: dateFrom,
      date_to: dateTo,
    })
    if (dSearch.trim()) sp.set('search', dSearch.trim())
    if (categoryFilter !== 'all') sp.set('category', categoryFilter)
    window.location.href = `/api/admin/activities/export?${sp.toString()}`
  }

  async function toggleCompleted(act: Activity) {
    try {
      await apiFetch(`/activities/${act.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_completed: !act.is_completed }),
      })
      refresh()
    } catch (err) {
      toast.error(apiErrors(err).message)
    }
  }

  async function confirmDeleteDirect() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await apiFetch(`/activities/${deleteTarget.id}`, { method: 'DELETE' })
      toast.success('Activity deleted.')
      setDeleteTarget(null)
      refresh()
    } catch (err) {
      toast.error(apiErrors(err).message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Activity &amp; Meetings</h1>
          <p className="text-xs text-muted">
            Click any day or set From/To dates to schedule single-day or common between-date tasks and export reports.
          </p>
        </div>
        <Button onClick={() => openCreate(selectedDate)}>
          <Plus className="size-4" /> New Activity
        </Button>
      </div>

      {/* Split Calendar Window */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:flex-row">
        <ActivityLeftPanel
          miniMonth={miniMonth}
          selectedDate={selectedDate}
          todayStr={todayStr}
          byDate={byDate}
          categoryFilter={categoryFilter}
          onCategoryChange={setCategoryFilter}
          onPrevMiniMonth={() => setMiniMonth((m) => addMonths(m, -1))}
          onNextMiniMonth={() => setMiniMonth((m) => addMonths(m, 1))}
          onSelectDate={handleSelectDate}
          onAddActivity={openCreate}
          onEditActivity={openEdit}
        />

        {/* Right Main Calendar Area */}
        <section className="flex min-w-0 flex-1 flex-col">
          {/* Top Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
            {/* Prev / Today / Next */}
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center overflow-hidden rounded-lg border border-border bg-card">
                <button
                  type="button"
                  onClick={() => stepRange(-1)}
                  aria-label="Previous"
                  className="px-2.5 py-1.5 text-muted hover:bg-accent hover:text-foreground"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={goToday}
                  className="border-x border-border px-3 py-1 text-xs font-medium hover:bg-accent"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => stepRange(1)}
                  aria-label="Next"
                  className="px-2.5 py-1.5 text-muted hover:bg-accent hover:text-foreground"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <span className="text-sm font-semibold">{formatRangeTitle(view, cursorDate)}</span>
              {isFetching && <span className="text-[11px] text-muted">Syncing...</span>}
            </div>

            {/* Day | Week | Month | Year segmented control */}
            <div className="inline-flex overflow-hidden rounded-lg border border-border bg-muted-surface/60 p-0.5">
              {VIEW_TABS.map((tab) => {
                const active = view === tab.value
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setView(tab.value)}
                    className={cn(
                      'rounded-md px-3 py-1 text-xs font-medium transition',
                      active
                        ? 'bg-rose-500 text-white shadow-xs'
                        : 'text-muted hover:text-foreground',
                    )}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            {/* Search + Export Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="h-8 w-36 rounded-lg border border-border bg-card pr-2.5 pl-8 text-xs placeholder:text-muted focus:border-primary focus:outline-none sm:w-44"
                />
              </div>
              <div className="inline-flex items-center overflow-hidden rounded-lg border border-border bg-card">
                {(['xlsx', 'xls', 'csv'] as const).map((fmt, idx) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleExport(fmt)}
                    title={`Export visible range as ${fmt.toUpperCase()}`}
                    className={cn(
                      'inline-flex h-8 items-center gap-1 px-2.5 text-[11px] font-semibold uppercase hover:bg-accent',
                      idx > 0 && 'border-l border-border',
                    )}
                  >
                    <Download className="size-3 text-muted" />
                    {fmt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Active View Canvas */}
          {view === 'month' && (
            <MonthView
              cursorDate={cursorDate}
              selectedDate={selectedDate}
              todayStr={todayStr}
              byDate={byDate}
              onClickDay={openCreate}
              onClickActivity={openEdit}
              onSwitchToDay={(dateStr) => {
                handleSelectDate(dateStr)
                setView('day')
              }}
            />
          )}

          {view === 'week' && (
            <WeekView
              cursorDate={cursorDate}
              selectedDate={selectedDate}
              todayStr={todayStr}
              byDate={byDate}
              onClickDay={openCreate}
              onClickActivity={openEdit}
              onToggleComplete={toggleCompleted}
            />
          )}

          {view === 'day' && (
            <DayView
              selectedDate={selectedDate}
              items={byDate.get(selectedDate) ?? []}
              onAdd={() => openCreate(selectedDate)}
              onEdit={openEdit}
              onToggleComplete={toggleCompleted}
              onDelete={setDeleteTarget}
            />
          )}

          {view === 'year' && (
            <YearView
              year={cursorDate.getFullYear()}
              selectedDate={selectedDate}
              todayStr={todayStr}
              byDate={byDate}
              onOpenMonth={(monthIdx) => {
                const next = new Date(cursorDate.getFullYear(), monthIdx, 1)
                setCursorDate(next)
                setMiniMonth(next)
                setView('month')
              }}
              onClickDay={openCreate}
            />
          )}
        </section>
      </div>

      <ActivityModal
        open={modalOpen}
        initialDate={modalDate}
        activity={editing}
        onClose={() => setModalOpen(false)}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Activity"
        message={`Delete "${deleteTarget?.title ?? ''}"?`}
        loading={deleting}
        onConfirm={confirmDeleteDirect}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}

function MonthView({
  cursorDate,
  selectedDate,
  todayStr,
  byDate,
  onClickDay,
  onClickActivity,
  onSwitchToDay,
}: {
  cursorDate: Date
  selectedDate: string
  todayStr: string
  byDate: Map<string, Activity[]>
  onClickDay: (dateStr: string) => void
  onClickActivity: (act: Activity, dateStr?: string) => void
  onSwitchToDay: (dateStr: string) => void
}) {
  const year = cursorDate.getFullYear()
  const monthIdx = cursorDate.getMonth()
  const days = getMonthGridDays(year, monthIdx)

  return (
    <div className="flex flex-1 flex-col">
      <div className="grid grid-cols-7 border-b border-border bg-muted-surface/40">
        {WEEKDAY_SHORT.map((w) => (
          <div
            key={w}
            className="py-2 text-center text-[11px] font-semibold tracking-wider text-muted"
          >
            {w}
          </div>
        ))}
      </div>
      <div className="grid flex-1 grid-cols-7 auto-rows-fr">
        {days.map((d) => {
          const dateStr = formatYmd(d)
          const inMonth = d.getMonth() === monthIdx
          const isToday = dateStr === todayStr
          const isSelected = dateStr === selectedDate
          const dayItems = byDate.get(dateStr) ?? []
          const isFirst = d.getDate() === 1
          const visible = dayItems.slice(0, 3)
          const overflow = dayItems.length - visible.length

          return (
            <div
              key={dateStr}
              role="button"
              tabIndex={0}
              onClick={() => onClickDay(dateStr)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onClickDay(dateStr)
                }
              }}
              className={cn(
                'group min-h-[104px] cursor-pointer border-r border-b border-border p-1.5 text-left transition hover:bg-accent/40 nth-[7n]:border-r-0',
                !inMonth && 'bg-muted-surface/25 text-muted',
                isSelected && 'bg-sky-50/70 dark:bg-sky-950/20',
              )}
            >
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-medium text-muted opacity-0 transition group-hover:opacity-100">
                  + Add
                </span>
                <span
                  className={cn(
                    'inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-medium',
                    isToday
                      ? 'bg-sky-500 font-bold text-white'
                      : isSelected
                        ? 'bg-rose-500 font-semibold text-white'
                        : inMonth
                          ? 'text-foreground'
                          : 'text-muted',
                  )}
                >
                  {isFirst ? `${MONTH_NAMES[d.getMonth()].slice(0, 3)} 1` : d.getDate()}
                </span>
              </div>

              <div className="space-y-1">
                {visible.map((act) => {
                  const isRange = Boolean(act.end_date && act.end_date > act.activity_date)
                  return (
                    <button
                      key={`${dateStr}-${act.id}`}
                      type="button"
                      title={
                        isRange
                          ? `${act.title} (${act.activity_date} → ${act.end_date})`
                          : act.title
                      }
                      onClick={(e) => {
                        e.stopPropagation()
                        onClickActivity(act, dateStr)
                      }}
                      className={cn(
                        'flex w-full items-center gap-1 rounded border px-1.5 py-0.5 text-left text-[11px] font-medium transition hover:opacity-90',
                        COLOR_PALETTE[act.color].pill,
                        act.is_completed && 'opacity-65 line-through',
                      )}
                    >
                      <span
                        className={cn('size-1.5 shrink-0 rounded-full', COLOR_PALETTE[act.color].dot)}
                      />
                      <span className="truncate">
                        {act.start_time ? `${act.start_time} · ` : ''}
                        {act.title}
                      </span>
                      {isRange && (
                        <CalendarRange className="ml-auto size-2.5 shrink-0 opacity-75" />
                      )}
                    </button>
                  )
                })}
                {overflow > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSwitchToDay(dateStr)
                    }}
                    className="w-full px-1 text-left text-[11px] font-semibold text-primary hover:underline"
                  >
                    +{overflow} more
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function WeekView({
  cursorDate,
  selectedDate,
  todayStr,
  byDate,
  onClickDay,
  onClickActivity,
  onToggleComplete,
}: {
  cursorDate: Date
  selectedDate: string
  todayStr: string
  byDate: Map<string, Activity[]>
  onClickDay: (dateStr: string) => void
  onClickActivity: (act: Activity, dateStr?: string) => void
  onToggleComplete: (act: Activity) => void
}) {
  const days = getWeekDays(cursorDate)
  return (
    <div className="grid flex-1 grid-cols-1 divide-y divide-border md:grid-cols-7 md:divide-x md:divide-y-0">
      {days.map((d) => {
        const dateStr = formatYmd(d)
        const isToday = dateStr === todayStr
        const isSelected = dateStr === selectedDate
        const items = byDate.get(dateStr) ?? []

        return (
          <div
            key={dateStr}
            className={cn(
              'flex min-h-[240px] flex-col p-2.5 md:min-h-[460px]',
              isSelected && 'bg-sky-50/40 dark:bg-sky-950/15',
            )}
          >
            <div className="mb-2.5 flex items-center justify-between border-b border-border pb-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-muted">
                  {WEEKDAY_SHORT[d.getDay()]}
                </span>
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full text-xs font-semibold',
                    isToday && 'bg-sky-500 text-white',
                  )}
                >
                  {d.getDate()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onClickDay(dateStr)}
                title={`Add activity on ${dateStr}`}
                className="rounded p-1 text-muted hover:bg-accent hover:text-foreground"
              >
                <Plus className="size-3.5" />
              </button>
            </div>

            <div
              onClick={() => onClickDay(dateStr)}
              className="flex-1 cursor-pointer space-y-2"
            >
              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/70 py-6 text-center text-[11px] text-muted">
                  Click to add
                </div>
              ) : (
                items.map((act) => {
                  const isRange = Boolean(act.end_date && act.end_date > act.activity_date)
                  return (
                    <div
                      key={`${dateStr}-${act.id}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        onClickActivity(act, dateStr)
                      }}
                      className={cn(
                        'rounded-lg border border-border bg-card p-2 shadow-2xs transition hover:border-primary/50',
                        COLOR_PALETTE[act.color].card,
                        act.is_completed && 'opacity-70',
                      )}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span
                          className={cn(
                            'text-xs font-semibold leading-snug',
                            act.is_completed && 'line-through',
                          )}
                        >
                          {act.title}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onToggleComplete(act)
                          }}
                          aria-label="Toggle completed"
                          className="shrink-0 text-muted hover:text-primary"
                        >
                          {act.is_completed ? (
                            <CheckCircle2 className="size-3.5 text-emerald-500" />
                          ) : (
                            <Circle className="size-3.5" />
                          )}
                        </button>
                      </div>
                      {(act.start_time || isRange) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-medium text-muted">
                          {act.start_time && <span>{act.start_time}</span>}
                          {isRange && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-muted-surface px-1 py-0.2 text-[9px]">
                              <CalendarRange className="size-2.5" />
                              {fmtShortDay(act.activity_date)}–{fmtShortDay(act.end_date)}
                            </span>
                          )}
                        </div>
                      )}
                      {act.description && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-muted">{act.description}</p>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function DayView({
  selectedDate,
  items,
  onAdd,
  onEdit,
  onToggleComplete,
  onDelete,
}: {
  selectedDate: string
  items: Activity[]
  onAdd: () => void
  onEdit: (act: Activity) => void
  onToggleComplete: (act: Activity) => void
  onDelete: (act: Activity) => void
}) {
  return (
    <div className="flex-1 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Activities on {selectedDate}</h2>
          <p className="text-xs text-muted">{items.length} scheduled item(s)</p>
        </div>
        <Button size="sm" onClick={onAdd}>
          <Plus className="size-4" /> Add on {selectedDate}
        </Button>
      </div>

      {items.length === 0 ? (
        <button
          type="button"
          onClick={onAdd}
          className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-border py-14 text-center transition hover:border-primary/50 hover:bg-accent/30"
        >
          <Plus className="mb-2 size-7 text-muted" />
          <div className="text-sm font-semibold">No activities planned for {selectedDate}</div>
          <div className="mt-1 text-xs text-muted">
            Click here to enter Title, Description, and save to database.
          </div>
        </button>
      ) : (
        <div className="space-y-3">
          {items.map((act) => (
            <div
              key={act.id}
              className={cn(
                'flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs transition hover:border-primary/40',
                COLOR_PALETTE[act.color].card,
                act.is_completed && 'opacity-75',
              )}
            >
              <button
                type="button"
                onClick={() => onToggleComplete(act)}
                aria-label="Toggle completed"
                className="mt-0.5 shrink-0 text-muted hover:text-primary"
              >
                {act.is_completed ? (
                  <CheckCircle2 className="size-5 text-emerald-500" />
                ) : (
                  <Circle className="size-5" />
                )}
              </button>

              <div className="min-w-0 flex-1 cursor-pointer" onClick={() => onEdit(act)}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn('text-sm font-semibold', act.is_completed && 'line-through')}>
                    {act.title}
                  </span>
                  <span className="rounded-full bg-muted-surface px-2 py-0.5 text-[11px] font-medium capitalize text-muted">
                    {act.category}
                  </span>
                  {act.end_date && act.end_date > act.activity_date && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
                      <CalendarRange className="size-3" />
                      {act.activity_date} → {act.end_date}
                    </span>
                  )}
                  {act.start_time && (
                    <span className="text-xs font-medium text-sky-600 dark:text-sky-400">
                      {act.start_time}
                    </span>
                  )}
                </div>
                {act.description && (
                  <p className="mt-1.5 whitespace-pre-wrap text-xs text-muted">
                    {act.description}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Button size="sm" variant="outline" onClick={() => onEdit(act)}>
                  Edit
                </Button>
                <button
                  type="button"
                  onClick={() => onDelete(act)}
                  aria-label="Delete"
                  className="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function YearView({
  year,
  selectedDate,
  todayStr,
  byDate,
  onOpenMonth,
  onClickDay,
}: {
  year: number
  selectedDate: string
  todayStr: string
  byDate: Map<string, Activity[]>
  onOpenMonth: (monthIdx: number) => void
  onClickDay: (dateStr: string) => void
}) {
  return (
    <div className="grid flex-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {MONTH_NAMES.map((monthName, monthIdx) => {
        const days = getMonthGridDays(year, monthIdx)
        const monthPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`
        let monthCount = 0
        for (const [k, list] of byDate.entries()) {
          if (k.startsWith(monthPrefix)) monthCount += list.length
        }

        return (
          <div key={monthName} className="rounded-xl border border-border bg-card p-3">
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onOpenMonth(monthIdx)}
                className="text-sm font-bold text-rose-500 hover:underline"
              >
                {monthName}
              </button>
              {monthCount > 0 && (
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
                  {monthCount}
                </span>
              )}
            </div>

            <div className="grid grid-cols-7 text-center text-[9px] font-semibold text-muted">
              {WEEKDAY_SHORT.map((w) => (
                <div key={w} className="pb-1">
                  {w[0]}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {days.map((d) => {
                const dateStr = formatYmd(d)
                const inMonth = d.getMonth() === monthIdx
                const isToday = dateStr === todayStr
                const isSelected = dateStr === selectedDate
                const items = byDate.get(dateStr) ?? []

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => onClickDay(dateStr)}
                    title={
                      items.length > 0
                        ? `${dateStr}: ${items.map((x) => x.title).join(', ')}`
                        : `Add activity on ${dateStr}`
                    }
                    className={cn(
                      'flex flex-col items-center justify-center rounded py-0.5 text-[11px] transition hover:bg-accent',
                      !inMonth && 'opacity-30',
                      isToday && 'bg-sky-500 font-bold text-white hover:bg-sky-600',
                      !isToday && isSelected && 'bg-rose-500 font-semibold text-white',
                    )}
                  >
                    <span>{d.getDate()}</span>
                    <span className="flex h-1 items-center gap-0.5">
                      {items.slice(0, 2).map((act) => (
                        <span
                          key={act.id}
                          className={cn(
                            'size-1 rounded-full',
                            isToday ? 'bg-white' : COLOR_PALETTE[act.color].dot,
                          )}
                        />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
