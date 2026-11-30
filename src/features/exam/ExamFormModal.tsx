'use client'

import { useEffect, useState } from 'react'
import { ListPlus, Plus, Trash2 } from 'lucide-react'
import { Button, Field, Input, Modal, Textarea } from '@/components/ui'
import type { Exam } from './types'

export type TopicDraft = { title: string; drive_link: string }

export type ExamFormPayload = {
  title: string
  description: string
  drive_link: string
  topics?: TopicDraft[]
}

export default function ExamFormModal({
  open,
  item,
  onClose,
  onSubmit,
  serverErrors,
  busy,
}: {
  open: boolean
  item: Exam | null
  onClose: () => void
  onSubmit: (v: ExamFormPayload) => void
  serverErrors: Record<string, string>
  busy: boolean
}) {
  const [title, setTitle] = useState('')
  const [driveLink, setDriveLink] = useState('')
  const [description, setDescription] = useState('')
  const [topics, setTopics] = useState<TopicDraft[]>([{ title: '', drive_link: '' }])
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [errs, setErrs] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    setTitle(item?.title ?? '')
    setDriveLink(item?.drive_link ?? '')
    setDescription(item?.description ?? '')
    setTopics([{ title: '', drive_link: '' }])
    setBulkOpen(false)
    setBulkText('')
    setErrs({})
  }, [open, item])

  useEffect(() => setErrs(serverErrors), [serverErrors])

  const addBulkTopics = () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    if (!lines.length) return
    setTopics((prev) => {
      const nonEmpty = prev.filter((t) => t.title.trim() || t.drive_link.trim())
      return [...nonEmpty, ...lines.map((l) => ({ title: l.slice(0, 200), drive_link: '' }))]
    })
    setBulkText('')
    setBulkOpen(false)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (!title.trim()) er.title = 'Exam title is required'
    if (driveLink.trim()) {
      try {
        const u = new URL(driveLink.trim())
        if (!['http:', 'https:'].includes(u.protocol)) {
          er.drive_link = 'Must start with http:// or https://'
        }
      } catch {
        er.drive_link = 'Enter a valid Drive URL (https://...)'
      }
    }
    if (!item) {
      topics.forEach((t, idx) => {
        if (t.title.trim() && t.drive_link.trim()) {
          try {
            const u = new URL(t.drive_link.trim())
            if (!['http:', 'https:'].includes(u.protocol)) {
              er[`topics.${idx}.drive_link`] = 'Must start with http:// or https://'
            }
          } catch {
            er[`topics.${idx}.drive_link`] = 'Enter a valid Drive URL (https://...)'
          }
        }
      })
    }
    if (Object.keys(er).length) return setErrs(er)

    onSubmit({
      title: title.trim(),
      description: description.trim(),
      drive_link: driveLink.trim(),
      ...(item
        ? {}
        : {
            topics: topics
              .filter((t) => t.title.trim() !== '')
              .map((t) => ({ title: t.title.trim(), drive_link: t.drive_link.trim() })),
          }),
    })
  }

  return (
    <Modal open={open} onClose={onClose} title={item ? 'Edit Exam' : 'Create Exam Package'} wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Exam / Course Title" required error={errs.title} hint={`${title.length}/150`}>
          <Input
            maxLength={150}
            placeholder="e.g. TNPSC Group 4, SSC CGL"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
        </Field>

        <Field
          label="Common Course Drive Link"
          error={errs.drive_link}
          hint={`${driveLink.length}/500`}
        >
          <Input
            type="url"
            maxLength={500}
            placeholder="https://drive.google.com/... (common study material link)"
            value={driveLink}
            onChange={(e) => setDriveLink(e.target.value)}
          />
        </Field>

        <Field
          label="Notes / Description"
          error={errs.description}
          hint={`${description.length}/500`}
        >
          <Textarea
            maxLength={500}
            rows={2}
            placeholder="Syllabus notes or instructions (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>

        {!item && (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                Topics ({topics.filter((t) => t.title.trim()).length})
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setBulkOpen((v) => !v)}
                >
                  <ListPlus className="size-4" /> Bulk Add
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setTopics((p) => [...p, { title: '', drive_link: '' }])}
                >
                  <Plus className="size-4" /> Add Topic
                </Button>
              </div>
            </div>

            {bulkOpen && (
              <div className="space-y-2 rounded-lg bg-accent/50 p-3">
                <Textarea
                  rows={4}
                  placeholder={'Paste topics (one per line), e.g.\nTopic 1: History\nTopic 2: Geography'}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setBulkOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="button" size="sm" onClick={addBulkTopics}>
                    Insert Lines
                  </Button>
                </div>
              </div>
            )}

            <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
              {topics.map((t, idx) => (
                <div key={idx} className="space-y-2 rounded-lg border border-border bg-accent/20 p-3">
                  <div className="flex items-center gap-2">
                    <span className="w-14 shrink-0 text-xs font-medium text-muted">
                      Topic {idx + 1}
                    </span>
                    <Input
                      maxLength={200}
                      placeholder="Topic name"
                      value={t.title}
                      onChange={(e) => {
                        const val = e.target.value
                        setTopics((p) => p.map((x, i) => (i === idx ? { ...x, title: val } : x)))
                      }}
                    />
                    {topics.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-danger"
                        aria-label="Remove topic"
                        onClick={() => setTopics((p) => p.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                  <div className="pl-16">
                    <Input
                      type="url"
                      maxLength={500}
                      placeholder="Topic Drive link (optional): https://drive.google.com/..."
                      value={t.drive_link}
                      onChange={(e) => {
                        const val = e.target.value
                        setTopics((p) =>
                          p.map((x, i) => (i === idx ? { ...x, drive_link: val } : x)),
                        )
                      }}
                    />
                    {errs[`topics.${idx}.drive_link`] && (
                      <p className="mt-1 text-xs text-danger">{errs[`topics.${idx}.drive_link`]}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {item ? 'Update' : 'Save Exam'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
