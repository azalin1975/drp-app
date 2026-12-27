import { renameSync, rmSync } from 'node:fs'
import type { Category, CategoryInput, Competition, CompetitionInput } from '../shared/types'
import { type Db, openDatabase } from './cipher'
import type { Key } from './key'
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
  db!: Db
  key: Key | null = null

  constructor(private path: string) {}

  /** Opent de database. Alleen tests laten de sleutel weg. */
  open(key: Key | null = null): this {
    const db = openDatabase(this.path, key)
    try {
      db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL')
      migrate(db)
    } catch (error) {
      db.close()
      throw error
    }
    db.function('fold', { deterministic: true }, (text) => fold(String(text ?? '')))
    this.db = db
    this.key = key
    return this
  }

  /** Vervangt het databasebestand door een vooraf gecontroleerd bestand op dezelfde schijf. */
  replaceFile(source: string): void {
    this.db.close()
    try {
      // Resten van de oude database mogen niet bij het nieuwe bestand terechtkomen.
      for (const end of ['-wal', '-shm']) rmSync(this.path + end, { force: true })
      renameSync(source, this.path)
    } finally {
      this.open(this.key)
    }
  }

  close(): void {
    this.db?.close()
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
          (SELECT COUNT(*) FROM subscription s WHERE s.competition_nr = c.nr) AS subscriptions,
          (SELECT COUNT(DISTINCT sponsor_nr) FROM contribution b WHERE b.competition_nr = c.nr) AS sponsors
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
      const nr = input.nr
      return this.transaction(() => {
        const { changes } = this.db
          .prepare(
            `UPDATE competition SET name = ?, eventdate = ?, contribution_limit = ?, modified = datetime('now') WHERE nr = ?`
          )
          .run(name, input.eventdate, input.contributionLimit, nr)
        if (!changes) throw new UserError('Deze wedstrijd bestaat niet meer.')
        if (input.contributionLimit) this.trimSeries(nr, input.contributionLimit)
        return nr
      })
    }
    const { lastInsertRowid } = this.db
      .prepare(
        `INSERT INTO competition (name, eventdate, contribution_limit, ordering)
         VALUES (?, ?, ?, (SELECT COALESCE(MAX(ordering), 0) + 1 FROM competition))`
      )
      .run(name, input.eventdate, input.contributionLimit)
    return Number(lastInsertRowid)
  }

  /** Haalt series met te veel sponsoren terug tot het maximum. Wie er het langst in staat, blijft staan. */
  private trimSeries(competitionNr: number, max: number): void {
    const used = new Map<string, number>()
    const update = this.db.prepare('UPDATE contribution SET params = ? WHERE nr = ?')
    for (const row of this.db
      .prepare('SELECT nr, category_nr, params FROM contribution WHERE competition_nr = ? ORDER BY modified, nr')
      .all(competitionNr)) {
      const series = (JSON.parse(String(row.params)) as { series?: number[] }).series ?? []
      const kept = series.filter((serie) => {
        const key = `${row.category_nr}/${serie}`
        const count = (used.get(key) ?? 0) + 1
        used.set(key, count)
        return count <= max
      })
      if (kept.length < series.length) update.run(JSON.stringify({ series: kept }), row.nr)
    }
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
