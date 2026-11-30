export type TicketStatus = 'open' | 'paid'

export type Ticket = {
  id: number
  ticket_code: string
  name: string
  mobile_no: string
  application_no: string | null
  branch_id: number | null
  branch_name: string | null
  drive_link: string | null
  total_amount: number | string
  advance_amount: number | string
  balance_amount: number | string
  address: string | null
  enquiry: string | null
  ticket_date: string
  status: TicketStatus
  closed_at: string | null
}

export type Payment = {
  id: number
  amount: number | string
  paid_on: string
  method: 'cash' | 'upi' | 'other'
  note: string | null
  created_at: string
}

export type TicketDetail = Ticket & { payments: Payment[]; shop_name: string }
