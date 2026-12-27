import { beforeEach, expect, test } from 'vitest'
import { migrate } from '../src/main/schema'
import { makeAlias, Store } from '../src/main/store'

let store: Store
beforeEach(() => {
  store = new Store(':memory:').open()
})
const add = (name: string) => store.saveCompetition({ name, eventdate: '2027-01-10', contributionLimit: 0 })
const names = () => store.listCompetitions().map((c) => `${c.ordering} ${c.name}`)

test('wedstrijden: volgorde wijzigen en opnieuw nummeren na verwijderen', () => {
  const [a, , c] = ['A', 'B', 'C'].map(add)
  store.moveCompetition(c, 'up')
  expect(names()).toEqual(['1 A', '2 C', '3 B'])
  store.moveCompetition(a, 'up')
  expect(names()).toEqual(['1 A', '2 C', '3 B'])
  store.removeCompetition(a)
  expect(names()).toEqual(['1 C', '2 B'])
})

test('wedstrijden: ongeldige invoer wordt geweigerd', () => {
  expect(() => add('  ')).toThrow('titel')
  expect(() => store.saveCompetition({ name: 'A', eventdate: '2027-02-30', contributionLimit: 0 })).toThrow('datum')
  expect(() => store.saveCompetition({ nr: 99, name: 'A', eventdate: '2027-02-01', contributionLimit: 0 })).toThrow('bestaat niet')
})

test('categorieën: alias en dubbele combinatie', () => {
  expect(makeAlias(' Élite / Beloften ')).toBe('elite-beloften')
  const nr = store.saveCategory({ name: 'Nieuwelingen', alias: '' })
  expect(store.listCategories()[0].alias).toBe('nieuwelingen')
  expect(() => store.saveCategory({ name: 'nieuwelingen', alias: 'Nieuwelingen' })).toThrow('bestaat al')
  expect(store.saveCategory({ nr, name: 'Nieuwelingen', alias: 'nwl' })).toBe(nr)
})

test('verwijderen neemt inschrijvingen mee, deelnemers blijven', () => {
  const wedstrijd = add('A')
  const categorie = store.saveCategory({ name: 'Elite', alias: '' })
  store.db.exec(`INSERT INTO participant (nr, firstname, lastname) VALUES (1, 'Test', 'Persoon');
    INSERT INTO subscription (competition_nr, category_nr, participant_nr, ordering) VALUES (${wedstrijd}, ${categorie}, 1, 1)`)
  expect(store.listCompetitions()[0].subscriptions).toBe(1)
  store.removeCategory(categorie)
  expect(store.listCompetitions()[0].subscriptions).toBe(0)
  expect(store.db.prepare('SELECT COUNT(*) AS n FROM participant').get()!.n).toBe(1)
})

test('migreren kan opnieuw en weigert een nieuwere database', () => {
  add('A')
  migrate(store.db)
  expect(names()).toEqual(['1 A'])
  store.db.exec('PRAGMA user_version = 999')
  expect(() => migrate(store.db)).toThrow('nieuwere versie')
})
