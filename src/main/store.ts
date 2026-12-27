import { DatabaseSync } from 'node:sqlite'
import type { Category, CategoryInput, Competition, CompetitionInput } from '../shared/types'
import { migrate } from './schema'

/** Een fout waarvan de tekst rechtstreeks aan de gebruiker getoond mag worden. */
export class UserError extends Error {}

/** Kleine letters zonder accenten, zodat zoeken op "jose" ook "José" vindt. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function makeAlias(text: string): string {
  return fold(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

export class Store {
  readonly db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL')
    migrate(this.db)
    this.db.function('fold', { deterministic: true }, (text) => fold(String(text ?? '')))
  }

  close(): void {
    this.db.close()
  }

  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  listCompetitions(): Competition[] {
    return this.db
      .prepare(
        `SELECT nr, name, eventdate, ordering, contribution_limit AS contributionLimit,
          (SELECT COUNT(*) FROM subscription s WHERE s.competition_nr = c.nr) AS subscriptions
         FROM competition c ORDER BY ordering, nr`
      )
      .all() as unknown as Competition[]
  }

  saveCompetition(input: CompetitionInput): number {
    const name = input.name.trim()
    if (!name) throw new UserError('Vul een titel in voor de wedstrijd.')
    if (!isDate(input.eventdate)) throw new UserError('Kies een geldige datum.')
    if (!Number.isSafeInteger(input.contributionLimit) || input.contributionLimit < 0) {
      throw new UserError('Het maximum aantal sponsoren moet 0 of hoger zijn.')
    }
    if (input.nr !== undefined) {
      const { changes } = this.db
        .prepare(
          `UPDATE competition SET name = ?, eventdate = ?, contribution_limit = ?, modified = datetime('now') WHERE nr = ?`
        )
        .run(name, input.eventdate, input.contributionLimit, input.nr)
      if (!changes) throw new UserError('Deze wedstrijd bestaat niet meer.')
      return input.nr
    }
    const { lastInsertRowid } = this.db
      .prepare(
        `INSERT INTO competition (name, eventdate, contribution_limit, ordering)
         VALUES (?, ?, ?, (SELECT COALESCE(MAX(ordering), 0) + 1 FROM competition))`
      )
      .run(name, input.eventdate, input.contributionLimit)
    return Number(lastInsertRowid)
  }

  removeCompetition(nr: number): void {
    this.transaction(() => {
      this.db.prepare('DELETE FROM competition WHERE nr = ?').run(nr)
      this.renumber(this.listCompetitions().map((c) => c.nr))
    })
  }

  moveCompetition(nr: number, direction: 'up' | 'down'): void {
    this.transaction(() => {
      const order = this.listCompetitions().map((c) => c.nr)
      const from = order.indexOf(nr)
      const to = from + (direction === 'up' ? -1 : 1)
      if (from < 0 || to < 0 || to >= order.length) return
      ;[order[from], order[to]] = [order[to], order[from]]
      this.renumber(order)
    })
  }

  private renumber(order: number[]): void {
    const update = this.db.prepare('UPDATE competition SET ordering = ? WHERE nr = ?')
    order.forEach((nr, index) => update.run(index + 1, nr))
  }

  listCategories(): Category[] {
    return this.db
      .prepare(
        `SELECT nr, name, alias, (SELECT COUNT(*) FROM subscription s WHERE s.category_nr = c.nr) AS subscriptions
         FROM category c ORDER BY name, alias`
      )
      .all() as unknown as Category[]
  }

  saveCategory(input: CategoryInput): number {
    const name = input.name.trim()
    if (!name) throw new UserError('Vul een titel in voor de categorie.')
    const alias = makeAlias(input.alias) || makeAlias(name)
    if (!alias) throw new UserError('Vul een alias in met letters of cijfers.')
    const duplicate = this.db
      .prepare('SELECT nr FROM category WHERE name = ? AND alias = ? AND nr <> ?')
      .get(name, alias, input.nr ?? 0)
    if (duplicate) throw new UserError('Er bestaat al een categorie met deze titel en alias.')
    if (input.nr !== undefined) {
      const { changes } = this.db
        .prepare(`UPDATE category SET name = ?, alias = ?, modified = datetime('now') WHERE nr = ?`)
        .run(name, alias, input.nr)
      if (!changes) throw new UserError('Deze categorie bestaat niet meer.')
      return input.nr
    }
    const { lastInsertRowid } = this.db.prepare('INSERT INTO category (name, alias) VALUES (?, ?)').run(name, alias)
    return Number(lastInsertRowid)
  }

  removeCategory(nr: number): void {
    this.db.prepare('DELETE FROM category WHERE nr = ?').run(nr)
  }
}
