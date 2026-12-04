'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, Field, Input } from '@/components/ui'
import { apiErrors, apiFetch } from '@/lib/api-client'
import { cn } from '@/lib/utils'

type S = { username: string; is_hidden_user?: boolean; whatsapp_number: string }

function strength(p: string) {
  let s = 0
  if (p.length >= 8) s++
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++
  if (/\d/.test(p)) s++
  if (/[^A-Za-z0-9]/.test(p)) s++
  return s
}

function PasswordInput({
  value,
  onChange,
  auto,
}: {
  value: string
  onChange: (v: string) => void
  auto: string
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        type={show ? 'text' : 'password'}
        value={value}
        maxLength={72}
        autoComplete={auto}
        onChange={(e) => onChange(e.target.value)}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted"
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

function LoginDetails({ username }: { username: string }) {
  const router = useRouter()
  const [u, setU] = useState(username)
  const [cur, setCur] = useState('')
  const [pw, setPw] = useState('')
  const [cf, setCf] = useState('')
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => setU(username), [username])
  const sc = strength(pw)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (!u.trim()) er.username = 'Username is required'
    if (!cur) er.current_password = 'Current password is required'
    if (pw && pw.length < 8) er.new_password = 'Minimum 8 characters'
    if (pw && pw !== cf) er.confirm_password = 'Passwords do not match'
    setErrs(er)
    if (Object.keys(er).length) return
    setBusy(true)
    try {
      await apiFetch('/settings/credentials', {
        method: 'PUT',
        body: JSON.stringify({
          username: u.trim(),
          current_password: cur,
          new_password: pw,
          confirm_password: cf,
        }),
      })
      toast.success('Login details updated. Please login again.')
      router.replace('/admin/login')
      router.refresh()
    } catch (x) {
      const { message, fields } = apiErrors(x)
      if (Object.keys(fields).length) setErrs(fields)
      else toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-base font-semibold">Login Details</h2>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Username" required error={errs.username} hint={`${u.length}/100`}>
          <Input
            type="email"
            maxLength={100}
            value={u}
            onChange={(e) => setU(e.target.value)}
            autoComplete="username"
          />
        </Field>
        <Field label="Current password" required error={errs.current_password}>
          <PasswordInput value={cur} onChange={setCur} auto="current-password" />
        </Field>
        <Field label="New password" error={errs.new_password} hint="leave blank to keep current">
          <div className="space-y-2">
            <PasswordInput value={pw} onChange={setPw} auto="new-password" />
            {pw && (
              <div className="flex gap-1" aria-hidden>
                {[1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={cn(
                      'h-1.5 flex-1 rounded-full bg-border',
                      sc >= i &&
                        (sc <= 1 ? '!bg-danger' : sc === 2 ? '!bg-amber-500' : '!bg-success'),
                    )}
                  />
                ))}
              </div>
            )}
          </div>
        </Field>
        <Field label="Confirm new password" error={errs.confirm_password}>
          <PasswordInput value={cf} onChange={setCf} auto="new-password" />
        </Field>
        <Button type="submit" loading={busy}>
          Update
        </Button>
      </form>
    </Card>
  )
}

function WhatsApp({ number }: { number: string }) {
  const qc = useQueryClient()
  const [edit, setEdit] = useState(false)
  const [v, setV] = useState(number)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => setV(number), [number])

  const save = async () => {
    if (!/^[6-9]\d{9}$/.test(v)) return setErr('Enter a valid 10 digit mobile number')
    setBusy(true)
    setErr('')
    try {
      await apiFetch('/settings/whatsapp', {
        method: 'PUT',
        body: JSON.stringify({ whatsapp_number: v }),
      })
      toast.success('WhatsApp number updated')
      setEdit(false)
      qc.invalidateQueries({ queryKey: ['settings'] })
      qc.invalidateQueries({ queryKey: ['pub-config'] })
    } catch (x) {
      const { message, fields } = apiErrors(x)
      setErr(fields.whatsapp_number || message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-base font-semibold">WhatsApp Number</h2>
      <Field
        label="WhatsApp Number"
        required
        error={err}
        hint="Used on the public site's Contact Us button"
      >
        <div className="flex gap-2">
          <span className="grid h-10 place-items-center rounded-lg border border-border bg-accent px-3 text-sm">
            +91
          </span>
          <Input
            inputMode="numeric"
            maxLength={10}
            value={v}
            readOnly={!edit}
            onChange={(e) => setV(e.target.value.replace(/\D/g, ''))}
          />
        </div>
      </Field>
      <div className="mt-4 flex gap-2">
        {edit ? (
          <>
            <Button onClick={save} loading={busy}>
              Save
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setEdit(false)
                setV(number)
                setErr('')
              }}
            >
              Cancel
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => setEdit(true)}>
            <Pencil className="size-4" /> Edit
          </Button>
        )}
      </div>
    </Card>
  )
}

export default function SettingsClient() {
  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await apiFetch<S>('/settings')).data,
  })
  if (isLoading || !data) return <div className="skeleton h-64 max-w-2xl" />
  return (
    <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
      {!data.is_hidden_user && <LoginDetails username={data.username} />}
      <WhatsApp number={data.whatsapp_number} />
    </div>
  )
}
