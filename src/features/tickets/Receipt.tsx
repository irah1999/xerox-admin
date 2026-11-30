import { fmtDate, fmtDateTime, inr } from '@/lib/utils'
import type { TicketDetail } from './types'

/** Paper-style bill / payment receipt. Always light colours (screen + print). */
export default function Receipt({
  t,
  printedAt,
}: {
  t: TicketDetail
  printedAt?: string
}) {
  const paid = t.status === 'paid'
  return (
    <div className="mx-auto w-full max-w-[640px] bg-white p-6 text-[13px] leading-relaxed text-black">
      <div className="border-b-2 border-black pb-3 text-center">
        <h2 className="text-xl font-bold">{t.shop_name || 'Xerox & Online Service'}</h2>
        <p className="text-xs tracking-widest text-gray-600">PAYMENT RECEIPT</p>
      </div>

      <div className="mt-4 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs text-gray-500">Ticket ID</p>
          <p className="text-lg font-bold">{t.ticket_code}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">Date</p>
          <p className="font-semibold">{fmtDate(t.ticket_date)}</p>
        </div>
      </div>

      <table className="mt-4 w-full border border-gray-300">
        <tbody>
          {[
            ['Customer', t.name],
            ['Mobile', t.mobile_no],
            ['Application No', t.application_no || '-'],
            ...(t.branch_name ? [['Branch', t.branch_name]] : []),
            ['Address', t.address || '-'],
          ].map(([k, v]) => (
            <tr key={k} className="border-b border-gray-200 last:border-0">
              <th className="w-36 bg-gray-50 px-3 py-1.5 text-left font-medium text-gray-600">
                {k}
              </th>
              <td className="px-3 py-1.5 font-medium">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="mb-1 mt-5 text-xs font-bold uppercase tracking-wide text-gray-600">
        Payment history
      </h3>
      <table className="w-full border border-gray-300">
        <thead className="bg-gray-100 text-left text-xs uppercase text-gray-600">
          <tr>
            <th className="px-3 py-1.5">#</th>
            <th className="px-3 py-1.5">Date</th>
            <th className="px-3 py-1.5">Mode</th>
            <th className="px-3 py-1.5">Note</th>
            <th className="px-3 py-1.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {t.payments.length === 0 && (
            <tr>
              <td colSpan={5} className="px-3 py-3 text-center text-gray-500">
                No payments yet
              </td>
            </tr>
          )}
          {t.payments.map((p, i) => (
            <tr key={p.id} className="border-t border-gray-200">
              <td className="px-3 py-1.5">{i + 1}</td>
              <td className="px-3 py-1.5">{fmtDate(p.paid_on)}</td>
              <td className="px-3 py-1.5 uppercase">{p.method}</td>
              <td className="px-3 py-1.5">{p.note || '-'}</td>
              <td className="px-3 py-1.5 text-right">{inr(p.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto mt-4 w-64 space-y-1">
        <div className="flex justify-between">
          <span className="text-gray-600">Total amount</span>
          <b>{inr(t.total_amount)}</b>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">Paid</span>
          <b>{inr(t.advance_amount)}</b>
        </div>
        <div className="flex justify-between border-t-2 border-black pt-1 text-base">
          <span>Balance</span>
          <b>{inr(t.balance_amount)}</b>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <span
          className={`rounded border-2 px-4 py-1 text-lg font-extrabold tracking-widest ${
            paid ? 'border-green-700 text-green-700' : 'border-red-600 text-red-600'
          }`}
        >
          {paid ? 'PAID' : 'BALANCE DUE'}
        </span>
        <span className="text-xs text-gray-500">
          {paid && t.closed_at ? `Closed on ${fmtDateTime(t.closed_at)}` : ''}
        </span>
      </div>

      <p className="mt-6 border-t border-dashed border-gray-300 pt-2 text-center text-[11px] text-gray-500">
        Thank you! This is a computer generated receipt.
        {printedAt ? ` Printed on ${printedAt}` : ''}
      </p>
    </div>
  )
}
