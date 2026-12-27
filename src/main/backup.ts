import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { BackupPreview } from '../shared/types'
import { migrate, schemaVersion } from './schema'
import { type Store, UserError } from './store'

const tables = ['competition', 'category', 'participant', 'subscription', 'sponsor', 'contribution', 'participantchip']
const invalid = 'Dit bestand is geen geldige back-up van DRP.'

/** Schrijft alle gegevens naar één los bestand. Een bestaand bestand wordt pas vervangen als de kopie klaar is. */
export function saveBackup(store: Store, path: string): void {
  const temp = `${path}.tmp`
  rmSync(temp, { force: true })
  try {
    store.db.prepare('VACUUM INTO ?').run(temp)
    renameSync(temp, path)
  } catch (error) {
    rmSync(temp, { force: true })
    throw error
  }
}

export function inspectBackup(path: string): Omit<BackupPreview, 'filename' | 'date'> {
  let db: DatabaseSync | undefined
  try {
    db = new DatabaseSync(path, { readOnly: true })
    const version = Number(db.prepare('PRAGMA user_version').get()!.user_version)
    const names = new Set(db.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table'`).all().map((r) => r.name))
    if (version < 1 || !tables.every((t) => names.has(t))) throw new UserError(invalid)
    if (version > schemaVersion) throw new UserError('Deze back-up komt uit een nieuwere versie van DRP. Werk DRP eerst bij.')
    if (db.prepare('PRAGMA quick_check').get()!.quick_check !== 'ok') throw new UserError('Deze back-up is beschadigd.')
    const count = (table: string) => Number(db!.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()!.n)
    return { competitions: count('competition'), participants: count('participant'), sponsors: count('sponsor') }
  } catch (error) {
    throw error instanceof UserError ? error : new UserError(invalid)
  } finally {
    db?.close()
  }
}

/** Vervangt alle gegevens. De huidige gegevens blijven als kopie in de map back-ups staan. */
export function restoreBackup(store: Store, source: string, folder: string): string {
  mkdirSync(folder, { recursive: true })
  // Eerst volledig klaarzetten en bijwerken, zodat een fout de huidige gegevens niet raakt.
  const ready = join(folder, 'herstel.tmp')
  rmSync(ready, { force: true })
  try {
    copyFileSync(source, ready)
    inspectBackup(ready)
    const db = new DatabaseSync(ready)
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
    for (const end of ['', '-wal', '-shm', '-journal']) rmSync(ready + end, { force: true })
  }
}
