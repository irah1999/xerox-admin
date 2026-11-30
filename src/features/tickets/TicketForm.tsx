'use client'

import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button, Field, Input, Modal, Select, Textarea } from '@/components/ui'
import type { BranchOption } from '@/features/master/branches/types'
import { apiFetch } from '@/lib/api-client'
import { ymd } from '@/lib/utils'
import type { Ticket } from './types'

const MAX = 100000
const optionalMoney = (label: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d+(\.\d{1,2})?$/.test(v), 'Enter a valid amount')
    .refine((v) => v === '' || Number(v) >= 0, 'Invalid')
    .refine((v) => v === '' || Number(v) <= MAX, `${label} max is 1,00,000`)

const schema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(25, 'Max 25 characters'),
    mobile_no: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10 digit mobile number'),
    application_no: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || /^[A-Za-z0-9\-/\\_.]{1,52}$/.test(v),
        'Letters, numbers and - / \\ _ . only (max 52)',
      ),
    branch_id: z.string(),
    drive_link: z
      .string()
      .trim()
      .max(500, 'Max 500 characters')
      .refine((v) => {
        if (!v) return true
        try {
          const u = new URL(v)
          return u.protocol === 'http:' || u.protocol === 'https:'
        } catch {
          return false
        }
      }, 'Enter a valid URL starting with http:// or https://'),
    total_amount: optionalMoney('Total'),
    advance_amount: optionalMoney('Advance'),
    address: z.string().max(250, 'Max 250 characters'),
    enquiry: z.string().max(500, 'Max 500 characters'),
    ticket_date: z.string().min(1, 'Date is required'),
    paid_full: z.boolean(),
  })
  .refine((d) => Number(d.advance_amount || 0) <= Number(d.total_amount || 0), {
    path: ['advance_amount'],
    message: 'Advance cannot exceed total',
  })
  .refine((d) => !d.paid_full || Number(d.total_amount || 0) > 0, {
    path: ['total_amount'],
    message: 'Enter total amount > 0 to mark as paid',
  })

export type TicketValues = z.infer<typeof schema>

const empty = (): TicketValues => ({
  name: '',
  mobile_no: '',
  application_no: '',
  branch_id: '',
  drive_link: '',
  total_amount: '',
  advance_amount: '',
  address: '',
  enquiry: '',
  ticket_date: ymd(),
  paid_full: false,
})

function Rs({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">
        Rs.
      </span>
      {children}
    </div>
  )
}

export default function TicketForm({
  open,
  ticket,
  onClose,
  onSubmit,
  serverErrors,
}: {
  open: boolean
  ticket: Ticket | null
  onClose: () => void
  serverErrors: Record<string, string>
  onSubmit: (v: TicketValues) => Promise<void>
}) {
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TicketValues>({ resolver: zodResolver(schema), defaultValues: empty() })

  const { data: branchesRes } = useQuery({
    queryKey: ['branch-options'],
    enabled: open,
    queryFn: () => apiFetch<BranchOption[]>('/branches?all=1&published=1'),
  })
  const branches = branchesRes?.data ?? []

  useEffect(() => {
    if (!open) return
    reset(
      ticket
        ? {
            name: ticket.name,
            mobile_no: ticket.mobile_no,
            application_no: ticket.application_no ?? '',
            branch_id: ticket.branch_id ? String(ticket.branch_id) : '',
            drive_link: ticket.drive_link ?? '',
            total_amount: Number(ticket.total_amount) > 0 ? String(Number(ticket.total_amount)) : '',
            advance_amount:
              Number(ticket.advance_amount) > 0 ? String(Number(ticket.advance_amount)) : '',
            address: ticket.address ?? '',
            enquiry: ticket.enquiry ?? '',
            ticket_date: ticket.ticket_date,
            paid_full: false,
          }
        : empty(),
    )
  }, [open, ticket, reset])

  useEffect(() => {
    Object.entries(serverErrors).forEach(([k, m]) =>
      setError(k as keyof TicketValues, { message: m }),
    )
  }, [serverErrors, setError])

  const total = Number(watch('total_amount') || 0)
  const paidFull = watch('paid_full')
  const adv = paidFull ? total : Number(watch('advance_amount') || 0)
  const balance = Math.max(0, total - adv)

  useEffect(() => {
    if (total <= 0 && paidFull) {
      setValue('paid_full', false)
    }
  }, [total, paidFull, setValue])

  const digits = (f: 'mobile_no', max: number) => ({
    ...register(f),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setValue(f, e.target.value.replace(/\D/g, '').slice(0, max), { shouldValidate: true }),
  })
  const amount = (f: 'total_amount' | 'advance_amount') => ({
    ...register(f),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      let v = e.target.value.replace(/[^\d.]/g, '')
      const [i, ...d] = v.split('.')
      v = d.length ? `${i}.${d.join('').slice(0, 2)}` : i
      if (Number(v) > MAX) v = String(MAX)
      setValue(f, v, { shouldValidate: true })
    },
  })

  const missingEditingBranch =
    ticket?.branch_id && !branches.some((b) => b.id === ticket.branch_id)

  return (
    <Modal open={open} onClose={onClose} title={ticket ? 'Edit Ticket' : 'Add Ticket'} wide>
      <form
        onSubmit={handleSubmit((v) =>
          onSubmit(v.paid_full ? { ...v, advance_amount: v.total_amount } : v),
        )}
        className="grid gap-4 sm:grid-cols-2"
        noValidate
      >
        <Field label="Name" required error={errors.name?.message}>
          <Input maxLength={25} {...register('name')} />
        </Field>
        <Field label="Mobile No" required error={errors.mobile_no?.message}>
          <Input
            inputMode="numeric"
            maxLength={10}
            placeholder="10 digit number"
            {...digits('mobile_no', 10)}
          />
        </Field>
        <Field label="Application No" error={errors.application_no?.message} hint="optional">
          <Input maxLength={52} {...register('application_no')} />
        </Field>
        <Field label="Branch" error={errors.branch_id?.message}>
          <Select {...register('branch_id')}>
            <option value="">-- Select Branch --</option>
            {missingEditingBranch && (
              <option value={String(ticket.branch_id)}>
                {ticket.branch_name || `Branch #${ticket.branch_id}`}
              </option>
            )}
            {branches.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date" required error={errors.ticket_date?.message}>
          <Input type="date" {...register('ticket_date')} />
        </Field>
        <Field label="Total amount" error={errors.total_amount?.message} hint="optional">
          <Rs>
            <Input
              inputMode="decimal"
              placeholder="0.00"
              className="pl-11"
              {...amount('total_amount')}
            />
          </Rs>
        </Field>
        <Field
          label={ticket ? 'Paid so far' : 'Advance amount'}
          error={errors.advance_amount?.message}
          hint={ticket ? 'use History to add/remove payments' : undefined}
        >
          <Rs>
            {ticket || paidFull ? (
              <Input
                readOnly
                tabIndex={-1}
                className="pl-11"
                value={paidFull ? String(total || '') : watch('advance_amount')}
              />
            ) : (
              <Input
                inputMode="decimal"
                placeholder="0.00"
                className="pl-11"
                {...amount('advance_amount')}
              />
            )}
          </Rs>
        </Field>
        <Field label="Balance amount" hint="auto">
          <Rs>
            <Input readOnly className="pl-11" value={balance.toFixed(2)} tabIndex={-1} />
          </Rs>
        </Field>
        {!ticket && (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              disabled={total <= 0}
              className="size-4 accent-[var(--primary)] disabled:opacity-50"
              {...register('paid_full')}
            />
            Customer paid the full amount now (ticket is marked <b>Paid</b>)
          </label>
        )}
        <div className="sm:col-span-2">
          <Field
            label="Drive Link"
            error={errors.drive_link?.message}
            hint={`${watch('drive_link')?.length ?? 0}/500`}
          >
            <Input
              type="url"
              maxLength={500}
              placeholder="https://drive.google.com/..."
              {...register('drive_link')}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field
            label="Address"
            error={errors.address?.message}
            hint={`${watch('address')?.length ?? 0}/250`}
          >
            <Textarea maxLength={250} rows={2} {...register('address')} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field
            label="Enquiry"
            error={errors.enquiry?.message}
            hint={`${watch('enquiry')?.length ?? 0}/500`}
          >
            <Textarea
              maxLength={500}
              rows={3}
              placeholder="Customer enquiry / notes (optional)"
              {...register('enquiry')}
            />
          </Field>
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {ticket ? 'Update' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
