import writeExcelFile from 'write-excel-file/node'
import { customColumns, mylapsColumns, type ExportRequest } from '../shared/types'
import { writeCsv } from './csv'
import type { PremiumPage } from './sponsors'
import { makeAlias, type Store, UserError } from './store'

interface Row {
  competition: string
  eventdate: string
  ordering: number
  category: string
  alias: string
  participantNr: number
  firstname: string
  middlename: string
  lastname: string
  city: string
  ucicode: string
  licenseNr: number | null
  licenseBarcode: number | null
  licenseDescription: string | null
  basicBarcode: number | null
  chips: string | null
  club: string | null
}
type Kind = 'title' | 'date' | 'blank' | 'group' | 'head' | 'row'
interface Line {
  kind: Kind
  cells: string[]
}
export interface Sheet {
  title: string
  date: string
  filename: string
  lines: Line[]
  /** Verhouding van de kolombreedtes. */
  widths: number[]
}

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const upperWords = (text: string) => text.replace(/(^|\s)\S/g, (c) => c.toUpperCase())
const str = (value: string | number | null) => (value === null ? '' : String(value))
const fullFirst = (r: Row) => [r.firstname, r.middlename].filter(Boolean).join(' ')

function mylapsCell(column: string, r: Row, field: boolean): string {
  const chips = r.chips?.split(',') ?? []
  switch (column) {
    case 'Barcodescanner': return str(r.licenseBarcode ?? r.basicBarcode)
    case 'No': return str(r.ordering)
    case 'FirstName': return fullFirst(r)
    case 'LastName': return r.lastname
    case 'Class': return field ? upperFirst(r.alias) : upperWords(r.licenseDescription ?? '')
    case 'Transponder1': return chips[0] ?? ''
    case 'Transponder2': return chips[1] ?? ''
    case 'Transponder3': return chips[2] ?? ''
    case 'Additional1': return str(r.participantNr)
    case 'Additional2': return r.city.toUpperCase()
    case 'Additional3': return r.ucicode.toUpperCase()
    case 'Additional4': return str(r.licenseNr)
    case 'Additional6': return r.club ?? ''
    default: return '' // CarRegistration, DriverRegistration, sponsor, event en categorie waren altijd leeg.
  }
}

function customCell(column: string, r: Row, columns: string[]): string {
  switch (column) {
    case 'categorie': return r.category
    case 'bondslidnummer': return str(r.participantNr)
    case 'licentienummer': return str(r.licenseNr)
    case 'barcode': return str(r.licenseBarcode ?? r.basicBarcode)
    case 'licentie_omschrijving': return upperWords(r.licenseDescription ?? '')
    case 'ucicode': return r.ucicode.toUpperCase()
    case 'rugnummer': return str(r.ordering)
    case 'voornaam': return columns.includes('tussenvoegsel') ? r.firstname : fullFirst(r)
    case 'tussenvoegsel': return r.middlename
    case 'achternaam': return r.lastname
    case 'woonplaats': return r.city.toUpperCase()
    case 'vereniging': return r.club ?? ''
    case 'transponders': return r.chips?.replaceAll(',', ', ') ?? ''
    default: return ''
  }
}

export function buildSheet(store: Store, request: ExportRequest): Sheet {
  const where = ['s.competition_nr = ?']
  const params: (number | string)[] = [request.competitionNr]
  if (request.categoryNr !== undefined) {
    where.push('s.category_nr = ?')
    params.push(request.categoryNr)
  }
  if (request.subscriptionNrs) {
    where.push('s.nr IN (SELECT value FROM json_each(?))')
    params.push(JSON.stringify(request.subscriptionNrs))
  }
  const rows = store.db
    .prepare(
      `SELECT co.name AS competition, co.eventdate, s.ordering, ca.name AS category, ca.alias, p.nr AS participantNr,
        p.firstname, p.middlename, p.lastname, p.city, p.ucicode,
        l.nr AS licenseNr, l.barcode AS licenseBarcode, l.description AS licenseDescription,
        (SELECT barcode FROM participantbasiclicense WHERE participant_nr = p.nr ORDER BY year DESC LIMIT 1) AS basicBarcode,
        (SELECT group_concat(code, ',' ORDER BY type, code) FROM participantchip WHERE participant_nr = p.nr AND state = 1) AS chips,
        (SELECT c.name FROM participantclublink cl JOIN club c ON c.nr = cl.club_nr WHERE cl.participant_nr = p.nr ORDER BY cl.type, c.name LIMIT 1) AS club
       FROM subscription s JOIN competition co ON co.nr = s.competition_nr JOIN category ca ON ca.nr = s.category_nr
       JOIN participant p ON p.nr = s.participant_nr
       LEFT JOIN participantlicense l ON l.participant_nr = p.nr AND l.year = (SELECT MAX(year) FROM participantlicense WHERE participant_nr = p.nr)
       WHERE ${where.join(' AND ')} ORDER BY ca.name, ca.nr, s.ordering`
    )
    .all(...params) as unknown as Row[]
  if (!rows.length) throw new UserError('Er zijn geen inschrijvingen om te exporteren.')

  const { competition: title, eventdate } = rows[0]
  const date = eventdate.split('-').reverse().join('-')
  const parts = [title, date, request.categoryNr !== undefined ? rows[0].category : '', request.suffix]
  const filename = parts.map(makeAlias).filter(Boolean).join('-')

  if (request.layout === 'simple') {
    const lines: Line[] = [{ kind: 'title', cells: [title] }, { kind: 'date', cells: [date] }]
    let category = ''
    for (const r of rows) {
      if (r.alias + r.category !== category) {
        category = r.alias + r.category
        lines.push({ kind: 'blank', cells: [] }, { kind: 'group', cells: [r.category] })
      }
      const cells = [str(r.ordering), `${fullFirst(r)} ${r.lastname}`, r.city.toUpperCase(), r.chips?.replaceAll(',', ', ') ?? '']
      lines.push({ kind: 'row', cells })
    }
    return { title, date, filename, lines, widths: [8, 35, 27, 30] }
  }

  const custom = request.layout === 'custom'
  const all = custom ? customColumns : mylapsColumns
  const columns = request.columns ? all.filter((c) => request.columns!.includes(c)) : all
  if (!columns.length) throw new UserError('Kies minstens één kolom.')
  const lines: Line[] = [{ kind: 'head', cells: columns }]
  for (const r of rows) {
    const cells = columns.map((c) => (custom ? customCell(c, r, columns) : mylapsCell(c, r, request.layout === 'mylapsField')))
    lines.push({ kind: 'row', cells })
  }
  const widths = columns.map((_, i) => Math.min(40, Math.max(6, ...lines.map((l) => l.cells[i].length + 2))))
  return { title, date, filename, lines, widths }
}

export function toCsv(sheet: Sheet): Buffer {
  return writeCsv(sheet.lines.map((l) => l.cells))
}

export async function toExcel(sheet: Sheet): Promise<Buffer> {
  const style = { title: { fontSize: 14, fontWeight: 'bold' }, date: { fontStyle: 'italic' }, group: { fontWeight: 'bold' }, head: { fontWeight: 'bold' }, blank: {}, row: {} } as const
  const data = sheet.lines.map((l) => l.cells.map((value) => ({ value, type: String, fontFamily: 'Arial', ...style[l.kind] })))
  return writeExcelFile(data as never, {
    sheet: 'Deelnemerslijst', orientation: sheet.widths.length > 6 ? 'landscape' : undefined, fontFamily: 'Arial', fontSize: 10, columns: sheet.widths.map((width) => ({ width }))
  } as never).toBuffer() as Promise<Buffer>
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

/** De premielijst. Een regeleinde of een getypte \\n wordt een nieuwe regel, net als in DRP 2. */
export function premiumHtml(pages: PremiumPage[]): string {
  const text = (value: string) => escape(value).replace(/\\n|\r?\n/g, '<br>')
  const page = (p: PremiumPage) =>
    `<table><colgroup><col style="width:60mm"><col></colgroup><thead><tr><th colspan="2">${escape(p.category)} - Premie serie ${p.series}</th></tr></thead><tbody>${p.sponsors
      .map((s) => `<tr><td>${text(s.name)}</td><td>${text(s.slogan)}</td></tr>`).join('')}</tbody></table>`
  return `<!doctype html><html lang="nl"><meta charset="utf-8"><title>Premielijst</title><style>
    body{margin:0;font:bold 12pt/1.45 Arial,sans-serif;-webkit-print-color-adjust:exact}
    table{width:100%;border-collapse:collapse;table-layout:fixed}table+table{break-before:page}
    th{font-size:18pt;text-align:left;color:#fff;background:#505050;padding:2mm 3mm;overflow-wrap:anywhere}
    td{vertical-align:top;padding:1.6mm 3mm;overflow-wrap:anywhere}
    tr{break-inside:avoid}tbody tr:nth-child(even){background:#dcdcdc}</style>${pages.map(page).join('')}</html>`
}

/** Het vel met de herstelsleutel, om af te drukken en te bewaren. */
export function keyHtml(id: string, key: string): string {
  return `<!doctype html><html lang="nl"><meta charset="utf-8"><title>Herstelsleutel ${escape(id)}</title><style>
    body{margin:0;font:12pt/1.5 Arial,sans-serif}h1{font-size:20pt;margin:0 0 6mm}h2{font-size:13pt;margin:8mm 0 2mm}
    .key{font:bold 17pt/1.5 'Courier New',monospace;border:1pt solid #000;padding:5mm;text-align:center;white-space:nowrap}
    p{margin:0 0 3mm}li{margin-bottom:1.5mm}</style>
    <h1>DRP herstelsleutel ${escape(id)}</h1>
    <p>Met deze sleutel open je de back-ups en de gegevens van één pc waarop DRP staat.</p>
    <p class="key">${escape(key)}</p>
    <h2>Een back-up op een andere pc openen</h2>
    <ol><li>Open DRP en klik op Over DRP.</li><li>Klik bij Back-up op Terugzetten en kies het bestand.</li>
    <li>Vul de herstelsleutel in en klik op Openen.</li></ol>
    <h2>Veilig bewaren</h2>
    <ul><li>Bewaar dit vel op een andere plaats dan de back-ups. Wie allebei heeft, kan de persoonsgegevens lezen.</li>
    <li>Er is geen kopie van de sleutel op internet. Raakt hij kwijt en gaat de pc stuk, dan zijn de back-ups niet meer te openen.</li>
    <li>In plaats van de cijfers 0 en 1 mag je ook de letters O, I en L typen. De letter U komt niet voor.</li></ul></html>`
}

export function toHtml(sheet: Sheet): string {
  const total = sheet.widths.reduce((a, b) => a + b, 0)
  const row = (l: Line, tag = 'td') => `<tr>${l.cells.map((c) => `<${tag}>${escape(c)}</${tag}>`).join('')}</tr>`
  const cols = sheet.widths.map((w) => `<col style="width:${((w / total) * 100).toFixed(2)}%">`).join('')
  const head = sheet.lines.filter((l) => l.kind === 'head').map((l) => row(l, 'th')).join('')
  const groups: string[] = ['']
  for (const l of sheet.lines) {
    if (l.kind === 'group') groups.push(`<tr class="group"><th colspan="${sheet.widths.length}">${escape(l.cells[0])}</th></tr>`)
    else if (l.kind === 'row') groups[groups.length - 1] += row(l)
  }
  // Veel kolommen passen alleen leesbaar in een kleinere letter.
  const size = sheet.widths.length > 12 ? 5.5 : sheet.widths.length > 6 ? 7 : 9
  return `<!doctype html><html lang="nl"><meta charset="utf-8"><title>${escape(sheet.title)}</title><style>
    body{font:${size}pt Arial,sans-serif;margin:0;color:#000}h1{font-size:15pt;margin:0}p{font-size:10pt;margin:2pt 0 10pt}
    table{width:100%;table-layout:fixed;border-collapse:collapse}th,td{text-align:left;padding:2.5pt 3pt;overflow-wrap:anywhere;vertical-align:top}
    thead th{border-bottom:1pt solid #000}tr{break-inside:avoid}.group{break-after:avoid}.group th{font-size:11pt;padding-top:10pt;border-bottom:1pt solid #000}
    td{border-bottom:.4pt solid #bbb}</style><h1>${escape(sheet.title)}</h1><p>${escape(sheet.date)}</p>
    <table><colgroup>${cols}</colgroup><thead>${head}</thead>${groups.map((g) => `<tbody>${g}</tbody>`).join('')}</table></html>`
}
