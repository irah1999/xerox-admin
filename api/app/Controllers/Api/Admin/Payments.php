<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\ApiController;
use App\Libraries\Audit;
use App\Libraries\AuthContext;
use App\Libraries\TicketService;

/** Payment history (child of tickets). Paid tickets are locked. */
class Payments extends ApiController
{
    public function index($ticketId = null)
    {
        if (! TicketService::find((int) $ticketId)) {
            return $this->fail('Ticket not found.', 404);
        }
        return $this->ok(TicketService::payments((int) $ticketId));
    }

    public function create($ticketId = null)
    {
        $tid = (int) $ticketId;
        $in  = $this->input();
        $db  = db_connect();

        $db->transStart();
        // lock the row so two simultaneous payments cannot overpay
        $t = $db->query('SELECT id, total_amount, balance_amount, status, ticket_date FROM tickets WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [$tid])->getRowArray();
        if (! $t) {
            $db->transComplete();
            return $this->fail('Ticket not found.', 404);
        }
        if ($t['status'] === 'paid') {
            $db->transComplete();
            return $this->fail('This ticket is fully paid and locked.', 423);
        }

        $amount = trim((string) ($in['amount'] ?? ''));
        $paidOn = trim((string) ($in['paid_on'] ?? '')) ?: date('Y-m-d');
        $method = trim((string) ($in['method'] ?? '')) ?: 'cash';
        $note   = trim((string) ($in['note'] ?? ''));

        $err = [];
        if (! preg_match('/^\d+(\.\d{1,2})?$/', $amount) || (float) $amount <= 0) {
            $err['amount'] = 'Enter a valid amount greater than 0.';
        } elseif ((float) $amount > (float) $t['balance_amount']) {
            $err['amount'] = 'Amount cannot be more than the balance (Rs. ' . number_format((float) $t['balance_amount'], 2) . ').';
        }
        if (! $this->validDate($paidOn)) {
            $err['paid_on'] = 'Enter a valid date.';
        } elseif ($paidOn > date('Y-m-d')) {
            $err['paid_on'] = 'Payment date cannot be in the future.';
        }
        if (! in_array($method, ['cash', 'upi', 'other'], true)) {
            $err['method'] = 'Invalid payment method.';
        }
        if (mb_strlen($note) > 100) {
            $err['note'] = 'Note can be at most 100 characters.';
        }
        if ($err) {
            $db->transComplete();
            return $this->fail('Validation failed.', 422, $err);
        }

        $row = ['ticket_id' => $tid, 'amount' => round((float) $amount, 2), 'paid_on' => $paidOn, 'method' => $method,
            'note' => $note !== '' ? $note : null, 'created_by' => AuthContext::id(), 'created_at' => date('Y-m-d H:i:s')];
        $db->table('ticket_payments')->insert($row);
        $pid = (int) $db->insertID();
        TicketService::recalc($tid);
        $db->transComplete();
        if (! $db->transStatus()) {
            return $this->fail('Could not save payment.', 500);
        }

        Audit::log('create', 'ticket_payment', $pid, null, $row);
        $d = TicketService::detail($tid);
        return $this->ok($d, $d['status'] === 'paid' ? 'Payment saved. Ticket is fully paid and closed.' : 'Payment saved.', [], 201);
    }

    public function delete($ticketId = null, $paymentId = null)
    {
        $tid = (int) $ticketId;
        $db  = db_connect();
        $db->transStart();
        $t = $db->query('SELECT id, status FROM tickets WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [$tid])->getRowArray();
        if (! $t) {
            $db->transComplete();
            return $this->fail('Ticket not found.', 404);
        }
        if ($t['status'] === 'paid') {
            $db->transComplete();
            return $this->fail('This ticket is fully paid and locked.', 423);
        }
        $p = $db->table('ticket_payments')->where('id', (int) $paymentId)->where('ticket_id', $tid)->get()->getRowArray();
        if (! $p) {
            $db->transComplete();
            return $this->fail('Payment not found.', 404);
        }
        $db->table('ticket_payments')->where('id', $p['id'])->delete();
        TicketService::recalc($tid);
        $db->transComplete();
        Audit::log('delete', 'ticket_payment', (int) $p['id'], $p);
        return $this->ok(TicketService::detail($tid), 'Payment removed.');
    }
}
