import type { Contribution, ContributionAdd, PremiumRequest, Sponsor, SponsorInput } from '../shared/types'
import { makeAlias, type Store, UserError } from './store'

export interface PremiumPage {
  category: string
  series: number
  sponsors: { name: string; slogan: string }[]
}

const parseSeries = (params: unknown): number[] => (JSON.parse(String(params)) as { series?: number[] }).series ?? []

export class Sponsors {
  constructor(private store: Store) {}

  list(): Sponsor[] {
    return this.store.db
      .prepare(
        `SELECT nr, company_name AS name, company_location AS location, company_slogan AS slogan, contribution_cents AS cents,
          contact_firstname AS firstname, contact_middlename AS middlename, contact_lastname AS lastname,
          contact_address AS address, contact_zipcode AS zipcode, contact_city AS city, contact_phone AS phone
         FROM sponsor ORDER BY fold(company_name), nr`
      )
      .all() as unknown as Sponsor[]
  }

  save(input: SponsorInput): number {
    const name = input.name.trim()
    if (!name) throw new UserError('Vul een bedrijfsnaam in.')
    if (!Number.isSafeInteger(input.cents) || input.cents < 0) throw new UserError('Vul een geldig bedrag in, bijvoorbeeld 250 of 1.250,50.')
    const values = [
      name, input.location.trim(), input.slogan.trim(), input.cents, input.firstname.trim(), input.middlename.trim(),
      input.lastname.trim(), input.address.trim(), input.zipcode.trim(), input.city.trim(), input.phone.trim()
    ]
    const { db } = this.store
    if (input.nr !== undefined) {
      const { changes } = db
        .prepare(
          `UPDATE sponsor SET company_name = ?, company_location = ?, company_slogan = ?, contribution_cents = ?,
            contact_firstname = ?, contact_middlename = ?, contact_lastname = ?, contact_address = ?, contact_zipcode = ?,
            contact_city = ?, contact_phone = ?, modified = datetime('now') WHERE nr = ?`
        )
        .run(...values, input.nr)
      if (!changes) throw new UserError('Deze sponsor bestaat niet meer.')
      return input.nr
    }
    return Number(
      db
        .prepare(
          `INSERT INTO sponsor (company_name, company_location, company_slogan, contribution_cents, contact_firstname,
            contact_middlename, contact_lastname, contact_address, contact_zipcode, contact_city, contact_phone)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(...values).lastInsertRowid
    )
  }

  remove(nrs: number[]): void {
    this.store.db.prepare('DELETE FROM sponsor WHERE nr IN (SELECT value FROM json_each(?))').run(JSON.stringify(nrs))
  }

  contributions(competitionNr: number): Contribution[] {
    return this.store.db
      .prepare(
        `SELECT c.nr, c.category_nr AS categoryNr, c.sponsor_nr AS sponsorNr, s.company_name AS sponsorName,
          s.contribution_cents AS cents, c.params
         FROM contribution c JOIN sponsor s ON s.nr = c.sponsor_nr
         WHERE c.competition_nr = ? ORDER BY fold(s.company_name), s.nr`
      )
      .all(competitionNr)
      .map(({ params, ...row }) => ({ ...row, series: parseSeries(params) }) as unknown as Contribution)
  }

  /** Zonder sponsor of categorie gaat het om allemaal. Bestaande bijdragen blijven zoals ze zijn. */
  addContributions({ competitionNr, categoryNr, sponsorNr }: ContributionAdd): number {
    const { changes } = this.store.db
      .prepare(
        `INSERT INTO contribution (competition_nr, category_nr, sponsor_nr)
         SELECT m.nr, cat.nr, s.nr FROM competition m, category cat, sponsor s
         WHERE m.nr = :competition AND (:category IS NULL OR cat.nr = :category) AND (:sponsor IS NULL OR s.nr = :sponsor)
         ON CONFLICT DO NOTHING`
      )
      .run({ competition: competitionNr, category: categoryNr ?? null, sponsor: sponsorNr ?? null })
    return Number(changes)
  }

  removeContributions(nrs: number[]): void {
    this.store.db.prepare('DELETE FROM contribution WHERE nr IN (SELECT value FROM json_each(?))').run(JSON.stringify(nrs))
  }

  setSeries(nr: number, input: number[]): void {
    const series = [...new Set(input)].sort((a, b) => a - b)
    if (series.some((n) => !Number.isSafeInteger(n) || n < 1)) throw new UserError('Vul series in als hele getallen boven 0, met komma\'s ertussen.')
    this.store.transaction(() => {
      const { db } = this.store
      const row = db
        .prepare(
          `SELECT c.competition_nr AS competition, c.category_nr AS category, m.contribution_limit AS max
           FROM contribution c JOIN competition m ON m.nr = c.competition_nr WHERE c.nr = ?`
        )
        .get(nr)
      if (!row) throw new UserError('Deze bijdrage bestaat niet meer.')
      if (row.max) {
        const count = db.prepare(
          `SELECT COUNT(*) AS n FROM contribution c, json_each(c.params, '$.series') j
           WHERE c.competition_nr = ? AND c.category_nr = ? AND c.nr <> ? AND j.value = ?`
        )
        const full = series.find((n) => Number(count.get(row.competition, row.category, nr, n)!.n) >= Number(row.max))
        if (full) throw new UserError(`Serie ${full} zit vol: het maximum is ${row.max} per categorie.`)
      }
      db.prepare(`UPDATE contribution SET params = ?, modified = datetime('now') WHERE nr = ?`).run(JSON.stringify({ series }), nr)
    })
  }

  /** Per categorie en serie een pagina, met de hoogste bijdrage bovenaan. */
  premiums(request: PremiumRequest): { filename: string; pages: PremiumPage[] } {
    const { db } = this.store
    const competition = db.prepare('SELECT name, eventdate FROM competition WHERE nr = ?').get(request.competitionNr)
    if (!competition) throw new UserError('Deze wedstrijd bestaat niet meer.')
    const rows = db
      .prepare(
        `SELECT cat.nr AS categoryNr, cat.name AS category, j.value AS series, s.company_name AS name, s.company_slogan AS slogan
         FROM contribution c JOIN category cat ON cat.nr = c.category_nr JOIN sponsor s ON s.nr = c.sponsor_nr,
          json_each(c.params, '$.series') j
         WHERE c.competition_nr = :competition AND (:category IS NULL OR c.category_nr = :category)
          AND (:nrs IS NULL OR c.nr IN (SELECT value FROM json_each(:nrs)))
          AND (:series IS NULL OR j.value IN (SELECT value FROM json_each(:series)))
         ORDER BY cat.name, cat.nr, j.value, s.contribution_cents DESC, fold(s.company_name)`
      )
      .all({
        competition: request.competitionNr,
        category: request.categoryNr ?? null,
        nrs: request.contributionNrs ? JSON.stringify(request.contributionNrs) : null,
        series: request.series ? JSON.stringify(request.series) : null
      })
    if (!rows.length) throw new UserError('Er zijn geen premieseries om af te drukken.')
    const pages: PremiumPage[] = []
    let last = ''
    for (const row of rows) {
      let page = pages.at(-1)
      const key = `${row.categoryNr}/${row.series}`
      if (key !== last) {
        last = key
        page = { category: String(row.category), series: Number(row.series), sponsors: [] }
        pages.push(page)
      }
      page!.sponsors.push({ name: String(row.name), slogan: String(row.slogan) })
    }
    const date = String(competition.eventdate).split('-').reverse().join('-')
    const category = request.categoryNr ? pages[0].category : ''
    return { filename: ['premies', String(competition.name), date, category].map(makeAlias).filter(Boolean).join('-'), pages }
  }
}
