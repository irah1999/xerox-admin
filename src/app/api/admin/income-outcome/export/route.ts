import ExcelJS from 'exceljs'
import { NextRequest, NextResponse } from 'next/server'
import { jsonFail, requireAdmin, validDate } from '@/lib/admin-guard'
import { fetchIncomeOutcomeLedger } from '@/lib/income-outcome'

const HEADERS = [
  'Date',
  'Type',
  'Ticket ID',
  'Customer / Particulars',
  'Mobile No',
  'Application No',
  'Branch',
  'Mode / Note',
  'Paid IN (Rs.)',
  'Expense OUT (Rs.)',
]

function safeCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v)
  return s !== '' && '=+-@\t\r'.includes(s[0]) ? `'${s}` : s
}

function csvCell(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams
  const format = sp.get('format') ?? 'xlsx'
  if (!['xlsx', 'xls', 'csv'].includes(format)) {
    return jsonFail('Invalid format.', 422)
  }

  let ledger: Awaited<ReturnType<typeof fetchIncomeOutcomeLedger>>
  try {
    ledger = await fetchIncomeOutcomeLedger(ctx.supabase, sp)
  } catch (e) {
    return jsonFail((e as Error).message, 500)
  }

  const { entries, summary } = ledger

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'export',
    entity: 'income_outcome',
    new_values: {
      format,
      date_from: validDate(sp.get('date_from')),
      date_to: validDate(sp.get('date_to')),
      search: sp.get('search') || null,
    },
  })

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const filename = `income-outcome-${stamp}.${format}`

  const toRow = (r: (typeof entries)[number]) => [
    r.entry_date,
    r.kind === 'in' ? 'IN (Paid)' : 'OUT (Expense)',
    r.ticket_code || '-',
    r.customer_name,
    r.mobile_no || '-',
    r.application_no || '-',
    r.branch_name || '-',
    r.kind === 'in'
      ? `${(r.method || 'cash').toUpperCase()}${r.note ? ` · ${r.note}` : ''}`
      : r.note || 'Expense',
    r.kind === 'in' ? r.amount : 0,
    r.kind === 'out' ? r.amount : 0,
  ]

  if (format === 'csv') {
    const lines = [HEADERS.map(csvCell).join(',')]
    for (const r of entries) {
      const vals = toRow(r)
      lines.push(
        vals
          .map((v, idx) => (idx >= 8 ? Number(v).toFixed(2) : csvCell(safeCell(v))))
          .join(','),
      )
    }
    lines.push(
      ['', '', '', '', '', '', '', 'TOTAL', summary.total_in.toFixed(2), summary.total_out.toFixed(2)].join(','),
    )
    lines.push(
      ['', '', '', '', '', '', '', 'NET BALANCE (IN - OUT)', summary.net_balance.toFixed(2), ''].join(','),
    )

    return new NextResponse('\uFEFF' + lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=UTF-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  }

  if (format === 'xls') {
    const bodyRows = entries
      .map((r) => {
        const vals = toRow(r)
        return `<Row>${vals
          .map((v, idx) =>
            idx >= 8
              ? `<Cell ss:StyleID="num"><Data ss:Type="Number">${Number(v).toFixed(2)}</Data></Cell>`
              : `<Cell><Data ss:Type="String">${xmlEscape(safeCell(v))}</Data></Cell>`,
          )
          .join('')}</Row>`
      })
      .join('')

    const totalRow = `<Row>${Array.from({ length: 7 })
      .map(() => '<Cell><Data ss:Type="String"></Data></Cell>')
      .join('')}<Cell ss:StyleID="bold"><Data ss:Type="String">TOTAL</Data></Cell><Cell ss:StyleID="boldNum"><Data ss:Type="Number">${summary.total_in.toFixed(2)}</Data></Cell><Cell ss:StyleID="boldNum"><Data ss:Type="Number">${summary.total_out.toFixed(2)}</Data></Cell></Row>`

    const netRow = `<Row>${Array.from({ length: 7 })
      .map(() => '<Cell><Data ss:Type="String"></Data></Cell>')
      .join('')}<Cell ss:StyleID="bold"><Data ss:Type="String">NET BALANCE</Data></Cell><Cell ss:StyleID="boldNum"><Data ss:Type="Number">${summary.net_balance.toFixed(2)}</Data></Cell><Cell><Data ss:Type="String"></Data></Cell></Row>`

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1F2937" ss:Pattern="Solid"/></Style>
    <Style ss:ID="num"><NumberFormat ss:Format="#,##0.00"/></Style>
    <Style ss:ID="bold"><Font ss:Bold="1"/></Style>
    <Style ss:ID="boldNum"><Font ss:Bold="1"/><NumberFormat ss:Format="#,##0.00"/></Style>
  </Styles>
  <Worksheet ss:Name="IN_OUT_Come">
    <Table>
      <Row>${HEADERS.map((h) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`).join('')}</Row>
      ${bodyRows}
      ${totalRow}
      ${netRow}
    </Table>
  </Worksheet>
</Workbook>`

    return new NextResponse(xml, {
      headers: {
        'Content-Type': 'application/vnd.ms-excel; charset=UTF-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  }

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('IN_OUT_Come')
  ws.views = [{ state: 'frozen', ySplit: 1 }]

  const headerRow = ws.addRow(HEADERS)
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }
  })

  for (const r of entries) {
    const vals = toRow(r)
    ws.addRow(vals.map((v, idx) => (idx >= 8 ? Number(v) : safeCell(v))))
  }

  const totRow = ws.addRow([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'TOTAL',
    summary.total_in,
    summary.total_out,
  ])
  totRow.font = { bold: true }

  const netRow = ws.addRow([
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'NET BALANCE (IN - OUT)',
    summary.net_balance,
    '',
  ])
  netRow.font = { bold: true, color: { argb: summary.net_balance < 0 ? 'FFDC2626' : 'FF16A34A' } }

  HEADERS.forEach((h, idx) => {
    const col = ws.getColumn(idx + 1)
    if (idx >= 8) col.numFmt = '#,##0.00'
    col.width = Math.max(h.length + 4, 15)
  })

  const buf = await wb.xlsx.writeBuffer()
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}
