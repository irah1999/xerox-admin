export type TicketStatus = 'open' | 'paid'

export type Ticket = {
  id: number
  ticket_code: string
  name: string
  mobile_no: string
  application_no: string
  total_amount: string
  advance_amount: string // total paid so far (sum of payments)
  balance_amount: string
  address: string | null
  ticket_date: string
  status: TicketStatus
  closed_at: string | null
}

export type Payment = {
  id: number
  amount: string
  paid_on: string
  method: 'cash' | 'upi' | 'other'
  note: string | null
  created_at: string
}

export type TicketDetail = Ticket & { payments: Payment[]; shop_name: string }
