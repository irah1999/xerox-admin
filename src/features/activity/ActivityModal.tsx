'use client'

import { useEffect, useState } from 'react'
import { CalendarRange, Check, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { Button, ConfirmDialog, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import { daySpanCount } from './calendar-helpers'
import {
  CATEGORY_OPTIONS,
  COLOR_PALETTE,
  type Activity,
  type ActivityCategory,
  type ActivityColor,
} from './types'

interface Props {
  open: boolean
  initialDate: string
  activity: Activity | null
  onClose: () => void
  onSaved: () => void
}

const COLOR_KEYS = Object.keys(COLOR_PALETTE) as ActivityColor[]

export default function ActivityModal({
  open,
  initialDate,
  activity,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(activity)
  const [activityDate, setActivityDate] = useState(initialDate)
  const [endDate, setEndDate] = useState(initialDate)
  const [endTouched, setEndTouched] = useState(false)
  const [startTime, setStartTime] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<ActivityCategory>('activity')
  const [color, setColor] = useState<ActivityColor>('blue')
  const [isCompleted, setIsCompleted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    setErrors({})
    setConfirmDelete(false)
    if (activity) {
      const end = activity.end_date || activity.activity_date
      setActivityDate(activity.activity_date)
      setEndDate(end)
      setEndTouched(end > activity.activity_date)
      setStartTime(activity.start_time ?? '')
      setTitle(activity.title)
      setDescription(activity.description ?? '')
      setCategory(activity.category)
      setColor(activity.color)
      setIsCompleted(activity.is_completed)
    } else {
      setActivityDate(initialDate)
      setEndDate(initialDate)
      setEndTouched(false)
      setStartTime('')
      setTitle('')
      setDescription('')
      setCategory('activity')
      setColor('blue')
      setIsCompleted(false)
    }
  }, [open, activity, initialDate])

  function handleStartDateChange(val: string) {
    setActivityDate(val)
    if (!endTouched || !endDate || val > endDate) {
      setEndDate(val)
    }
  }

  function handleEndDateChange(val: string) {
    setEndDate(val)
    setEndTouched(Boolean(val && val !== activityDate))
  }

  const isMultiDay = Boolean(activityDate && endDate && endDate > activityDate)
  const spanDays = daySpanCount(activityDate, endDate)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const nextErr: Record<string, string> = {}
    if (!title.trim()) nextErr.title = 'Title is required.'
    if (!activityDate) nextErr.activity_date = 'Start date is required.'
    const effectiveEnd = endDate || activityDate
    if (activityDate && effectiveEnd < activityDate) {
      nextErr.end_date = 'End date cannot be earlier than start date.'
    }
    if (Object.keys(nextErr).length > 0) {
      setErrors(nextErr)
      return
    }

    setSaving(true)
    setErrors({})
    try {
      const payload = {
        activity_date: activityDate,
        end_date: effectiveEnd,
        start_time: startTime.trim() || null,
        title: title.trim(),
        description: description.trim() || null,
        category,
        color,
        is_completed: isCompleted,
      }
      if (activity) {
        await apiFetch(`/activities/${activity.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
        toast.success('Activity updated.')
      } else {
        await apiFetch('/activities', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        toast.success(isMultiDay ? `Common task saved across ${spanDays} days.` : 'Activity saved.')
      }
      onSaved()
      onClose()
    } catch (err) {
      const parsed = apiErrors(err)
      setErrors(parsed.fields)
      toast.error(parsed.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!activity) return
    setDeleting(true)
    try {
      await apiFetch(`/activities/${activity.id}`, { method: 'DELETE' })
      toast.success('Activity deleted.')
      setConfirmDelete(false)
      onSaved()
      onClose()
    } catch (err) {
      toast.error(apiErrors(err).message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={isEdit ? 'Edit Activity / Meeting' : 'Add Activity / Meeting'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From Date" required error={errors.activity_date}>
              <Input
                type="date"
                value={activityDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                required
              />
            </Field>
            <Field label="To Date (Optional Range)" error={errors.end_date}>
              <Input
                type="date"
                min={activityDate}
                value={endDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
              />
            </Field>
          </div>

          {isMultiDay && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
              <span className="flex items-center gap-1.5 font-medium">
                <CalendarRange className="size-3.5 shrink-0" />
                Common task across {spanDays} days ({activityDate} → {endDate})
              </span>
              <button
                type="button"
                onClick={() => {
                  setEndDate(activityDate)
                  setEndTouched(false)
                }}
                className="font-semibold underline hover:opacity-80"
              >
                Single day
              </button>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field label="Title" required error={errors.title}>
                <Input
                  placeholder="Meeting or common task title..."
                  maxLength={150}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  autoFocus
                  required
                />
              </Field>
            </div>
            <Field label="Time (Optional)" error={errors.start_time}>
              <Input
                placeholder="10:00 AM"
                maxLength={20}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Description"
            error={errors.description}
            hint={`${description.length}/1000`}
          >
            <Textarea
              rows={4}
              maxLength={1000}
              placeholder="Notes, agenda, participants, or follow-up details..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type" error={errors.category}>
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value as ActivityCategory)}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Tag Color" error={errors.color}>
              <div className="flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3">
                {COLOR_KEYS.map((key) => {
                  const active = color === key
                  return (
                    <button
                      key={key}
                      type="button"
                      title={COLOR_PALETTE[key].label}
                      onClick={() => setColor(key)}
                      className={cn(
                        'flex size-6 items-center justify-center rounded-full transition-transform',
                        COLOR_PALETTE[key].dot,
                        active ? 'scale-110 ring-2 ring-offset-2 ring-offset-card ring-primary' : 'opacity-70 hover:opacity-100',
                      )}
                    >
                      {active && <Check className="size-3.5 text-white" />}
                    </button>
                  )
                })}
              </div>
            </Field>
          </div>

          {isEdit && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted-surface/40 px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={isCompleted}
                onChange={(e) => setIsCompleted(e.target.checked)}
                className="size-4 accent-primary"
              />
              <span>Mark as completed</span>
            </label>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            <div>
              {isEdit && (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="size-4" /> Delete
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {isEdit ? 'Update Activity' : 'Save Activity'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Activity"
        message={`Delete "${activity?.title ?? ''}" (${activity?.activity_date ?? ''}${activity && activity.end_date > activity.activity_date ? ` → ${activity.end_date}` : ''})?`}
        confirmText="Delete"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  )
}
