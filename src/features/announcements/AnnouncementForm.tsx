'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { Button, Field, Input, Modal, Textarea } from '@/components/ui'
import { DESC_MAX, type Announcement } from './types'

const OK = ['image/jpeg', 'image/png', 'image/gif']

export default function AnnouncementForm({
  open,
  item,
  onClose,
  onSubmit,
  serverErrors,
  busy,
}: {
  open: boolean
  item: Announcement | null
  onClose: () => void
  busy: boolean
  serverErrors: Record<string, string>
  onSubmit: (fd: FormData) => void
}) {
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [published, setPublished] = useState(true)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setTitle(item?.title ?? '')
    setDesc(item?.description ?? '')
    setPublished(item?.is_published ?? true)
    setFile(null)
    setPreview(item?.thumb ?? null)
    setErrs({})
  }, [open, item])

  useEffect(() => setErrs(serverErrors), [serverErrors])

  useEffect(
    () => () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  const pick = (f?: File) => {
    if (!f) return
    if (!OK.includes(f.type)) return setErrs({ image: 'Only JPEG, JPG, PNG or GIF allowed' })
    if (f.size > 2 * 1024 * 1024) return setErrs({ image: 'Image must be 2 MB or smaller' })
    setErrs({})
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (!title.trim()) er.title = 'Title is required'
    if (!item && !file) er.image = 'Image is required'
    if (Object.keys(er).length) return setErrs(er)
    const fd = new FormData()
    fd.append('title', title.trim())
    fd.append('description', desc.trim())
    fd.append('is_published', published ? '1' : '0')
    if (file) fd.append('image', file)
    onSubmit(fd)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={item ? 'Edit Announcement' : 'Add Announcement'}
      wide
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Image" required error={errs.image} hint="JPEG / PNG / GIF, max 2 MB">
          <div>
            <input
              ref={input}
              type="file"
              accept=".jpg,.jpeg,.png,.gif,image/jpeg,image/png,image/gif"
              hidden
              onChange={(e) => pick(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="grid w-full place-items-center overflow-hidden rounded-xl border-2 border-dashed border-border bg-accent/40 hover:border-primary"
            >
              {preview ? (
                <img src={preview} alt="Preview" className="max-h-60 w-full object-contain" />
              ) : (
                <span className="flex flex-col items-center gap-2 py-10 text-sm text-muted">
                  <ImagePlus className="size-8" /> Click to choose an image
                </span>
              )}
            </button>
          </div>
        </Field>
        <Field label="Title" required error={errs.title} hint={`${title.length}/25`}>
          <Input maxLength={25} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Description" error={errs.description} hint={`${desc.length}/${DESC_MAX}`}>
          <Textarea
            maxLength={DESC_MAX}
            rows={5}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />{' '}
          Published (visible on public site)
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {item ? 'Update' : 'Publish'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
