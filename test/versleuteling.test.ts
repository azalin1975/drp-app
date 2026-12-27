import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, expect, test, vi } from 'vitest'
import { backupKeyId, inspectBackup, protectBackups, restoreBackup, saveBackup } from '../src/main/backup'
import { fits, protectDatabase, rekey } from '../src/main/cipher'
import { KeyFile, makeKey, parseKey, type SecretStorage } from '../src/main/key'
import { Store } from '../src/main/store'

const key = makeKey()
let folder: string
let path: string
let backups: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'drp-'))
  path = join(folder, 'drp.sqlite')
  backups = join(folder, 'back-ups')
})
const add = (store: Store, name: string) => store.saveCompetition({ name, eventdate: '2027-01-10', contributionLimit: 0 })
const names = (store: Store) => store.listCompetitions().map((c) => c.name)
/** Wat iemand met een hex-editor in de map zou vinden. */
const readable = (text: string, where = folder) =>
  (readdirSync(where, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)))
    .filter((f) => readFileSync(f).includes(text))

/** Maakt een database zoals DRP die tot en met 3.0.0-alpha.8 maakte. */
function oldDatabase(file: string, ...competitions: string[]) {
  new Store(file).open().close()
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL')
  const insert = db.prepare('INSERT INTO competition (name, eventdate, ordering) VALUES (?, ?, 1)')
  for (const name of competitions) insert.run(name, '2027-01-10')
  return db
}

test('herstelsleutel overtypen', () => {
  expect(key.text).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/)
  expect(parseKey(` ${key.text.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l')} `)).toEqual(key)
  expect(makeKey().text).not.toBe(key.text)
  const fixed = makeKey(new Uint8Array(16).fill(7))
  for (let i = 0; i < fixed.text.length; i++) {
    if (fixed.text[i] !== '-') expect(parseKey(fixed.text.slice(0, i) + (fixed.text[i] === 'A' ? 'B' : 'A') + fixed.text.slice(i + 1))).toBeNull()
  }
  for (const wrong of ['', 'geen sleutel', key.text.slice(1), `${key.text}A`]) expect(parseKey(wrong)).toBeNull()
  // Vast voorbeeld: verandert de afleiding, dan zijn bestaande gegevens onleesbaar.
  expect(fixed).toEqual({
    text: '070W-3GE1-R70W-3GE1-R70W-3GE1-R7V1',
    id: 'RF21',
    database: '0277a04299d798cd3498dc904b9cea87143e1d27c6d98a0fb37aaa1b3f7b444e'
  })
})

test('de database is op schijf niet leesbaar, ook niet terwijl DRP draait', () => {
  const store = new Store(path).open(key)
  add(store, 'Geheime Ronde')
  expect(existsSync(`${path}-wal`)).toBe(true)
  expect(readable('Geheime')).toEqual([])
  store.close()
  expect(readable('Geheime')).toEqual([])
  expect(readable('SQLite format 3')).toEqual([])
  expect(fits(path, key)).toBe(true)
  expect(fits(path, makeKey())).toBe(false)
  expect(() => new Store(path).open(makeKey())).toThrow()
  expect(names(new Store(path).open(key))).toEqual(['Geheime Ronde'])
})

test('bestaande gegevens worden versleuteld zonder iets kwijt te raken', () => {
  const db = oldDatabase(path, 'Geheim A')
  // De app is afgebroken: de laatste wijziging staat alleen nog in het WAL-bestand.
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  db.prepare('INSERT INTO competition (name, eventdate, ordering) VALUES (?, ?, 2)').run('Geheim B', '2027-01-11')
  const crashed = mkdtempSync(join(tmpdir(), 'drp-'))
  for (const end of ['', '-wal']) copyFileSync(path + end, join(crashed, `drp.sqlite${end}`))
  db.close()
  expect(readable('Geheim', crashed).length).toBeGreaterThan(0)
  const file = join(crashed, 'drp.sqlite')
  protectDatabase(file, key)
  expect(readdirSync(crashed)).toEqual(['drp.sqlite'])
  expect(readable('Geheim', crashed)).toEqual([])
  const store = new Store(file).open(key)
  expect(names(store)).toEqual(['Geheim A', 'Geheim B'])
  store.close()
  protectDatabase(file, key)
  expect(names(new Store(file).open(key))).toEqual(['Geheim A', 'Geheim B'])
})

test('omzetten gaat na elke onderbreking verder', () => {
  oldDatabase(path, 'Geheim').close()
  const encrypted = join(folder, 'versleuteld')
  copyFileSync(path, encrypted)
  rekey(encrypted, null, key)
  const states: ((at: string) => void)[] = [
    // tijdens het kopiëren
    (at) => { copyFileSync(path, at); writeFileSync(`${at}.nieuw`, readFileSync(path).subarray(0, 5000)) },
    // tussen het hernoemen van de oude en de nieuwe
    (at) => { copyFileSync(path, `${at}.oud`); copyFileSync(encrypted, `${at}.nieuw`) },
    // voor het opruimen van de oude
    (at) => { copyFileSync(encrypted, at); copyFileSync(path, `${at}.oud`) }
  ]
  for (const arrange of states) {
    const where = mkdtempSync(join(tmpdir(), 'drp-'))
    const file = join(where, 'drp.sqlite')
    arrange(file)
    protectDatabase(file, key)
    expect(readdirSync(where)).toEqual(['drp.sqlite'])
    expect(readable('Geheim', where)).toEqual([])
    const store = new Store(file).open(key)
    expect(names(store)).toEqual(['Geheim'])
    store.close()
  }
})

test('back-up maken en terugzetten', () => {
  const live = new Store(path).open(key)
  add(live, 'Oud')
  const file = join(folder, 'kopie.drp')
  saveBackup(live, file)
  saveBackup(live, file)
  expect(readable('Oud')).toEqual([])
  expect(backupKeyId(file)).toBe(key.id)
  expect(inspectBackup(file, key, backups)).toEqual({ encrypted: true, competitions: 1, participants: 0, sponsors: 0 })
  add(live, 'Nieuw')
  const safety = restoreBackup(live, file, key, backups)
  expect(names(live)).toEqual(['Oud'])
  add(live, 'Daarna')
  restoreBackup(live, safety, key, backups)
  expect(names(live)).toEqual(['Oud', 'Nieuw'])
  expect(readdirSync(backups).every((f) => f.endsWith('.drp'))).toBe(true)
  expect(readable('Nieuw')).toEqual([])

  const bad = join(folder, 'fout.drp')
  writeFileSync(bad, 'geen database')
  expect(() => backupKeyId(bad)).toThrow('geen geldige back-up')
  const content = readFileSync(file)
  content.fill(0, 9000, 9100)
  writeFileSync(bad, content)
  expect(() => restoreBackup(live, bad, key, backups)).toThrow('beschadigd')
  writeFileSync(bad, readFileSync(file).subarray(0, 20000))
  expect(() => restoreBackup(live, bad, key, backups)).toThrow('beschadigd')
  live.db.pragma('user_version = 99')
  saveBackup(live, bad)
  live.db.pragma('user_version = 1')
  expect(() => restoreBackup(live, bad, key, backups)).toThrow('nieuwere versie')
  expect(names(live)).toEqual(['Oud', 'Nieuw'])
  live.close()
})

test('een back-up van een andere pc krijgt de sleutel van deze pc', () => {
  const other = makeKey()
  const there = new Store(join(folder, 'andere.sqlite')).open(other)
  add(there, 'Van daar')
  const file = join(folder, 'andere.drp')
  saveBackup(there, file)
  there.close()
  const here = new Store(path).open(key)
  add(here, 'Van hier')
  expect(backupKeyId(file)).toBe(other.id)
  expect(() => restoreBackup(here, file, key, backups)).toThrow('beschadigd')
  expect(names(here)).toEqual(['Van hier'])
  restoreBackup(here, file, parseKey(other.text), backups)
  expect(names(here)).toEqual(['Van daar'])
  here.close()
  expect(fits(path, key)).toBe(true)
})

test('een oude, onversleutelde back-up is nog terug te zetten', () => {
  const file = join(folder, 'oud.drp')
  oldDatabase(file, 'Geheim').close()
  const live = new Store(path).open(key)
  expect(backupKeyId(file)).toBeNull()
  expect(inspectBackup(file, null, backups)).toEqual({ encrypted: false, competitions: 1, participants: 0, sponsors: 0 })
  restoreBackup(live, file, null, backups)
  expect(names(live)).toEqual(['Geheim'])
  live.close()
  // Alleen het bestand van de gebruiker zelf is nog leesbaar; dat raakt DRP niet aan.
  expect(readable('Geheim')).toEqual([file])
})

test('oude kopieën in de map back-ups worden versleuteld', () => {
  mkdirSync(backups)
  oldDatabase(join(backups, 'voor herstel 1.drp'), 'Geheim').close()
  oldDatabase(join(backups, 'voor herstel 2.drp'), 'Geheim').close()
  renameSync(join(backups, 'voor herstel 2.drp'), join(backups, 'voor herstel 2.drp.oud'))
  protectBackups(backups, key)
  protectBackups(backups, key)
  expect(readdirSync(backups).sort()).toEqual(['voor herstel 1.drp', 'voor herstel 2.drp'])
  expect(readable('Geheim')).toEqual([])
  for (const name of readdirSync(backups)) expect(inspectBackup(join(backups, name), key, backups).competitions).toBe(1)
})

test('de sleutel verhuist pas naar de beveiligde opslag als die zich bewezen heeft', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const file = join(folder, 'sleutel.json')
  let works = true
  const storage: SecretStorage = {
    available: async () => works,
    encrypt: async (text) => Buffer.from(text).toString('base64'),
    decrypt: async (sealed) => {
      if (!works) throw new Error('op slot')
      return Buffer.from(sealed, 'base64').toString()
    }
  }
  const load = async () => {
    const keys = new KeyFile(file, storage)
    return { key: await keys.load(), secured: keys.secured, saved: keys.saved }
  }
  expect((await load()).key).toBeNull()
  const first = new KeyFile(file, storage)
  await first.use(key, false)
  expect(readFileSync(file, 'utf8')).toContain(key.text)
  // De opslag blijkt de sleutel niet te hebben onthouden: niets kwijt.
  works = false
  expect(await load()).toEqual({ key, secured: false, saved: false })
  works = true
  expect((await load()).secured).toBe(false)
  first.markSaved()
  expect(await load()).toEqual({ key, secured: true, saved: true })
  expect(readFileSync(file, 'utf8')).not.toContain(key.text)
  expect(await load()).toEqual({ key, secured: true, saved: true })
  // Een sleutelhanger die later dichtblijft, levert geen nieuwe sleutel op.
  works = false
  const before = readFileSync(file, 'utf8')
  expect((await load()).key).toBeNull()
  expect(readFileSync(file, 'utf8')).toBe(before)
})
