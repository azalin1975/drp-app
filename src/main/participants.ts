import {
  chipTypes, type License, type Lookups, type Participant, type ParticipantInput, type ParticipantQuery, type ParticipantRow
} from '../shared/types'
import { fold, type Store, UserError } from './store'

const orders = {
  nr: 'p.nr',
  name: 'fold(p.lastname) {dir}, fold(p.firstname) {dir}, p.nr',
  city: 'fold(p.city) {dir}, fold(p.lastname), p.nr',
  ucicode: 'p.ucicode {dir}, fold(p.lastname), p.nr'
}

function likeWord(word: string): string {
  // Een eigen % blijft werken als wildcard, net als in DRP 2.
  return `%${fold(word).replace(/[\\_]/g, '\\$&')}%`
}

export class Participants {
  constructor(private store: Store) {}

  /** Elk woord moet voorkomen in naam, woonplaats, UCI-code of transponder. Een getal kan ook een nummer of barcode zijn. */
  search(query: ParticipantQuery): { total: number; items: ParticipantRow[] } {
    const { db } = this.store
    const where: string[] = []
    const params: (string | number)[] = []
    for (const word of query.text.trim().split(/\s+/).filter(Boolean)) {
      const parts = [
        `fold(p.firstname || ' ' || p.middlename || ' ' || p.lastname || ' ' || p.city || ' ' || p.ucicode) LIKE ? ESCAPE '\\'`,
        `p.nr IN (SELECT participant_nr FROM participantchip WHERE code LIKE ? ESCAPE '\\')`
      ]
      params.push(likeWord(word), likeWord(word))
      const n = Number(word)
      if (/^\d+$/.test(word) && Number.isSafeInteger(n)) {
        parts.push(
          'p.nr = ?', 'p.uci_id = ?',
          'p.nr IN (SELECT participant_nr FROM participantlicense WHERE nr = ? OR barcode = ?)',
          'p.nr IN (SELECT participant_nr FROM participantbasiclicense WHERE barcode = ?)'
        )
        params.push(n, n, n, n, n)
      }
      where.push(`(${parts.join(' OR ')})`)
    }
    const filter = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = Number(db.prepare(`SELECT COUNT(*) AS n FROM participant p ${filter}`).get(...params)!.n)
    const order = (orders[query.sort] ?? orders.name).replaceAll('{dir}', query.descending ? 'DESC' : 'ASC')
    const direction = query.sort === 'nr' && query.descending ? ' DESC' : ''
    const items = db
      .prepare(
        `SELECT p.nr, p.firstname, p.middlename, p.lastname, p.city, p.ucicode, l.nr AS licenseNr, l.year AS licenseYear,
          (SELECT group_concat(code, ', ' ORDER BY type, code) FROM participantchip c WHERE c.participant_nr = p.nr AND c.state = 1) AS chips
         FROM participant p LEFT JOIN participantlicense l
           ON l.participant_nr = p.nr AND l.year = (SELECT MAX(year) FROM participantlicense WHERE participant_nr = p.nr)
         ${filter} ORDER BY ${order}${direction} LIMIT ? OFFSET ?`
      )
      .all(...params, query.limit, query.offset) as unknown as ParticipantRow[]
    return { total, items }
  }

  get(nr: number): Participant {
    const { db } = this.store
    const row = db
      .prepare(
        `SELECT p.nr AS originalNr, p.nr, firstname, middlename, lastname, city, ucicode, uci_id AS uciId,
          COALESCE(di.name, '') AS district, COALESCE(de.name, '') AS department
         FROM participant p
         LEFT JOIN participantdistrictlink dil ON dil.participant_nr = p.nr LEFT JOIN district di ON di.nr = dil.district_nr
         LEFT JOIN participantdepartmentlink del ON del.participant_nr = p.nr LEFT JOIN department de ON de.nr = del.department_nr
         WHERE p.nr = ?`
      )
      .get(nr) as unknown as ParticipantInput | undefined
    if (!row) throw new UserError('Deze deelnemer bestaat niet meer.')
    const clubs = db
      .prepare('SELECT c.nr, c.name, l.type FROM participantclublink l JOIN club c ON c.nr = l.club_nr WHERE l.participant_nr = ? ORDER BY l.type, c.name')
      .all(nr)
      .map((c) => ({ nr: Number(c.nr), name: String(c.name), imported: c.type === 0 }))
    return {
      ...row,
      clubs,
      licenses: db.prepare('SELECT nr, year, barcode, description FROM participantlicense WHERE participant_nr = ? ORDER BY year DESC').all(nr) as unknown as License[],
      basicLicenses: db.prepare('SELECT year, barcode FROM participantbasiclicense WHERE participant_nr = ? ORDER BY year DESC').all(nr) as unknown as License[],
      chips: db.prepare('SELECT code, type, state FROM participantchip WHERE participant_nr = ? ORDER BY type, code').all(nr) as unknown as Participant['chips']
    }
  }

  save(input: ParticipantInput): number {
    const { db } = this.store
    const { nr, originalNr } = input
    const firstname = input.firstname.trim()
    const lastname = input.lastname.trim()
    if (!Number.isSafeInteger(nr) || nr < 1 || nr > 2147483647) throw new UserError('Vul een geldig bondslidnummer in.')
    if (!firstname) throw new UserError('Vul een voornaam in.')
    if (!lastname) throw new UserError('Vul een achternaam in.')
    if (input.uciId !== null && (!Number.isSafeInteger(input.uciId) || input.uciId < 1)) {
      throw new UserError('Het UCI-ID mag alleen uit cijfers bestaan.')
    }
    if (nr !== originalNr && db.prepare('SELECT 1 FROM participant WHERE nr = ?').get(nr)) {
      throw new UserError(`Bondslidnummer ${nr} is al in gebruik bij een andere deelnemer.`)
    }
    const values = [firstname, input.middlename.trim(), lastname, input.city.trim(), input.ucicode.trim().toUpperCase(), input.uciId]
    this.store.transaction(() => {
      if (originalNr === undefined) {
        db.prepare('INSERT INTO participant (firstname, middlename, lastname, city, ucicode, uci_id, nr) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...values, nr)
      } else {
        const { changes } = db
          .prepare(
            `UPDATE participant SET firstname = ?, middlename = ?, lastname = ?, city = ?, ucicode = ?, uci_id = ?, nr = ?, modified = datetime('now') WHERE nr = ?`
          )
          .run(...values, nr, originalNr)
        if (!changes) throw new UserError('Deze deelnemer bestaat niet meer.')
        // Transponders hebben geen foreign key, want 0 betekent niet gekoppeld.
        db.prepare('UPDATE participantchip SET participant_nr = ? WHERE participant_nr = ?').run(nr, originalNr)
      }
      this.link('district', nr, input.district)
      this.link('department', nr, input.department)
    })
    return nr
  }

  private link(table: 'district' | 'department', nr: number, name: string): void {
    const { db } = this.store
    db.prepare(`DELETE FROM participant${table}link WHERE participant_nr = ?`).run(nr)
    if (!name.trim()) return
    db.prepare(`INSERT OR IGNORE INTO ${table} (name) VALUES (?)`).run(name.trim())
    db.prepare(`INSERT INTO participant${table}link (participant_nr, ${table}_nr) SELECT ?, nr FROM ${table} WHERE name = ?`).run(nr, name.trim())
  }

  remove(nr: number): void {
    const { db } = this.store
    this.store.transaction(() => {
      // Een huurtransponder is van de organisatie en komt dus weer vrij.
      db.prepare(`UPDATE participantchip SET participant_nr = 0, state = 1 WHERE participant_nr = ? AND type = ${chipTypes.rented}`).run(nr)
      db.prepare('DELETE FROM participantchip WHERE participant_nr = ?').run(nr)
      db.prepare('DELETE FROM participant WHERE nr = ?').run(nr)
    })
  }

  lookups(): Lookups {
    const names = (sql: string) => this.store.db.prepare(sql).all().map((r) => String(r.name))
    return {
      districts: names('SELECT name FROM district ORDER BY name'),
      departments: names('SELECT name FROM department ORDER BY name'),
      clubs: names('SELECT name FROM club ORDER BY name'),
      descriptions: names(`SELECT DISTINCT description AS name FROM participantlicense WHERE description <> '' ORDER BY 1`)
    }
  }

  addClub(nr: number, name: string): void {
    const club = name.trim()
    if (!club) throw new UserError('Vul de naam van de vereniging in.')
    const { db } = this.store
    this.store.transaction(() => {
      db.prepare('INSERT OR IGNORE INTO club (name) VALUES (?)').run(club)
      const { changes } = db
        .prepare('INSERT OR IGNORE INTO participantclublink (participant_nr, club_nr, type) SELECT ?, nr, 1 FROM club WHERE name = ?')
        .run(nr, club)
      if (!changes) throw new UserError('Deze vereniging staat al bij de deelnemer.')
    })
  }

  removeClub(nr: number, clubNr: number): void {
    this.store.db.prepare('DELETE FROM participantclublink WHERE participant_nr = ? AND club_nr = ? AND type > 0').run(nr, clubNr)
  }

  saveLicense(nr: number, license: License): void {
    const { db } = this.store
    const { year, barcode } = license
    const basic = license.nr === undefined
    if (!Number.isSafeInteger(year) || year < 2000 || year > 2100) throw new UserError('Vul een geldig jaar in.')
    if (!Number.isSafeInteger(barcode) || barcode < 1) throw new UserError('Vul een geldige barcode in.')
    if (!basic && (!Number.isSafeInteger(license.nr) || license.nr! < 1)) throw new UserError('Vul een geldig licentienummer in.')
    const table = basic ? 'participantbasiclicense' : 'participantlicense'
    const taken = basic
      ? db.prepare(`SELECT 1 FROM ${table} WHERE participant_nr <> ? AND year = ? AND barcode = ?`).get(nr, year, barcode)
      : db.prepare(`SELECT 1 FROM ${table} WHERE participant_nr <> ? AND year = ? AND (barcode = ? OR nr = ?)`).get(nr, year, barcode, license.nr!)
    if (taken) throw new UserError('Deze licentie staat al bij een andere deelnemer.')
    if (basic) {
      db.prepare('INSERT OR REPLACE INTO participantbasiclicense (barcode, year, participant_nr) VALUES (?, ?, ?)').run(barcode, year, nr)
    } else {
      db.prepare('INSERT OR REPLACE INTO participantlicense (nr, description, barcode, year, participant_nr) VALUES (?, ?, ?, ?, ?)')
        .run(license.nr!, license.description?.trim() ?? '', barcode, year, nr)
    }
  }

  removeLicense(nr: number, license: License): void {
    const table = license.nr === undefined ? 'participantbasiclicense' : 'participantlicense'
    this.store.db.prepare(`DELETE FROM ${table} WHERE participant_nr = ? AND year = ?`).run(nr, license.year)
  }
}
