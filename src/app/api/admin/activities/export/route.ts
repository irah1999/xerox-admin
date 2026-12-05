import ExcelJS from 'exceljs'
import { NextRequest, NextResponse } from 'next/server'
import { jsonFail, requireAdmin, validDate } from '@/lib/admin-guard'
import { fetchActivities } from '@/lib/activities'
import type { Activity } from '@/features/activity/types'

const HEADERS = [
  'Start Date',
  'End Date',
  'Time',
  'Category',
  'Title',
  'Description',
  'Status',
  'Tag Color',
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

function toExportRow(a: Activity): string[] {
  return [
    a.activity_date,
    a.end_date || a.activity_date,
    a.start_time || '-',
    a.category.charAt(0).toUpperCase() + a.category.slice(1),
    a.title,
    a.description || '-',
    a.is_completed ? 'Completed' : 'Pending',
    a.color.charAt(0).toUpperCase() + a.color.slice(1),
  ]
}

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin()
  if (!ctx) return jsonFail('Unauthenticated.', 401)

  const sp = request.nextUrl.searchParams
  const format = sp.get('format') ?? 'xlsx'
  if (!['xlsx', 'xls', 'csv'].includes(format)) {
    return jsonFail('Invalid format.', 422)
  }

  let rows: Activity[]
  try {
    rows = await fetchActivities(ctx.supabase, sp)
  } catch (e) {
    return jsonFail((e as Error).message, 500)
  }

  await ctx.supabase.from('audit_logs').insert({
    admin_id: ctx.admin.id,
    action: 'export',
    entity: 'activity',
    new_values: {
      format,
      date_from: validDate(sp.get('date_from')),
      date_to: validDate(sp.get('date_to')),
      category: sp.get('category') || null,
      search: sp.get('search') || null,
      count: rows.length,
    },
  })

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const filename = `activity-report-${stamp}.${format}`

  if (format === 'csv') {
    const lines = [HEADERS.map(csvCell).join(',')]
    for (const a of rows) {
      lines.push(toExportRow(a).map((v) => csvCell(safeCell(v))).join(','))
    }
    return new NextResponse('\uFEFF' + lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=UTF-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  }

  if (format === 'xls') {
    const bodyXml = rows
      .map((a) => {
        const vals = toExportRow(a)
        return `<Row>${vals
          .map((v) => `<Cell><Data ss:Type="String">${xmlEscape(safeCell(v))}</Data></Cell>`)
          .join('')}</Row>`
      })
      .join('')

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1F2937" ss:Pattern="Solid"/></Style>
  </Styles>
  <Worksheet ss:Name="Activities">
    <Table>
      <Row>${HEADERS.map((h) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`).join('')}</Row>
      ${bodyXml}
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
  const ws = wb.addWorksheet('Activities')
  ws.views = [{ state: 'frozen', ySplit: 1 }]

  const headerRow = ws.addRow(HEADERS)
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }
  })

  for (const a of rows) {
    ws.addRow(toExportRow(a).map((v) => safeCell(v)))
  }

  const widths = [14, 14, 18, 14, 34, 48, 14, 14]
  HEADERS.forEach((h, idx) => {
    const col = ws.getColumn(idx + 1)
    col.width = Math.max(h.length + 4, widths[idx] ?? 16)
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
