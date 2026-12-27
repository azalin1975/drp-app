import Database from 'better-sqlite3-multiple-ciphers'
import { closeSync, copyFileSync, existsSync, fstatSync, fsyncSync, openSync, readSync, renameSync, rmSync, writeSync } from 'node:fs'
import type { Key } from './key'

export type Row = Record<string, string | number | null>
/** De databaseverbinding, met rijen als gewone objecten. */
export interface Db extends Omit<Database.Database, 'prepare'> {
  prepare(sql: string): Database.Statement<unknown[], Row>
}

function unlock(db: Db, action: 'key' | 'rekey', key: Key): void {
  // AES-256 in het formaat van SQLCipher 4: elke pagina is versleuteld en tegen wijzigen beveiligd.
  db.pragma(`cipher = 'sqlcipher'`)
  db.pragma('legacy = 4')
  db.pragma(`${action} = "x'${key.database}'"`)
}

export function openDatabase(path: string, key: Key | null, options?: Database.Options): Db {
  const db = new Database(path, options) as Db
  try {
    if (key) unlock(db, 'key', key)
    // Anders kan SQLite bij grote sorteringen onversleutelde hulpbestanden maken.
    db.pragma('temp_store = MEMORY')
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

/** Versleutelt een los databasebestand met een (andere) sleutel. */
export function rekey(path: string, from: Key | null, to: Key): void {
  const db = openDatabase(path, from)
  try {
    // Een journaal op schijf zou de oude, leesbare pagina's bevatten.
    db.pragma('journal_mode = MEMORY')
    unlock(db, 'rekey', to)
  } finally {
    db.close()
  }
}

const plainHeader = 'SQLite format 3\0'
export type FileState = 'missing' | 'plain' | 'encrypted'

export function fileState(path: string): FileState {
  if (!existsSync(path)) return 'missing'
  const file = openSync(path, 'r')
  try {
    if (!fstatSync(file).size) return 'missing'
    const start = Buffer.alloc(plainHeader.length)
    readSync(file, start, 0, start.length, 0)
    return start.toString('latin1') === plainHeader ? 'plain' : 'encrypted'
  } finally {
    closeSync(file)
  }
}

/** Controleert alleen-lezen of de sleutel past, zodat een verkeerde sleutel niets kan beschadigen. */
export function fits(path: string, key: Key): boolean {
  const db = openDatabase(path, key, { readonly: true })
  try {
    db.prepare('SELECT COUNT(*) FROM sqlite_schema').get()
    return true
  } catch (error) {
    if ((error as { code?: string }).code === 'SQLITE_NOTADB') return false
    throw error
  } finally {
    db.close()
  }
}

/** Overschrijft een bestand met leesbare gegevens voordat het wordt verwijderd. */
export function wipe(path: string): void {
  if (!existsSync(path)) return
  const file = openSync(path, 'r+')
  try {
    const zeros = Buffer.alloc(1 << 20)
    const { size } = fstatSync(file)
    for (let at = 0; at < size; at += zeros.length) writeSync(file, zeros, 0, Math.min(zeros.length, size - at), at)
    fsyncSync(file)
  } finally {
    closeSync(file)
  }
  rmSync(path)
}

function counts(db: Db): string {
  const tables = db.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name`).all()
  return JSON.stringify(tables.map(({ name }) => [name, db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get()!.n]))
}

/**
 * Versleutelt de database van een oudere versie van DRP. Het oude bestand verdwijnt pas als de versleutelde kopie
 * gecontroleerd is. Na een onderbreking gaat de volgende start verder zonder gegevens te verliezen.
 */
export function protectDatabase(path: string, key: Key): void {
  const old = `${path}.oud`
  const fresh = `${path}.nieuw`
  if (!existsSync(path) && existsSync(old)) renameSync(old, path)
  wipe(old)
  wipe(fresh)
  if (fileState(path) !== 'plain') return

  const plain = openDatabase(path, null)
  let expected: string
  try {
    // Brengt ook wat nog in het WAL-bestand staat over en ruimt dat bestand op.
    plain.pragma('journal_mode = DELETE')
    expected = counts(plain)
  } finally {
    plain.close()
  }
  copyFileSync(path, fresh)
  rekey(fresh, null, key)
  const check = openDatabase(fresh, key, { readonly: true })
  try {
    if (check.pragma('quick_check', { simple: true }) !== 'ok' || counts(check) !== expected) {
      throw new Error('Het versleutelen van de gegevens is niet gelukt. De gegevens zijn niet gewijzigd.')
    }
  } finally {
    check.close()
  }
  renameSync(path, old)
  renameSync(fresh, path)
  wipe(old)
}
