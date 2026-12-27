import { chipTypes, type Chip, type ChipInput } from '../shared/types'
import { type Store, UserError } from './store'

/** De dummyreeks van DRP: GT-00001 t/m GT-00009, GT-11110 t/m GT-11119, enzovoort. */
export function dummyCode(n: number): string {
  return `GT-${String(Math.floor(n / 10)).repeat(4)}${n % 10}`
}

export class Chips {
  constructor(private store: Store) {}

  list(): Chip[] {
    return this.store.db
      .prepare(
        `SELECT c.code, c.type, c.state, c.participant_nr AS participantNr,
          CASE WHEN p.nr IS NULL THEN NULL ELSE replace(p.firstname || ' ' || p.middlename || ' ' || p.lastname, '  ', ' ') END AS participantName
         FROM participantchip c LEFT JOIN participant p ON p.nr = c.participant_nr
         WHERE c.type <> ${chipTypes.imported} ORDER BY c.code, c.participant_nr`
      )
      .all() as unknown as Chip[]
  }

  nextDummy(): string | null {
    const used = new Set(
      this.store.db.prepare(`SELECT code FROM participantchip WHERE code LIKE 'GT-%'`).all().map((r) => r.code)
    )
    for (let n = 1; n < 99; n++) if (!used.has(dummyCode(n))) return dummyCode(n)
    return null
  }

  add(input: ChipInput): void {
    const { db } = this.store
    const code = input.code.trim().toUpperCase()
    const { type, participantNr } = input
    if (type === chipTypes.dummy ? !/^GT-\d{5}$/.test(code) : !/^[B-Z][A-Z]-\d{5}$/.test(code)) {
      throw new UserError(
        type === chipTypes.dummy
          ? 'Een dummycode bestaat uit GT, een streepje en vijf cijfers.'
          : 'Een transpondercode bestaat uit twee letters, een streepje en vijf cijfers, zoals FG-12345.'
      )
    }
    const shared = type === chipTypes.custom || type === chipTypes.private
    if (!shared && type !== chipTypes.dummy && type !== chipTypes.rented) throw new UserError('Kies een type transponder.')
    const found = db.prepare('SELECT participant_nr AS owner, type FROM participantchip WHERE code = ?').all(code)
    if (found.some((c) => c.owner === participantNr && participantNr > 0)) {
      throw new UserError(`Transponder ${code} staat al bij deze deelnemer.`)
    }
    // Huur en dummy zijn uniek. Overige en eigen transponders mogen bij meerdere deelnemers staan.
    const unique = found.find((c) => c.type === chipTypes.rented || c.type === chipTypes.dummy)
    if (unique) {
      if (type === chipTypes.rented && unique.type === type && unique.owner === 0 && participantNr > 0) {
        db.prepare('UPDATE participantchip SET participant_nr = ?, state = 1 WHERE code = ? AND participant_nr = 0').run(participantNr, code)
        return
      }
      throw new UserError(
        unique.owner ? `Transponder ${code} is al aan een andere deelnemer toegewezen.` : `Transponder ${code} staat al in de lijst.`
      )
    }
    if (found.some((c) => c.owner === participantNr) || (!shared && found.length)) {
      throw new UserError(`Transponder ${code} staat al in de lijst.`)
    }
    db.prepare('INSERT INTO participantchip (code, participant_nr, type) VALUES (?, ?, ?)').run(code, participantNr, type)
  }

  setState(code: string, participantNr: number, active: boolean): void {
    this.store.db
      .prepare(`UPDATE participantchip SET state = ?, modified = datetime('now') WHERE code = ? AND participant_nr = ?`)
      .run(active ? 1 : 0, code, participantNr)
  }

  remove(code: string, participantNr: number): void {
    this.store.db
      .prepare(`DELETE FROM participantchip WHERE code = ? AND participant_nr = ? AND type <> ${chipTypes.imported}`)
      .run(code, participantNr)
  }

  release(code: string): void {
    this.store.db
      .prepare(`UPDATE participantchip SET participant_nr = 0, state = 1 WHERE code = ? AND type = ${chipTypes.rented}`)
      .run(code)
  }

  releaseAll(): number {
    return Number(
      this.store.db
        .prepare(`UPDATE participantchip SET participant_nr = 0, state = 1 WHERE type = ${chipTypes.rented} AND participant_nr <> 0`)
        .run().changes
    )
  }

  removeDummies(): number {
    return Number(this.store.db.prepare(`DELETE FROM participantchip WHERE type = ${chipTypes.dummy}`).run().changes)
  }
}
