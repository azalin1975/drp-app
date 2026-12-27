import { createHash, hkdfSync, randomBytes } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs'

/** De sleutel van één installatie. Uit de herstelsleutel volgt al het andere. */
export interface Key {
  /** De herstelsleutel zoals de gebruiker die ziet: zeven groepjes van vier tekens. */
  text: string
  /** Korte naam om sleutels uit elkaar te houden. Hieruit is de sleutel niet af te leiden. */
  id: string
  /** De sleutel voor SQLCipher, hexadecimaal. */
  database: string
}

// Zonder I, L, O en U, die op papier te veel op andere tekens lijken.
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

function encode(value: bigint, length: number): string {
  let text = ''
  for (let i = 0; i < length; i++, value >>= 5n) text = alphabet[Number(value & 31n)] + text
  return text
}

const number = (bytes: Uint8Array) => BigInt(`0x${Buffer.from(bytes).toString('hex')}`)
const checksum = (secret: Uint8Array) => encode(number(createHash('sha256').update(secret).digest().subarray(0, 2)), 2)

export function makeKey(secret: Uint8Array = randomBytes(16)): Key {
  const derive = (purpose: string, length: number) => new Uint8Array(hkdfSync('sha256', secret, '', purpose, length))
  return {
    text: (encode(number(secret), 26) + checksum(secret)).match(/.{4}/g)!.join('-'),
    id: encode(number(derive('drp naam', 3)), 4),
    database: Buffer.from(derive('drp database', 32)).toString('hex')
  }
}

/** Leest een overgetypte herstelsleutel. Geeft null als er een typfout in zit. */
export function parseKey(text: string): Key | null {
  const typed = text.toUpperCase().replace(/[\s-]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1')
  if (typed.length !== 28 || [...typed].some((c) => !alphabet.includes(c))) return null
  const value = [...typed.slice(0, 26)].reduce((sum, c) => (sum << 5n) | BigInt(alphabet.indexOf(c)), 0n)
  if (value >> 128n) return null
  const secret = Buffer.from(value.toString(16).padStart(32, '0'), 'hex')
  return checksum(secret) === typed.slice(26) ? makeKey(secret) : null
}

/** De beveiligde opslag van Windows of Ubuntu. */
export interface SecretStorage {
  available(): Promise<boolean>
  encrypt(text: string): Promise<string>
  decrypt(sealed: string): Promise<string>
}

interface KeyData {
  /** De sleutel, versleuteld door het systeem. */
  sealed?: string
  /** De leesbare sleutel, zolang niet bewezen is dat het systeem hem na een herstart kan teruggeven. */
  key?: string
  /** Of de gebruiker de herstelsleutel heeft bewaard. */
  saved: boolean
}

/** Bewaart de sleutel van deze installatie in een klein bestand naast de database. */
export class KeyFile {
  key: Key | null = null
  /** Of de sleutel alleen nog in de beveiligde opslag van het systeem staat. */
  secured = false
  private data: KeyData = { saved: false }

  constructor(private path: string, private storage: SecretStorage) {}

  get saved(): boolean {
    return this.data.saved
  }

  /** Haalt de sleutel op. Geeft null als die er niet is of als het systeem hem niet teruggeeft. */
  async load(): Promise<Key | null> {
    this.key = null
    this.secured = false
    try {
      this.data = JSON.parse(readFileSync(this.path, 'utf8')) as KeyData
    } catch {
      return null
    }
    const { sealed, key } = this.data
    if (sealed) {
      try {
        this.key = parseKey(await this.storage.decrypt(sealed))
      } catch (error) {
        console.error('De beveiligde opslag geeft de sleutel niet terug:', error instanceof Error ? error.message : 'onbekende fout')
      }
      if (this.key && (!key || key === this.key.text)) {
        this.secured = true
        // Het systeem heeft de sleutel na een herstart teruggegeven, dus de leesbare kopie kan weg.
        if (key) this.write({ sealed, saved: this.data.saved })
        return this.key
      }
    }
    this.key = key ? parseKey(key) : null
    if (this.key) await this.store(this.key, this.data.saved)
    return this.key
  }

  /** Legt een nieuwe sleutel vast. Een oud sleutelbestand blijft als kopie bestaan. */
  async use(key: Key, saved: boolean): Promise<void> {
    if (existsSync(this.path)) renameSync(this.path, this.path.replace(/\.json$/, '-oud.json'))
    this.secured = false
    await this.store(key, saved)
    this.key = key
  }

  markSaved(): void {
    this.write({ ...this.data, saved: true })
  }

  private async store(key: Key, saved: boolean): Promise<void> {
    let sealed: string | undefined
    try {
      if (await this.storage.available()) sealed = await this.storage.encrypt(key.text)
    } catch (error) {
      console.error('De beveiligde opslag werkt niet:', error instanceof Error ? error.message : 'onbekende fout')
    }
    this.write({ sealed, key: key.text, saved })
  }

  private write(data: KeyData): void {
    const temp = `${this.path}.tmp`
    const file = openSync(temp, 'w', 0o600)
    try {
      writeSync(file, JSON.stringify(data))
      fsyncSync(file)
    } finally {
      closeSync(file)
    }
    renameSync(temp, this.path)
    this.data = data
  }
}
