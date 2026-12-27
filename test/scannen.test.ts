import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { beforeAll, expect, test } from 'vitest'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { prepareZXingModule as prepareWriter, writeBarcode } from 'zxing-wasm/writer'
import { findStrips, isLikely, readEan13, sharpen } from '../src/renderer/src/blurred'
import { photo, randomizer, withCheckDigit } from './beelden'

const licence = withCheckDigit('202696123456')
const can = withCheckDigit('871234567890')
const webcam = { width: 1280, height: 720, noise: 4, light: 0.6, webcam: true, clutter: true }
const read = (text: string, shot: Parameters<typeof photo>[1]) => {
  const found = readEan13(findStrips(photo(text, { random: randomizer(7), ...webcam, ...shot })))
  return found && isLikely(found) ? found.text : ''
}

beforeAll(() => {
  const load = (path: string) => ({ overrides: { wasmBinary: new Uint8Array(readFileSync(createRequire(import.meta.url).resolve(path))).buffer } })
  prepareZXingModule(load('zxing-wasm/reader/zxing_reader.wasm'))
  prepareWriter(load('zxing-wasm/writer/zxing_writer.wasm'))
})

test.each([
  ['klein in beeld', { bar: 1.3, blur: 0.6 }],
  ['onscherp', { bar: 2, blur: 1.6 }],
  ['dichtbij en onscherp', { bar: 4.5, blur: 4.5 }],
  ['bewogen', { bar: 3, blur: 1, motion: 9 }],
  ['scheef', { bar: 3, blur: 1.5, angle: 32 }],
  ['ondersteboven', { bar: 3, blur: 1.5, angle: 183 }],
  ['een kwartslag gedraaid', { bar: 3, blur: 1.5, angle: 88 }],
  ['achterover', { bar: 3, blur: 1.8, tilt: 0.06 }],
  ['donker', { bar: 3, blur: 1.8, light: 0.1, noise: 8 }],
  ['met een matige lens', { bar: 3, blur: 2, motion: 6, rough: true }]
])('streepjescode lezen: %s', (_name, shot) => {
  expect(read(licence, shot)).toBe(licence)
  expect(read(can, shot)).toBe(can)
})

test('een ander soort streepjescode weer scherp maken', async () => {
  const text = 'KNWU96123456'
  const { symbol } = await writeBarcode(text, { format: 'Code128', scale: 1, addQuietZones: false })
  const bits = [...symbol.data.subarray(0, symbol.width)].map((v) => (v < 128 ? 1 : 0)).join('').replace(/^0+|0+$/g, '')
  const [strip] = findStrips(photo(bits, { random: randomizer(7), ...webcam, bar: 2, blur: 1 }))
  const texts = await Promise.all([1.1, 1.5].map(async (blur) => (await readBarcodes(sharpen(strip, blur) as ImageData, { formats: ['Code128'] }))[0]?.text))
  expect(texts).toContain(text)
})

test('nooit een verkeerde code, ook niet in een leeg of te wazig beeld', () => {
  const random = randomizer(3)
  for (let i = 0; i < 8; i++) {
    expect(read('', { random })).toBe('')
    const other = withCheckDigit(String(Math.floor(random() * 1e12)).padStart(12, '0'))
    expect(['', other]).toContain(read(other, { bar: 3, blur: 3 + i * 0.7, random }))
  }
}, 30_000)
