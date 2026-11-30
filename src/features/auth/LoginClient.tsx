'use client'

import { useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, Field, Input } from '@/components/ui'
import { createClient } from '@/lib/supabase/client'

export default function LoginClient() {
  const router = useRouter()
  const sp = useSearchParams()
  const nextPath = sp.get('next') || '/admin/tickets'

  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({
        email: u.trim(),
        password: p,
      })
      if (error) {
        setErr('Invalid credentials.')
        return
      }
      // Verify active admin row & record login metadata
      const { error: rpcErr } = await supabase.rpc('record_admin_login', { p_ip: null })
      if (rpcErr) {
        await supabase.auth.signOut()
        setErr('Access denied for this account.')
        return
      }
      toast.success('Welcome back')
      router.replace(nextPath.startsWith('/admin') ? nextPath : '/admin/tickets')
      router.refresh()
    } catch {
      setErr('Cannot reach server.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <Card className="w-full max-w-sm p-6">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-primary text-primary-fg">
            <Lock className="size-5" />
          </div>
          <h1 className="text-xl font-semibold">Admin Login</h1>
          <p className="text-sm text-muted">Sign in to manage tickets and announcements</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Username" required>
            <Input
              type="email"
              value={u}
              onChange={(e) => setU(e.target.value)}
              maxLength={100}
              autoComplete="username"
              autoFocus
              required
            />
          </Field>
          <Field label="Password" required>
            <div className="relative">
              <Input
                type={show ? 'text' : 'password'}
                value={p}
                onChange={(e) => setP(e.target.value)}
                maxLength={72}
                autoComplete="current-password"
                required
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
          </Field>
          {err && (
            <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
              {err}
            </p>
          )}
          <Button type="submit" loading={busy} className="w-full">
            Login
          </Button>
        </form>
      </Card>
    </div>
  )
}
