import type { Subscription, SubscriptionInput } from '../shared/types'
import { type Store, UserError } from './store'

export class Subscriptions {
  constructor(private store: Store) {}

  list(competitionNr: number): Subscription[] {
    return this.store.db
      .prepare(
        `SELECT s.nr, s.category_nr AS categoryNr, s.ordering, p.nr AS participantNr, p.city,
          replace(p.firstname || ' ' || p.middlename || ' ' || p.lastname, '  ', ' ') AS name,
          (SELECT barcode FROM participantlicense WHERE participant_nr = p.nr ORDER BY year DESC LIMIT 1) AS licenseBarcode,
          (SELECT barcode FROM participantbasiclicense WHERE participant_nr = p.nr ORDER BY year DESC LIMIT 1) AS basicBarcode,
          (SELECT group_concat(code, ', ' ORDER BY type, code) FROM participantchip WHERE participant_nr = p.nr AND state = 1) AS chips
         FROM subscription s JOIN participant p ON p.nr = s.participant_nr WHERE s.competition_nr = ? ORDER BY s.ordering`
      )
      .all(competitionNr) as unknown as Subscription[]
  }

  /** Eén hoger dan het hoogste rugnummer in de categorie; is die nog leeg, dan in de hele wedstrijd. */
  nextNumber(competitionNr: number, categoryNr: number): number {
    const row = this.store.db
      .prepare(
        `SELECT COALESCE(MAX(CASE WHEN category_nr = ? THEN ordering END), MAX(ordering), 0) + 1 AS n FROM subscription WHERE competition_nr = ?`
      )
      .get(categoryNr, competitionNr)!
    return Number(row.n)
  }

  save(input: SubscriptionInput): number {
    const { db } = this.store
    const { competitionNr, categoryNr, participantNr, ordering } = input
    const nr = input.nr ?? 0
    if (!db.prepare('SELECT 1 FROM competition WHERE nr = ?').get(competitionNr)) throw new UserError('Deze wedstrijd bestaat niet meer.')
    if (!db.prepare('SELECT 1 FROM participant WHERE nr = ?').get(participantNr)) throw new UserError('Kies een deelnemer.')
    if (!db.prepare('SELECT 1 FROM category WHERE nr = ?').get(categoryNr)) throw new UserError('Kies een categorie.')
    if (!Number.isSafeInteger(ordering) || ordering < 1) throw new UserError('Het rugnummer moet hoger zijn dan 0.')
    const other = 'SELECT 1 FROM subscription WHERE competition_nr = ? AND category_nr = ? AND nr <> ?'
    if (db.prepare(`${other} AND participant_nr = ?`).get(competitionNr, categoryNr, nr, participantNr)) {
      throw new UserError('Deze deelnemer is al ingeschreven in deze categorie.')
    }
    if (db.prepare(`${other} AND ordering = ?`).get(competitionNr, categoryNr, nr, ordering)) {
      throw new UserError(`Rugnummer ${ordering} is al bezet in deze categorie.`)
    }
    if (input.nr !== undefined) {
      const { changes } = db
        .prepare('UPDATE subscription SET category_nr = ?, participant_nr = ?, ordering = ? WHERE nr = ? AND competition_nr = ?')
        .run(categoryNr, participantNr, ordering, nr, competitionNr)
      if (!changes) throw new UserError('Deze inschrijving bestaat niet meer.')
      return nr
    }
    return Number(
      db.prepare('INSERT INTO subscription (competition_nr, category_nr, participant_nr, ordering) VALUES (?, ?, ?, ?)')
        .run(competitionNr, categoryNr, participantNr, ordering).lastInsertRowid
    )
  }

  remove(nrs: number[]): void {
    this.store.db.prepare('DELETE FROM subscription WHERE nr IN (SELECT value FROM json_each(?))').run(JSON.stringify(nrs))
  }
}
