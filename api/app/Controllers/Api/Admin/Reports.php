<?php

namespace App\Controllers\Api\Admin;

use App\Controllers\Api\ApiController;
use App\Libraries\Audit;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xls;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

class Reports extends ApiController
{
    private const COLS = [
        'ticket_date' => 'Date', 'name' => 'Name', 'mobile_no' => 'Mobile No', 'application_no' => 'Application No',
        'total_amount' => 'Total (Rs.)', 'advance_amount' => 'Advance (Rs.)', 'balance_amount' => 'Balance (Rs.)', 'address' => 'Address',
    ];

    public function tickets()
    {
        [$page, $limit] = $this->pageParams();
        $g     = $this->request->getGet();
        $total = Tickets::filtered($g)->countAllResults();
        $rows  = Tickets::filtered($g)->select(Tickets::SELECT)->orderBy('ticket_date', 'DESC')->orderBy('id', 'DESC')
            ->limit($limit, ($page - 1) * $limit)->get()->getResultArray();
        $sum   = Tickets::filtered($g)->select('COALESCE(SUM(total_amount),0) total, COALESCE(SUM(advance_amount),0) advance, COALESCE(SUM(balance_amount),0) balance')
            ->get()->getRowArray();

        return $this->ok($rows, '', [
            'page' => $page, 'limit' => $limit, 'total' => $total, 'pages' => (int) ceil($total / $limit),
            'totals' => ['total' => (float) $sum['total'], 'advance' => (float) $sum['advance'], 'balance' => (float) $sum['balance']],
        ]);
    }

    public function export()
    {
        $g      = $this->request->getGet();
        $format = $g['format'] ?? 'xlsx';
        if (! in_array($format, ['xlsx', 'xls', 'csv'], true)) {
            return $this->fail('Invalid format.', 422);
        }
        $tmp  = tempnam(WRITEPATH . 'cache', 'rpt');
        register_shutdown_function(static fn () => @unlink($tmp));
        $name = 'tickets-report-' . date('Ymd-His') . '.' . $format;

        $format === 'csv' ? $this->writeCsv($tmp, $g) : $this->writeSheet($tmp, $g, $format);
        Audit::log('export', 'ticket', null, null, ['format' => $format] + array_intersect_key($g, array_flip(['date_from', 'date_to', 'search'])));

        $mime = ['csv' => 'text/csv; charset=UTF-8', 'xls' => 'application/vnd.ms-excel',
            'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'][$format];
        return $this->response->setHeader('Content-Type', $mime)
            ->setHeader('Content-Disposition', 'attachment; filename="' . $name . '"')
            ->setHeader('Cache-Control', 'no-store')
            ->setBody((string) file_get_contents($tmp));
    }

    /** Neutralise CSV/Excel formula injection. */
    private static function safe(mixed $v): mixed
    {
        return is_string($v) && $v !== '' && str_contains('=+-@', $v[0]) ? "'" . $v : $v;
    }

    /** Streams rows from DB in chunks of 1000. */
    private function chunks(array $g): \Generator
    {
        $last = PHP_INT_MAX;
        while (true) {
            $rows = Tickets::filtered($g)->select(Tickets::SELECT)->where('id <', $last)->orderBy('id', 'DESC')->limit(1000)->get()->getResultArray();
            if (! $rows) {
                return;
            }
            yield $rows;
            $last = (int) end($rows)['id'];
        }
    }

    private function writeCsv(string $file, array $g): void
    {
        $fh = fopen($file, 'w');
        fwrite($fh, "\xEF\xBB\xBF");   // UTF-8 BOM (Excel / Tamil text)
        fputcsv($fh, array_values(self::COLS));
        $tot = [0.0, 0.0, 0.0];
        foreach ($this->chunks($g) as $rows) {
            foreach ($rows as $r) {
                fputcsv($fh, array_map(fn ($k) => self::safe($r[$k]), array_keys(self::COLS)));
                $tot[0] += $r['total_amount'];
                $tot[1] += $r['advance_amount'];
                $tot[2] += $r['balance_amount'];
            }
        }
        fputcsv($fh, ['', '', '', 'TOTAL', $tot[0], $tot[1], $tot[2], '']);
        fclose($fh);
    }

    private function writeSheet(string $file, array $g, string $format): void
    {
        $ss = new Spreadsheet();
        $ws = $ss->getActiveSheet()->setTitle('Tickets');
        $ws->fromArray(array_values(self::COLS), null, 'A1');
        $ws->getStyle('A1:H1')->getFont()->setBold(true)->getColor()->setRGB('FFFFFF');
        $ws->getStyle('A1:H1')->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setRGB('1F2937');
        $ws->freezePane('A2');

        $row = 2;
        $keys = array_keys(self::COLS);
        foreach ($this->chunks($g) as $rows) {
            foreach ($rows as $r) {
                foreach ($keys as $i => $k) {
                    $cell = chr(65 + $i) . $row;
                    $val  = $r[$k];
                    if (in_array($k, ['total_amount', 'advance_amount', 'balance_amount'], true)) {
                        $ws->setCellValueExplicit($cell, (float) $val, DataType::TYPE_NUMERIC);
                    } else {
                        $ws->setCellValueExplicit($cell, (string) self::safe((string) $val), DataType::TYPE_STRING);
                    }
                }
                $row++;
            }
        }
        $ws->setCellValue("D$row", 'TOTAL');
        foreach (['E', 'F', 'G'] as $c) {
            $ws->setCellValue("$c$row", $row > 2 ? "=SUM({$c}2:{$c}" . ($row - 1) . ')' : 0);
        }
        $ws->getStyle("A$row:H$row")->getFont()->setBold(true);
        $ws->getStyle("E2:G$row")->getNumberFormat()->setFormatCode('#,##0.00');
        foreach (range('A', 'H') as $c) {
            $ws->getColumnDimension($c)->setAutoSize(true);
        }
        ($format === 'xls' ? new Xls($ss) : new Xlsx($ss))->save($file);
    }
}
