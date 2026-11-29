<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\ApiController;
use App\Libraries\Audit;
use App\Libraries\AuthContext;
use App\Libraries\TicketService;

class Tickets extends ApiController
{
    public const SELECT = TicketService::SELECT;
    private const SORT = ['id', 'ticket_code', 'status', 'name', 'mobile_no', 'application_no', 'total_amount', 'advance_amount', 'balance_amount', 'ticket_date', 'created_at'];

    /** Shared by Reports: builds the filtered query. */
    public static function filtered(array $g): \CodeIgniter\Database\BaseBuilder
    {
        $b = db_connect()->table('tickets')->where('deleted_at', null);

        if (($s = trim((string) ($g['search'] ?? ''))) !== '') {
            $b->groupStart()->like('name', $s)->orLike('mobile_no', $s)->orLike('application_no', $s)->orLike('ticket_code', $s)->groupEnd();
        }
        foreach (['date_from' => '>=', 'date_to' => '<='] as $k => $op) {
            $d = $g[$k] ?? null;
            if ($d && ($dt = \DateTime::createFromFormat('Y-m-d', $d)) && $dt->format('Y-m-d') === $d) {
                $b->where("ticket_date $op", $d);
            }
        }
        if (in_array($g['status'] ?? '', ['open', 'paid'], true)) {
            $b->where('status', $g['status']);
        }
        if (($g['balance'] ?? '') === 'pending') {
            $b->where('balance_amount >', 0);
        } elseif (($g['balance'] ?? '') === 'cleared') {
            $b->where('balance_amount', 0);
        }
        if (isset($g['min']) && is_numeric($g['min'])) {
            $b->where('total_amount >=', (float) $g['min']);
        }
        if (isset($g['max']) && is_numeric($g['max'])) {
            $b->where('total_amount <=', (float) $g['max']);
        }
        return $b;
    }

    public function index()
    {
        [$page, $limit] = $this->pageParams();
        $g     = $this->request->getGet();
        $sort  = in_array($g['sort'] ?? '', self::SORT, true) ? $g['sort'] : 'id';
        $order = strtolower($g['order'] ?? '') === 'asc' ? 'ASC' : 'DESC';

        $total = self::filtered($g)->countAllResults();
        $rows  = self::filtered($g)->select(self::SELECT)->orderBy($sort, $order)->orderBy('id', 'DESC')
            ->limit($limit, ($page - 1) * $limit)->get()->getResultArray();

        return $this->ok($rows, '', ['page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit)]);
    }

    public function show($id = null)
    {
        $row = TicketService::detail((int) $id);
        return $row ? $this->ok($row) : $this->fail('Ticket not found.', 404);
    }

    public function create()
    {
        [$data, $err] = $this->validated($this->input());
        if ($err) {
            return $this->fail('Validation failed.', 422, $err);
        }
        $now  = date('Y-m-d H:i:s');
        $adv  = $data['advance_amount'];
        $paid = $data['balance_amount'] <= 0;
        $data += [
            'status'     => $paid ? 'paid' : 'open',
            'closed_at'  => $paid ? $now : null,
            'created_by' => AuthContext::id(),
            'created_at' => $now,
            'updated_at' => $now,
        ];
        $db = db_connect();
        $db->transStart();
        $db->table('tickets')->insert($data);
        $id = (int) $db->insertID();
        $db->table('tickets')->where('id', $id)->update(['ticket_code' => TicketService::code($id)]);
        if ($adv > 0) {
            $db->table('ticket_payments')->insert([
                'ticket_id' => $id, 'amount' => $adv, 'paid_on' => $data['ticket_date'],
                'method' => 'cash', 'note' => $paid ? 'Paid in full' : 'Advance',
                'created_by' => AuthContext::id(), 'created_at' => $now,
            ]);
        }
        $db->transComplete();
        if (! $db->transStatus()) {
            return $this->fail('Could not save ticket.', 500);
        }
        Audit::log('create', 'ticket', $id, null, $data);
        return $this->ok(TicketService::detail($id), $paid ? 'Ticket created and marked as paid.' : 'Ticket created.', [], 201);
    }

    public function update($id = null)
    {
        $old = TicketService::find((int) $id);
        if (! $old) {
            return $this->fail('Ticket not found.', 404);
        }
        if ($old['status'] === 'paid') {
            return $this->fail('This ticket is fully paid and locked. It cannot be edited.', 423);
        }
        [$data, $err] = $this->validated($this->input(), (int) $id, $old);
        if ($err) {
            return $this->fail('Validation failed.', 422, $err);
        }
        // advance is owned by ticket_payments; balance/status follow the (possibly new) total in ONE statement
        $paidSoFar = (float) $old['advance_amount'];
        $bal       = round((float) $data['total_amount'] - $paidSoFar, 2);
        $data['advance_amount'] = $paidSoFar;
        $data['balance_amount'] = $bal;
        $data['status']         = $bal <= 0 ? 'paid' : 'open';
        $data['closed_at']      = $bal <= 0 ? date('Y-m-d H:i:s') : null;
        $data += ['updated_by' => AuthContext::id(), 'updated_at' => date('Y-m-d H:i:s')];
        $db = db_connect();
        $db->transStart();
        $db->query('SELECT id FROM tickets WHERE id = ? FOR UPDATE', [(int) $id]);
        $db->table('tickets')->where('id', $id)->update($data);
        $db->transComplete();
        if (! $db->transStatus()) {
            return $this->fail('Could not update ticket.', 500);
        }
        Audit::log('update', 'ticket', (int) $id, $old, $data);
        return $this->ok(TicketService::detail((int) $id), 'Ticket updated.');
    }

    public function delete($id = null)
    {
        $old = TicketService::find((int) $id);
        if (! $old) {
            return $this->fail('Ticket not found.', 404);
        }
        db_connect()->table('tickets')->where('id', $id)->update(['deleted_at' => date('Y-m-d H:i:s'), 'updated_by' => AuthContext::id()]);
        Audit::log('delete', 'ticket', (int) $id, $old);
        return $this->ok(null, 'Ticket deleted.');
    }

    /** @return array{0: array, 1: array} [clean data, errors] */
    private function validated(array $in, ?int $id = null, ?array $existing = null): array
    {
        $in = [
            'name'           => trim((string) ($in['name'] ?? '')),
            'mobile_no'      => trim((string) ($in['mobile_no'] ?? '')),
            'application_no' => trim((string) ($in['application_no'] ?? '')),
            'total_amount'   => trim((string) ($in['total_amount'] ?? '')),
            'advance_amount' => trim((string) ($in['advance_amount'] ?? '')) ?: '0',
            'address'        => trim((string) ($in['address'] ?? '')),
            'ticket_date'    => trim((string) ($in['ticket_date'] ?? '')) ?: date('Y-m-d'),
        ];
        $v = service('validation')->setRules([
            'name'           => 'required|max_length[25]|regex_match[/^[\p{L}\p{N} .\'-]+$/u]',
            'mobile_no'      => 'required|exact_length[10]|regex_match[/^[6-9][0-9]{9}$/]',
            'application_no' => 'required|max_length[52]|regex_match[/^[A-Za-z0-9\-\/\\\\_.]+$/]',
            'total_amount'   => 'required|decimal|greater_than[0]|less_than_equal_to[100000]',
            'advance_amount' => 'permit_empty|decimal|greater_than_equal_to[0]|less_than_equal_to[100000]',
            'address'        => 'permit_empty|max_length[250]',
            'ticket_date'    => 'required|valid_date[Y-m-d]',
        ], [
            'name'           => ['required' => 'Name is required.', 'max_length' => 'Name can be at most 25 characters.', 'regex_match' => 'Name contains invalid characters.'],
            'mobile_no'      => ['required' => 'Mobile number is required.', 'exact_length' => 'Enter a valid 10 digit mobile number.', 'regex_match' => 'Enter a valid 10 digit Indian mobile number.'],
            'application_no' => ['required' => 'Application number is required.', 'max_length' => 'At most 52 characters.', 'regex_match' => 'Only letters, numbers and - / \\ _ . are allowed.'],
            'total_amount'   => ['required' => 'Total amount is required.', 'greater_than' => 'Total must be greater than 0.', 'less_than_equal_to' => 'Maximum is 1,00,000.', 'decimal' => 'Enter a valid amount.'],
            'advance_amount' => ['less_than_equal_to' => 'Maximum is 1,00,000.', 'decimal' => 'Enter a valid amount.'],
        ]);
        $errors = [];
        if (! $v->run($in)) {
            $errors = $v->getErrors();
        }
        if (! isset($errors['application_no']) && $in['application_no'] !== '') {
            $q = db_connect()->table('tickets')->where('application_no', $in['application_no'])->where('deleted_at', null);
            if ($id) {
                $q->where('id !=', $id);
            }
            if ($q->countAllResults() > 0) {
                $errors['application_no'] = 'This application number already exists.';
            }
        }
        if (! isset($errors['advance_amount']) && ! isset($errors['total_amount']) && (float) $in['advance_amount'] > (float) $in['total_amount']) {
            $errors['advance_amount'] = 'Advance cannot be more than total amount.';
        }
        if ($existing && ! isset($errors['total_amount']) && (float) $in['total_amount'] < (float) $existing['advance_amount']) {
            $errors['total_amount'] = 'Total cannot be less than the amount already paid (Rs. ' . number_format((float) $existing['advance_amount'], 2) . ').';
        }
        if ($errors) {
            return [[], $errors];
        }
        $total = round((float) $in['total_amount'], 2);
        $adv   = round((float) $in['advance_amount'], 2);
        return [[
            'name'           => $in['name'],
            'mobile_no'      => $in['mobile_no'],
            'application_no' => $in['application_no'],
            'total_amount'   => $total,
            'advance_amount' => $adv,
            'balance_amount' => round($total - $adv, 2),   // always computed server-side
            'address'        => $in['address'] !== '' ? $in['address'] : null,
            'ticket_date'    => $in['ticket_date'],
        ], []];
    }
}
