import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import type { BackupPreview } from '../shared/types'
import { type Db, fileState, openDatabase, rekey, wipe } from './cipher'
import type { Key } from './key'
import { migrate, schemaVersion } from './schema'
import { type Store, UserError } from './store'

const tables = ['competition', 'category', 'participant', 'subscription', 'sponsor', 'contribution', 'participantchip']
const invalid = 'Dit bestand is geen geldige back-up van DRP.'

// Een back-up is een versleutelde database met één regel ervoor. Daarin staat de naam van de sleutel, niet de sleutel zelf.
const header = (id: string) => `DRP-BACKUP 2 ${id}\n`
const headerSize = header('0000').length

/** Zet de kopregel voor een versleutelde database en geeft het bestand pas daarna zijn definitieve naam. */
function finish(temp: string, path: string, key: Key): void {
  const content = Buffer.concat([Buffer.from(header(key.id)), readFileSync(temp)])
  writeFileSynced(temp, content)
  renameSync(temp, path)
}

/** Schrijft alle gegevens versleuteld naar één los bestand. Een bestaand bestand wordt pas vervangen als de kopie klaar is. */
export function saveBackup(store: Store, path: string): void {
  const temp = `${path}.tmp`
  rmSync(temp, { force: true })
  try {
    // VACUUM INTO gebruikt dezelfde sleutel als de database zelf.
    store.db.prepare('VACUUM INTO ?').run(temp)
    finish(temp, path, store.key!)
  } catch (error) {
    rmSync(temp, { force: true })
    throw error
  }
}

/** De naam van de sleutel waarmee een back-up is gemaakt, of null als de back-up nog onversleuteld is. */
export function backupKeyId(path: string): string | null {
  if (fileState(path) === 'plain') return null
  const id = /^DRP-BACKUP 2 ([0-9A-Z]{4})\n/.exec(readFileSync(path).subarray(0, headerSize).toString('latin1'))?.[1]
  if (!id) throw new UserError(invalid)
  return id
}

/** Zet een back-up klaar als los databasebestand. */
function unpack(source: string, target: string): void {
  if (backupKeyId(source) === null) copyFileSync(source, target)
  else writeFileSynced(target, readFileSync(source).subarray(headerSize))
}

/** Wacht tot alles echt op de schijf staat; een usb-stick wordt vaak meteen uit de pc gehaald. */
function writeFileSynced(path: string, content: Uint8Array): void {
  const file = openSync(path, 'w')
  try {
    for (let at = 0; at < content.length; ) at += writeSync(file, content, at)
    fsyncSync(file)
  } finally {
    closeSync(file)
  }
}

function clean(path: string): void {
  // Van een oude back-up is dit een leesbare kopie.
  if (fileState(path) === 'plain') wipe(path)
  for (const end of ['', '-wal', '-shm', '-journal']) rmSync(path + end, { force: true })
}

function check(path: string, key: Key | null): Omit<BackupPreview, 'filename' | 'date'> {
  let db: Db | undefined
  try {
    db = openDatabase(path, key, { readonly: true })
    const version = Number(db.pragma('user_version', { simple: true }))
    const names = new Set(db.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table'`).all().map((r) => r.name))
    if (version < 1 || !tables.every((t) => names.has(t))) throw new UserError(invalid)
    if (version > schemaVersion) throw new UserError('Deze back-up komt uit een nieuwere versie van DRP. Werk DRP eerst bij.')
    if (db.pragma('quick_check', { simple: true }) !== 'ok') throw new UserError('Deze back-up is beschadigd.')
    const count = (table: string) => Number(db!.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()!.n)
    return { encrypted: key !== null, competitions: count('competition'), participants: count('participant'), sponsors: count('sponsor') }
  } catch (error) {
    throw error instanceof UserError ? error : new UserError(key ? 'Deze back-up is beschadigd.' : invalid)
  } finally {
    db?.close()
  }
}

/** Bekijkt een back-up. `key` is de sleutel waarmee hij is gemaakt, of null als hij onversleuteld is. */
export function inspectBackup(source: string, key: Key | null, folder: string): Omit<BackupPreview, 'filename' | 'date'> {
  mkdirSync(folder, { recursive: true })
  const ready = join(folder, 'herstel.tmp')
  clean(ready)
  try {
    unpack(source, ready)
    return check(ready, key)
  } finally {
    clean(ready)
  }
}

/**
 * Vervangt alle gegevens en versleutelt ze met de sleutel van deze installatie. De huidige gegevens blijven als kopie
 * in de map back-ups staan.
 */
export function restoreBackup(store: Store, source: string, key: Key | null, folder: string): string {
  mkdirSync(folder, { recursive: true })
  // Eerst volledig klaarzetten en bijwerken, zodat een fout de huidige gegevens niet raakt.
  const ready = join(folder, 'herstel.tmp')
  clean(ready)
  try {
    unpack(source, ready)
    check(ready, key)
    rekey(ready, key, store.key!)
    const db = openDatabase(ready, store.key)
    try {
      migrate(db)
    } finally {
      db.close()
    }
    const now = new Date()
    const stamp = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '')
    let safety = join(folder, `voor herstel ${stamp}.drp`)
    for (let i = 2; existsSync(safety); i++) safety = join(folder, `voor herstel ${stamp} (${i}).drp`)
    saveBackup(store, safety)
    store.replaceFile(ready)
    return safety
  } finally {
    clean(ready)
  }
}

/** Versleutelt de kopieën die een oudere versie van DRP onversleuteld in de map back-ups heeft gezet. */
export function protectBackups(folder: string, key: Key): void {
  if (!existsSync(folder)) return
  clean(join(folder, 'herstel.tmp'))
  for (const name of readdirSync(folder)) {
    const path = join(folder, name)
    // Resten van een onderbroken vorige keer.
    if (name.endsWith('.nieuw')) clean(path)
    if (name.endsWith('.oud')) {
      if (existsSync(path.slice(0, -4))) wipe(path)
      else renameSync(path, path.slice(0, -4))
    }
  }
  for (const name of readdirSync(folder)) {
    const path = join(folder, name)
    if (!name.endsWith('.drp') || fileState(path) !== 'plain') continue
    const fresh = `${path}.nieuw`
    try {
      copyFileSync(path, fresh)
      rekey(fresh, null, key)
      check(fresh, key)
      renameSync(path, `${path}.oud`)
      finish(fresh, path, key)
      wipe(`${path}.oud`)
    } catch (error) {
      // Een beschadigde oude kopie mag het starten niet tegenhouden.
      console.error('Een oude kopie is niet versleuteld:', error)
      clean(fresh)
    }
  }
}
