<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\ApiController;
use App\Libraries\Audit;
use App\Libraries\AuthContext;

class Tickets extends ApiController
{
    public const SELECT = 'id, name, mobile_no, application_no, total_amount, advance_amount, balance_amount, address, ticket_date, created_at, updated_at';
    private const SORT = ['id', 'name', 'mobile_no', 'application_no', 'total_amount', 'advance_amount', 'balance_amount', 'ticket_date', 'created_at'];

    /** Shared by Reports: builds the filtered query. */
    public static function filtered(array $g): \CodeIgniter\Database\BaseBuilder
    {
        $b = db_connect()->table('tickets')->where('deleted_at', null);

        if (($s = trim((string) ($g['search'] ?? ''))) !== '') {
            $b->groupStart()->like('name', $s)->orLike('mobile_no', $s)->orLike('application_no', $s)->groupEnd();
        }
        foreach (['date_from' => '>=', 'date_to' => '<='] as $k => $op) {
            $d = $g[$k] ?? null;
            if ($d && ($dt = \DateTime::createFromFormat('Y-m-d', $d)) && $dt->format('Y-m-d') === $d) {
                $b->where("ticket_date $op", $d);
            }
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
        $row = $this->find((int) $id);
        return $row ? $this->ok($row) : $this->fail('Ticket not found.', 404);
    }

    public function create()
    {
        [$data, $err] = $this->validated($this->input());
        if ($err) {
            return $this->fail('Validation failed.', 422, $err);
        }
        $data += ['created_by' => AuthContext::id(), 'created_at' => date('Y-m-d H:i:s'), 'updated_at' => date('Y-m-d H:i:s')];
        $db = db_connect();
        $db->table('tickets')->insert($data);
        $id = (int) $db->insertID();
        Audit::log('create', 'ticket', $id, null, $data);
        return $this->ok($this->find($id), 'Ticket created.', [], 201);
    }

    public function update($id = null)
    {
        $old = $this->find((int) $id);
        if (! $old) {
            return $this->fail('Ticket not found.', 404);
        }
        [$data, $err] = $this->validated($this->input(), (int) $id);
        if ($err) {
            return $this->fail('Validation failed.', 422, $err);
        }
        $data += ['updated_by' => AuthContext::id(), 'updated_at' => date('Y-m-d H:i:s')];
        db_connect()->table('tickets')->where('id', $id)->update($data);
        Audit::log('update', 'ticket', (int) $id, $old, $data);
        return $this->ok($this->find((int) $id), 'Ticket updated.');
    }

    public function delete($id = null)
    {
        $old = $this->find((int) $id);
        if (! $old) {
            return $this->fail('Ticket not found.', 404);
        }
        db_connect()->table('tickets')->where('id', $id)->update(['deleted_at' => date('Y-m-d H:i:s'), 'updated_by' => AuthContext::id()]);
        Audit::log('delete', 'ticket', (int) $id, $old);
        return $this->ok(null, 'Ticket deleted.');
    }

    private function find(int $id): ?array
    {
        return db_connect()->table('tickets')->select(self::SELECT)->where('id', $id)->where('deleted_at', null)->get()->getRowArray() ?: null;
    }

    /** @return array{0: array, 1: array} [clean data, errors] */
    private function validated(array $in, ?int $id = null): array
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
