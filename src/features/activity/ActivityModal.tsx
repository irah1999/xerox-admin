'use client'

import { useEffect, useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { Button, ConfirmDialog, Field, Input, Modal, Select, Textarea } from '@/components/ui'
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
      setActivityDate(activity.activity_date)
      setStartTime(activity.start_time ?? '')
      setTitle(activity.title)
      setDescription(activity.description ?? '')
      setCategory(activity.category)
      setColor(activity.color)
      setIsCompleted(activity.is_completed)
    } else {
      setActivityDate(initialDate)
      setStartTime('')
      setTitle('')
      setDescription('')
      setCategory('activity')
      setColor('blue')
      setIsCompleted(false)
    }
  }, [open, activity, initialDate])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const nextErr: Record<string, string> = {}
    if (!title.trim()) nextErr.title = 'Title is required.'
    if (!activityDate) nextErr.activity_date = 'Date is required.'
    if (Object.keys(nextErr).length > 0) {
      setErrors(nextErr)
      return
    }

    setSaving(true)
    setErrors({})
    try {
      const payload = {
        activity_date: activityDate,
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
        toast.success('Activity saved.')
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
            <Field label="Date" required error={errors.activity_date}>
              <Input
                type="date"
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                required
              />
            </Field>
            <Field label="Time (Optional)" error={errors.start_time}>
              <Input
                placeholder="e.g. 10:00 AM - 11:00 AM"
                maxLength={20}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Title" required error={errors.title}>
            <Input
              placeholder="Meeting or activity title..."
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              required
            />
          </Field>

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
        message={`Delete "${activity?.title ?? ''}" from ${activity?.activity_date ?? ''}?`}
        confirmText="Delete"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  )
}
