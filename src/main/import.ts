import { chipTypes, type ImportPreview, type ImportResult, type LastImport } from '../shared/types'
import { decode, parseCsv } from './csv'
import { type Store, UserError } from './store'

const columns2014 = [
  'bondslidnummer', 'voornaam', 'tussenvoegsel', 'achternaam', 'woonplaats', 'licentienummer', 'licentiejaar', 'ucicode',
  'licentie_barcode', 'district', 'afdeling', 'licentieomschrijving', 'verenigingen', 'sponsoren', 'chips', 'basis_barcode'
]
const columns2017 = ['bondslidnummer', 'uci_id', ...columns2014.slice(1)]
const required = ['bondslidnummer', 'voornaam', 'achternaam']
const optional = columns2017.filter((c) => !required.includes(c) && c !== 'sponsoren')

interface Loaded {
  filename: string
  columns: Map<string, number>
  rows: string[][]
}

function capitalize(text: string): string {
  return text.trim().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
}

function wholeNumber(text: string): number {
  const n = /^\s*\d+\s*$/.test(text) ? Number(text) : 0
  return Number.isSafeInteger(n) ? n : 0
}

export class Importer {
  private loaded: Loaded | null = null
  constructor(private store: Store) {}

  last(): LastImport | null {
    return (this.store.db.prepare('SELECT filename, imported FROM importlog ORDER BY nr DESC LIMIT 1').get() ?? null) as LastImport | null
  }

  load(filename: string, bytes: Uint8Array): ImportPreview {
    this.loaded = null
    const rows = parseCsv(decode(bytes))
    if (!rows.length) throw new UserError('Dit bestand is leeg.')
    const head = rows[0].map((c) => c.trim().toLowerCase())
    let names = head
    if (head.includes('bondslidnummer')) rows.shift()
    else if (wholeNumber(rows[0][0]) && head.length === columns2014.length) names = columns2014
    else if (wholeNumber(rows[0][0]) && head.length === columns2017.length) names = columns2017
    const columns = new Map(names.map((name, i) => [name, i]))
    const absent = required.filter((c) => !columns.has(c))
    if (absent.length) throw new UserError(`Dit is geen deelnemerslijst: de kolom ${absent.join(', ')} ontbreekt.`)

    const loaded: Loaded = { filename, columns, rows: [] }
    const known = this.store.db.prepare('SELECT 1 FROM participant WHERE nr = ?')
    const seen = new Set<number>()
    let existing = 0
    for (const row of rows) {
      const nr = wholeNumber(row[columns.get('bondslidnummer')!] ?? '')
      if (nr < 1 || !row[columns.get('achternaam')!]?.trim()) continue
      loaded.rows.push(row)
      if (!seen.has(nr) && known.get(nr)) existing++
      seen.add(nr)
    }
    if (!loaded.rows.length) throw new UserError('Dit bestand bevat geen deelnemers.')
    this.loaded = loaded
    return {
      filename,
      rows: loaded.rows.length,
      skipped: rows.length - loaded.rows.length,
      existing,
      missing: optional.filter((c) => !columns.has(c))
    }
  }

  /** Alles of niets: bij een fout blijft de database zoals die was. */
  run(): ImportResult {
    if (!this.loaded) throw new UserError('Kies eerst een bestand.')
    const { filename, columns, rows } = this.loaded
    const { db } = this.store
    const thisYear = new Date().getFullYear()
    const validYear = (...options: number[]) => options.find((y) => y >= 2000 && y <= thisYear + 1) ?? thisYear
    const count = () => Number(db.prepare('SELECT COUNT(*) AS n FROM participant').get()!.n)
    const has = (name: string) => columns.has(name)

    const before = count()
    const seen = new Set<number>()
    this.store.transaction(() => {
      const participant = db.prepare(
        `INSERT INTO participant (nr, firstname, middlename, lastname, city, ucicode, uci_id) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (nr) DO UPDATE SET firstname = excluded.firstname, middlename = excluded.middlename, lastname = excluded.lastname,
          city = CASE WHEN ${+has('woonplaats')} THEN excluded.city ELSE city END,
          ucicode = CASE WHEN ${+has('ucicode')} THEN excluded.ucicode ELSE ucicode END,
          uci_id = COALESCE(excluded.uci_id, uci_id), modified = datetime('now')`
      )
      const license = db.prepare('INSERT OR REPLACE INTO participantlicense (nr, description, barcode, year, participant_nr) VALUES (?, ?, ?, ?, ?)')
      const basic = db.prepare('INSERT OR REPLACE INTO participantbasiclicense (barcode, year, participant_nr) VALUES (?, ?, ?)')
      const oldChips = db.prepare(
        `DELETE FROM participantchip WHERE participant_nr = ? AND type = ${chipTypes.imported} AND code NOT IN (SELECT value FROM json_each(?))`
      )
      const chip = db.prepare(
        `INSERT INTO participantchip (code, participant_nr, type) VALUES (?, ?, ${chipTypes.imported})
         ON CONFLICT (code, participant_nr) DO UPDATE SET type = ${chipTypes.imported}`
      )
      const oldClubs = db.prepare('DELETE FROM participantclublink WHERE participant_nr = ? AND type = 0')
      const club = db.prepare('INSERT INTO participantclublink (participant_nr, club_nr, type) VALUES (?, ?, 0) ON CONFLICT DO UPDATE SET type = 0')
      const district = db.prepare('INSERT OR REPLACE INTO participantdistrictlink (participant_nr, district_nr) VALUES (?, ?)')
      const department = db.prepare('INSERT OR REPLACE INTO participantdepartmentlink (participant_nr, department_nr) VALUES (?, ?)')
      const lookup = (table: 'club' | 'district' | 'department') => {
        const cache = new Map<string, number>()
        const insert = db.prepare(`INSERT OR IGNORE INTO ${table} (name) VALUES (?)`)
        const find = db.prepare(`SELECT nr FROM ${table} WHERE name = ?`)
        return (name: string) => {
          if (!cache.has(name)) {
            insert.run(name)
            cache.set(name, Number(find.get(name)!.nr))
          }
          return cache.get(name)!
        }
      }
      const clubNr = lookup('club')
      const districtNr = lookup('district')
      const departmentNr = lookup('department')

      for (const row of rows) {
        const cell = (name: string) => row[columns.get(name) ?? -1]?.trim() ?? ''
        const nr = wholeNumber(cell('bondslidnummer'))
        seen.add(nr)
        participant.run(
          nr, capitalize(cell('voornaam')), cell('tussenvoegsel'), capitalize(cell('achternaam')), cell('woonplaats'),
          cell('ucicode').toUpperCase(), wholeNumber(cell('uci_id')) || null
        )
        const licenseNr = wholeNumber(cell('licentienummer'))
        const licenseBarcode = wholeNumber(cell('licentie_barcode'))
        if (licenseNr && licenseBarcode) {
          const year = validYear(wholeNumber(cell('licentiejaar')), Number(String(licenseBarcode).slice(0, 4)))
          license.run(licenseNr, cell('licentieomschrijving'), licenseBarcode, year, nr)
        }
        const basicBarcode = wholeNumber(cell('basis_barcode'))
        if (basicBarcode) basic.run(basicBarcode, validYear(Number(String(basicBarcode).slice(0, 4))), nr)
        if (has('chips')) {
          const codes = cell('chips').replaceAll(' ', '').toUpperCase().split(',').filter(Boolean)
          oldChips.run(nr, JSON.stringify(codes))
          for (const code of codes) chip.run(code, nr)
        }
        if (has('verenigingen')) {
          oldClubs.run(nr)
          for (const name of cell('verenigingen').split(',').map((c) => c.trim()).filter(Boolean)) club.run(nr, clubNr(name))
        }
        if (cell('district')) district.run(nr, districtNr(cell('district')))
        if (cell('afdeling')) department.run(nr, departmentNr(cell('afdeling')))
      }
      db.prepare('INSERT INTO importlog (filename) VALUES (?)').run(filename)
    })
    this.loaded = null
    const added = count() - before
    return { added, updated: seen.size - added, skipped: 0 }
  }
}
