'use client'

import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button, Field, Input, Modal, Textarea } from '@/components/ui'
import { ymd } from '@/lib/utils'
import type { Ticket } from './types'

const MAX = 100000
const money = (label: string, min: number) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), 'Enter a valid amount')
    .refine((v) => Number(v) >= min, min ? 'Must be greater than 0' : 'Invalid')
    .refine((v) => Number(v) <= MAX, `${label} max is 1,00,000`)

const schema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(25, 'Max 25 characters'),
    mobile_no: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10 digit mobile number'),
    application_no: z
      .string()
      .regex(/^[A-Za-z0-9\-/\\_.]{1,52}$/, 'Letters, numbers and - / \\ _ . only (max 52)'),
    total_amount: money('Total', 1),
    advance_amount: money('Advance', 0).or(z.literal('')),
    address: z.string().max(250, 'Max 250 characters'),
    ticket_date: z.string().min(1, 'Date is required'),
    paid_full: z.boolean(),
  })
  .refine((d) => Number(d.advance_amount || 0) <= Number(d.total_amount || 0), {
    path: ['advance_amount'],
    message: 'Advance cannot exceed total',
  })

export type TicketValues = z.infer<typeof schema>

const empty = (): TicketValues => ({
  name: '',
  mobile_no: '',
  application_no: '',
  total_amount: '',
  advance_amount: '',
  address: '',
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

  useEffect(() => {
    if (!open) return
    reset(
      ticket
        ? {
            name: ticket.name,
            mobile_no: ticket.mobile_no,
            application_no: ticket.application_no,
            total_amount: String(Number(ticket.total_amount)),
            advance_amount: String(Number(ticket.advance_amount)),
            address: ticket.address ?? '',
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
        <Field label="Application No" required error={errors.application_no?.message}>
          <Input maxLength={52} {...register('application_no')} />
        </Field>
        <Field label="Date" required error={errors.ticket_date?.message}>
          <Input type="date" {...register('ticket_date')} />
        </Field>
        <Field label="Total amount" required error={errors.total_amount?.message}>
          <Rs>
            <Input inputMode="decimal" className="pl-11" {...amount('total_amount')} />
          </Rs>
        </Field>
        <Field
          label={ticket ? 'Paid so far' : 'Advance amount'}
          error={errors.advance_amount?.message}
          hint={ticket ? 'use History to add payments' : undefined}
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
              <Input inputMode="decimal" className="pl-11" {...amount('advance_amount')} />
            )}
          </Rs>
        </Field>
        {!ticket && (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              {...register('paid_full')}
            />
            Customer paid the full amount now (ticket is marked <b>Paid</b> and locked)
          </label>
        )}
        <Field label="Balance amount" hint="auto">
          <Rs>
            <Input readOnly className="pl-11" value={balance.toFixed(2)} tabIndex={-1} />
          </Rs>
        </Field>
        <div className="sm:col-span-2">
          <Field
            label="Address"
            error={errors.address?.message}
            hint={`${watch('address')?.length ?? 0}/250`}
          >
            <Textarea maxLength={250} rows={3} {...register('address')} />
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
