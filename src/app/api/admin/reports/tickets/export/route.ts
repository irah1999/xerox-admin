import ExcelJS from 'exceljs'
import { NextRequest, NextResponse } from 'next/server'
import { jsonFail, requireAdmin, validDate } from '@/lib/admin-guard'
import { buildFilteredTicketsQuery, presentTicket } from '@/lib/tickets-query'

const COLS: Array<{ key: string; header: string; money?: boolean }> = [
  { key: 'ticket_code', header: 'Ticket ID' },
  { key: 'ticket_date', header: 'Date' },
  { key: 'branch_name', header: 'Branch' },
  { key: 'name', header: 'Name' },
  { key: 'mobile_no', header: 'Mobile No' },
  { key: 'application_no', header: 'Application No' },
  { key: 'drive_link', header: 'Drive Link' },
  { key: 'status', header: 'Status' },
  { key: 'total_amount', header: 'Total (Rs.)', money: true },
  { key: 'advance_amount', header: 'Paid (Rs.)', money: true },
  { key: 'balance_amount', header: 'Balance (Rs.)', money: true },
  { key: 'address', header: 'Address' },
  { key: 'enquiry', header: 'Enquiry' },
]

/** Neutralise CSV/Excel formula injection (including tab/CR prefixes). */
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

async function fetchAllRows(
  ctx: NonNullable<Awaited<ReturnType<typeof requireAdmin>>>,
  sp: URLSearchParams,
) {
  const all: Array<Record<string, unknown>> = []
  let from = 0
  const chunkSize = 1000
  while (true) {
    const { data, error } = await buildFilteredTicketsQuery(ctx.supabase, sp)
      .order('id', { ascending: false })
      .range(from, from + chunkSize - 1)
    if (error) throw new Error(error.message)
    if (!data || data.length === 0) break
    const mapped = (data as unknown as Array<Record<string, unknown>>).map((r) => presentTicket(r))
    all.push(...mapped)
    if (data.length < chunkSize) break
    from += chunkSize
  }
  return all
}

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams
  const format = sp.get('format') ?? 'xlsx'
  if (!['xlsx', 'xls', 'csv'].includes(format)) {
    return jsonFail('Invalid format.', 422)
  }

  let rows: Array<Record<string, unknown>>
  try {
    rows = await fetchAllRows(ctx, sp)
  } catch (e) {
    return jsonFail((e as Error).message, 500)
  }

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'export',
    entity: 'ticket',
    new_values: {
      format,
      date_from: validDate(sp.get('date_from')),
      date_to: validDate(sp.get('date_to')),
      search: sp.get('search') || null,
    },
  })

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const filename = `tickets-report-${stamp}.${format}`

  if (format === 'csv') {
    const tot = { total_amount: 0, advance_amount: 0, balance_amount: 0 }
    const lines: string[] = [COLS.map((c) => csvCell(c.header)).join(',')]
    for (const r of rows) {
      tot.total_amount += Number(r.total_amount ?? 0)
      tot.advance_amount += Number(r.advance_amount ?? 0)
      tot.balance_amount += Number(r.balance_amount ?? 0)
      lines.push(
        COLS.map((c) =>
          c.money ? String(Number(r[c.key] ?? 0).toFixed(2)) : csvCell(safeCell(r[c.key])),
        ).join(','),
      )
    }
    lines.push(
      COLS.map((c) => {
        if (c.key === 'status') return 'TOTAL'
        if (c.money) return tot[c.key as keyof typeof tot].toFixed(2)
        return ''
      }).join(','),
    )
    const body = '\uFEFF' + lines.join('\r\n')
    return new NextResponse(body, {
      headers: {
        'Content-Type': 'text/csv; charset=UTF-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  }

  if (format === 'xls') {
    const tot = { total_amount: 0, advance_amount: 0, balance_amount: 0 }
    const bodyRows = rows
      .map((r) => {
        tot.total_amount += Number(r.total_amount ?? 0)
        tot.advance_amount += Number(r.advance_amount ?? 0)
        tot.balance_amount += Number(r.balance_amount ?? 0)
        const cells = COLS.map((c) =>
          c.money
            ? `<Cell ss:StyleID="num"><Data ss:Type="Number">${Number(r[c.key] ?? 0).toFixed(2)}</Data></Cell>`
            : `<Cell><Data ss:Type="String">${xmlEscape(safeCell(r[c.key]))}</Data></Cell>`,
        ).join('')
        return `<Row>${cells}</Row>`
      })
      .join('')
    const totalRow = `<Row>${COLS.map((c) => {
      if (c.key === 'status') return '<Cell ss:StyleID="bold"><Data ss:Type="String">TOTAL</Data></Cell>'
      if (c.money) {
        return `<Cell ss:StyleID="boldNum"><Data ss:Type="Number">${tot[c.key as keyof typeof tot].toFixed(2)}</Data></Cell>`
      }
      return '<Cell><Data ss:Type="String"></Data></Cell>'
    }).join('')}</Row>`

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1F2937" ss:Pattern="Solid"/></Style>
    <Style ss:ID="num"><NumberFormat ss:Format="#,##0.00"/></Style>
    <Style ss:ID="bold"><Font ss:Bold="1"/></Style>
    <Style ss:ID="boldNum"><Font ss:Bold="1"/><NumberFormat ss:Format="#,##0.00"/></Style>
  </Styles>
  <Worksheet ss:Name="Tickets">
    <Table>
      <Row>${COLS.map((c) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${xmlEscape(c.header)}</Data></Cell>`).join('')}</Row>
      ${bodyRows}
      ${totalRow}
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
  const ws = wb.addWorksheet('Tickets')
  ws.views = [{ state: 'frozen', ySplit: 1 }]

  const headerRow = ws.addRow(COLS.map((c) => c.header))
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }
  })

  for (const r of rows) {
    ws.addRow(
      COLS.map((c) => (c.money ? Number(r[c.key] ?? 0) : safeCell(r[c.key]))),
    )
  }

  const lastDataRow = rows.length + 1
  const totalRowValues = COLS.map((c, idx) => {
    if (c.key === 'status') return 'TOTAL'
    if (c.money) {
      const colLetter = String.fromCharCode(65 + idx)
      return rows.length > 0 ? { formula: `SUM(${colLetter}2:${colLetter}${lastDataRow})` } : 0
    }
    return ''
  })
  const totalRow = ws.addRow(totalRowValues)
  totalRow.font = { bold: true }

  COLS.forEach((c, idx) => {
    const col = ws.getColumn(idx + 1)
    if (c.money) col.numFmt = '#,##0.00'
    col.width = Math.max(c.header.length + 4, 14)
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
