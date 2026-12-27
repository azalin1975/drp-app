import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
// Als tekst in de app gebouwd: anders haalt de bibliotheek dit bestand van internet.
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url&inline'
import { isCertain, isLikely, readBlurred } from './blurred'

const binary = atob(wasm.slice(wasm.indexOf(',') + 1))
prepareZXingModule({ overrides: { wasmBinary: Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer } })

const enough = 3
const memory = 2000

/**
 * Leest beeld na beeld en geeft de code zodra die zeker genoeg is. Licenties worden ook uit bewogen en onscherpe beelden
 * gelezen; andere codes alleen uit scherpe. Beelden zonder code ertussen maken niet uit.
 */
export function createReader(): (image: ImageData) => Promise<string> {
  let votes: { code: string; weight: number; time: number }[] = []
  return async (image) => {
    const vote = (code: string, weight: number) => {
      const now = performance.now()
      votes = [...votes.filter((v) => now - v.time < memory), { code, weight, time: now }]
      return votes.reduce((sum, v) => sum + (v.code === code ? v.weight : 0), 0) >= enough ? code : ''
    }
    const license = readBlurred(image)
    if (license && isLikely(license)) return vote(license.text, isCertain(license) ? enough : 2)
    const [found] = await readBarcodes(image, { formats: ['EAN13', 'Code128', 'Code39'], tryHarder: true, maxNumberOfSymbols: 1 })
    return found?.isValid && found.text.trim() ? vote(found.text.trim(), 1) : ''
  }
}
