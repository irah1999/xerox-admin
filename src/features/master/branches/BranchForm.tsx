'use client'

import { useEffect, useState } from 'react'
import { Button, Field, Input, Modal } from '@/components/ui'
import type { Branch } from './types'

export type BranchValues = {
  name: string
  is_published: boolean
}

export default function BranchForm({
  open,
  item,
  onClose,
  onSubmit,
  serverErrors,
  busy,
}: {
  open: boolean
  item: Branch | null
  onClose: () => void
  onSubmit: (v: BranchValues) => void
  serverErrors: Record<string, string>
  busy: boolean
}) {
  const [name, setName] = useState('')
  const [published, setPublished] = useState(true)
  const [errs, setErrs] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    setName(item?.name ?? '')
    setPublished(item?.is_published ?? true)
    setErrs({})
  }, [open, item])

  useEffect(() => setErrs(serverErrors), [serverErrors])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = name.trim()
    if (!clean) return setErrs({ name: 'Branch name is required' })
    if (clean.length > 100) return setErrs({ name: 'Max 100 characters' })
    onSubmit({ name: clean, is_published: published })
  }

  return (
    <Modal open={open} onClose={onClose} title={item ? 'Edit Branch' : 'Add Branch'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Branch Name" required error={errs.name} hint={`${name.length}/100`}>
          <Input
            maxLength={100}
            placeholder="e.g. Main Shop, Anna Nagar"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Active / Published (show in Tickets branch dropdown)
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {item ? 'Update' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
