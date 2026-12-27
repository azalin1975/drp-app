import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, expect, test } from 'vitest'
import { inspectBackup, restoreBackup, saveBackup } from '../src/main/backup'
import { premiumHtml } from '../src/main/export'
import { Sponsors } from '../src/main/sponsors'
import { Store } from '../src/main/store'
import { formatEuro, parseEuro } from '../src/shared/money'

const blank = { location: '', slogan: '', firstname: '', middlename: '', lastname: '', address: '', zipcode: '', city: '', phone: '' }
let store: Store
let sponsors: Sponsors
beforeEach(() => {
  store = new Store(':memory:')
  sponsors = new Sponsors(store)
})
function race(contributionLimit = 0) {
  const competitionNr = store.saveCompetition({ name: 'Ronde Één', eventdate: '2027-01-10', contributionLimit })
  const elite = store.saveCategory({ name: 'Elite', alias: '' })
  const dames = store.saveCategory({ name: 'Dames', alias: '' })
  const [a, b, c] = [['Bakker', 5000], ['Fietsen\\nPlus', 20000], ['Café <Zon>', 5000]].map(([name, cents]) =>
    sponsors.save({ ...blank, name: String(name), cents: Number(cents), slogan: 'Regel 1\nRegel 2' })
  )
  return { competitionNr, elite, dames, a, b, c }
}
const nrOf = (competitionNr: number, categoryNr: number, sponsorNr: number) =>
  sponsors.contributions(competitionNr).find((c) => c.categoryNr === categoryNr && c.sponsorNr === sponsorNr)!.nr

test('bedragen lezen en tonen', () => {
  expect(['1.250,50', '€ 75', '12,5', '1.000', '3.50', ''].map(parseEuro)).toEqual([125050, 7500, 1250, 100000, 350, 0])
  for (const wrong of ['tien', '-5', '1.25,00', '1,234']) expect(parseEuro(wrong)).toBeNaN()
  expect(formatEuro(125050)).toBe('1.250,50')
})

test('sponsor opslaan, met alle adresvelden apart', () => {
  const input = { name: ' Bakker ', location: 'Dorp', slogan: '', cents: 100, firstname: 'A', middlename: '', lastname: 'B', address: 'Weg 1', zipcode: '1234 AB', city: 'Stad', phone: '010' }
  const nr = sponsors.save(input)
  expect(sponsors.list()).toEqual([{ ...input, name: 'Bakker', nr }])
  sponsors.save({ ...input, nr, cents: 200 })
  expect(sponsors.list()[0].cents).toBe(200)
  expect(() => sponsors.save({ ...input, name: ' ' })).toThrow('bedrijfsnaam')
  expect(() => sponsors.save({ ...input, cents: NaN })).toThrow('geldig bedrag')
  sponsors.remove([nr])
  expect(sponsors.list()).toEqual([])
})

test('bijdragen toevoegen en het maximum per serie', () => {
  const r = race(1)
  expect(sponsors.addContributions({ competitionNr: r.competitionNr, categoryNr: r.elite, sponsorNr: r.a })).toBe(1)
  expect(sponsors.addContributions({ competitionNr: r.competitionNr })).toBe(5)
  expect(sponsors.addContributions({ competitionNr: r.competitionNr })).toBe(0)
  const first = nrOf(r.competitionNr, r.elite, r.a)
  sponsors.setSeries(first, [10, 2, 2])
  expect(sponsors.contributions(r.competitionNr).find((c) => c.nr === first)!.series).toEqual([2, 10])
  expect(() => sponsors.setSeries(nrOf(r.competitionNr, r.elite, r.b), [2])).toThrow('Serie 2 zit vol')
  sponsors.setSeries(nrOf(r.competitionNr, r.dames, r.b), [2])
  sponsors.setSeries(first, [2, 3])
  expect(() => sponsors.setSeries(first, [0])).toThrow('hele getallen')
  expect(store.listCompetitions()[0].sponsors).toBe(3)
  sponsors.removeContributions([first])
  expect(sponsors.contributions(r.competitionNr)).toHaveLength(5)
})

test('een lager maximum laat de oudste sponsoren staan', () => {
  const r = race()
  sponsors.addContributions({ competitionNr: r.competitionNr, categoryNr: r.elite })
  const nrs = [r.a, r.b, r.c].map((s) => nrOf(r.competitionNr, r.elite, s))
  for (const nr of nrs) sponsors.setSeries(nr, [1, nr])
  nrs.forEach((nr, i) => store.db.prepare('UPDATE contribution SET modified = ? WHERE nr = ?').run(`2027-01-0${3 - i} 10:00:00`, nr))
  store.saveCompetition({ nr: r.competitionNr, name: 'Ronde', eventdate: '2027-01-10', contributionLimit: 2 })
  const series = new Map(sponsors.contributions(r.competitionNr).map((c) => [c.nr, c.series]))
  expect(nrs.map((nr) => series.get(nr)!.includes(1))).toEqual([false, true, true])
  expect(nrs.every((nr) => series.get(nr)!.includes(nr) || nr === 1)).toBe(true)
})

test('premielijst: pagina per categorie en serie, hoogste bedrag eerst', () => {
  const r = race()
  expect(() => sponsors.premiums({ competitionNr: r.competitionNr })).toThrow('geen premieseries')
  sponsors.addContributions({ competitionNr: r.competitionNr })
  for (const s of [r.a, r.b, r.c]) sponsors.setSeries(nrOf(r.competitionNr, r.elite, s), [2, 10])
  sponsors.setSeries(nrOf(r.competitionNr, r.dames, r.a), [2])
  const { filename, pages } = sponsors.premiums({ competitionNr: r.competitionNr })
  expect(filename).toBe('premies-ronde-een-10-01-2027')
  expect(pages.map((p) => `${p.category} ${p.series}`)).toEqual(['Dames 2', 'Elite 2', 'Elite 10'])
  expect(pages[1].sponsors.map((s) => s.name)).toEqual(['Fietsen\\nPlus', 'Bakker', 'Café <Zon>'])
  const html = premiumHtml(pages)
  expect(html).toContain('Fietsen<br>Plus')
  expect(html).toContain('Regel 1<br>Regel 2')
  expect(html).toContain('Café &#60;Zon&#62;')
  const some = sponsors.premiums({ competitionNr: r.competitionNr, categoryNr: r.elite, series: [10] })
  expect(some.filename).toBe('premies-ronde-een-10-01-2027-elite')
  expect(some.pages).toHaveLength(1)
})

test('back-up maken en terugzetten', () => {
  const folder = mkdtempSync(join(tmpdir(), 'drp-'))
  const live = new Store(join(folder, 'drp.sqlite'))
  const add = (name: string) => live.saveCompetition({ name, eventdate: '2027-01-10', contributionLimit: 0 })
  const names = () => live.listCompetitions().map((c) => c.name)
  add('Oud')
  const file = join(folder, 'kopie.drp')
  saveBackup(live, file)
  saveBackup(live, file)
  expect(inspectBackup(file)).toEqual({ competitions: 1, participants: 0, sponsors: 0 })
  add('Nieuw')
  const safety = restoreBackup(live, file, join(folder, 'back-ups'))
  expect(names()).toEqual(['Oud'])
  add('Daarna')
  restoreBackup(live, safety, join(folder, 'back-ups'))
  expect(names()).toEqual(['Oud', 'Nieuw'])
  expect(readdirSync(join(folder, 'back-ups')).every((f) => f.endsWith('.drp'))).toBe(true)

  const bad = join(folder, 'fout.drp')
  writeFileSync(bad, 'geen database')
  expect(() => restoreBackup(live, bad, join(folder, 'back-ups'))).toThrow('geen geldige back-up')
  const newer = new DatabaseSync(file)
  newer.exec('PRAGMA user_version = 99')
  newer.close()
  expect(() => restoreBackup(live, file, join(folder, 'back-ups'))).toThrow('nieuwere versie')
  expect(names()).toEqual(['Oud', 'Nieuw'])
  live.close()
})
