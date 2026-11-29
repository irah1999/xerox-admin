<?php

namespace App\Libraries;

/** Ticket money logic. tickets.advance/balance/status are derived from ticket_payments. */
class TicketService
{
    public const SELECT = 'id, ticket_code, name, mobile_no, application_no, total_amount, advance_amount, balance_amount, address, ticket_date, status, closed_at, created_at, updated_at';

    public static function code(int $id): string
    {
        return 'TKT-' . str_pad((string) $id, 6, '0', STR_PAD_LEFT);
    }

    public static function find(int $id): ?array
    {
        return db_connect()->table('tickets')->select(self::SELECT)->where('id', $id)->where('deleted_at', null)->get()->getRowArray() ?: null;
    }

    /** Ticket + payment history + shop info (receipt payload). */
    public static function detail(int $id): ?array
    {
        $t = self::find($id);
        if (! $t) {
            return null;
        }
        $t['payments'] = self::payments($id);
        $t['shop_name'] = Settings::get('shop_name', '');
        return $t;
    }

    public static function payments(int $ticketId): array
    {
        return db_connect()->table('ticket_payments')
            ->select('id, amount, paid_on, method, note, created_at')
            ->where('ticket_id', $ticketId)->orderBy('paid_on', 'ASC')->orderBy('id', 'ASC')
            ->get()->getResultArray();
    }

    /** Recompute advance/balance/status from payments. Call inside a transaction. */
    public static function recalc(int $ticketId): void
    {
        $db   = db_connect();
        $paid = (float) ($db->table('ticket_payments')->selectSum('amount', 's')->where('ticket_id', $ticketId)->get()->getRow()->s ?? 0);
        $t    = $db->query('SELECT total_amount, closed_at FROM tickets WHERE id = ?', [$ticketId])->getRowArray();
        $bal  = round((float) $t['total_amount'] - $paid, 2);
        $paidNow = $bal <= 0;
        $db->table('tickets')->where('id', $ticketId)->update([
            'advance_amount' => round($paid, 2),
            'balance_amount' => max(0, $bal),
            'status'         => $paidNow ? 'paid' : 'open',
            'closed_at'      => $paidNow ? ($t['closed_at'] ?: date('Y-m-d H:i:s')) : null,
        ]);
    }
}
