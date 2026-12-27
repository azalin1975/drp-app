import { prepareZXingModule, readBarcodes, type ReadInputBarcodeFormat } from 'zxing-wasm/reader'
// Als tekst in de app gebouwd: anders haalt de bibliotheek dit bestand van internet.
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url&inline'
import { findStrips, isCertain, isLikely, readEan13, sharpen } from './blurred'

const binary = atob(wasm.slice(wasm.indexOf(',') + 1))
prepareZXingModule({ overrides: { wasmBinary: Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer } })

const striped: ReadInputBarcodeFormat[] = ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128', 'Code39', 'Code93', 'ITF', 'Codabar', 'DataBar']
const square: ReadInputBarcodeFormat[] = ['QRCode', 'DataMatrix', 'PDF417', 'Aztec']
/** Geschatte onscherpte in beeldpunten. Per beeld komen er twee aan de beurt, zodat het vlot blijft. */
const blurs = [0.8, 1.5, 1.1, 2.2, 0.6, 3.2]

const enough = 3
const memory = 2000

/** Wat de gebruiker kan doen als het lezen niet lukt. */
export type Hint = '' | 'dark' | 'small'

function brightness({ data }: ImageData): number {
  let sum = 0
  let count = 0
  for (let i = 1; i < data.length; i += 4004, count++) sum += data[i]
  return sum / count
}

/**
 * Leest beeld na beeld en geeft de code zodra die zeker genoeg is. Een duidelijk beeld van een code van dertien cijfers is
 * meteen goed, ook bewogen of onscherp. Andere codes moeten een paar keer hetzelfde gelezen zijn; beelden zonder code
 * ertussen maken niet uit.
 */
export function createReader(): (image: ImageData) => Promise<{ code: string; hint: Hint }> {
  let votes: { code: string; weight: number; time: number }[] = []
  let turn = 0
  return async (image) => {
    const vote = (code: string, weight: number) => {
      const now = performance.now()
      votes = [...votes.filter((v) => now - v.time < memory), { code, weight, time: now }]
      return votes.reduce((sum, v) => sum + (v.code === code ? v.weight : 0), 0) >= enough ? code : ''
    }
    const strips = findStrips(image)
    const small = strips.length > 0 && strips[0].score > 0.85 && strips[0].end - strips[0].begin < image.width / 8
    const hint: Hint = brightness(image) < 45 ? 'dark' : small ? 'small' : ''
    const ean = readEan13(strips)
    if (ean && isCertain(ean)) return { code: vote(ean.text, enough), hint }

    const read = async (picture: ImageData, formats: ReadInputBarcodeFormat[], whole: boolean) => {
      const [found] = await readBarcodes(picture, { formats, tryHarder: true, tryRotate: whole, tryInvert: whole, tryDownscale: whole, maxNumberOfSymbols: 1 })
      // ITF heeft geen begin en eind die opvallen: een stukje van een andere code kan er al op lijken.
      return found?.isValid && !(found.format === 'ITF' && found.text.length < 6) ? found.text.trim() : ''
    }
    let text = await read(image, [...striped, ...square], true)
    if (!text && ean && isLikely(ean)) return { code: vote(ean.text, 2), hint }
    for (let i = 0; i < 2 && !text && strips.length; i++) {
      const { data, width, height } = sharpen(strips[0], blurs[turn++ % blurs.length])
      text = await read(new ImageData(data, width, height), striped, false)
    }
    return { code: text ? vote(text, 1) : '', hint }
  }
}
