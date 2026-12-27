import { expect, test } from 'vitest'
import { isLikely, readBlurred } from '../src/renderer/src/blurred'
import { photo, randomizer, withCheckDigit } from './beelden'

const code = withCheckDigit('202696123456')
const read = (text: string, shot: Parameters<typeof photo>[1]) => {
  const found = readBlurred(photo(text, { noise: 4, light: 0.6, random: randomizer(7), ...shot }))
  return found && isLikely(found) ? found.text : ''
}

test.each([
  ['scherp', { bar: 3 }],
  ['onscherp', { bar: 3, blur: 3 }],
  ['dichtbij en onscherp', { bar: 6, blur: 6 }],
  ['ver weg en bewogen', { bar: 2, blur: 0.7, motion: 6 }],
  ['bewogen', { bar: 3, blur: 1, motion: 9 }],
  ['scheef', { bar: 3, blur: 1.5, angle: 32 }],
  ['ondersteboven', { bar: 3, blur: 1.5, angle: 183 }],
  ['een kwartslag gedraaid', { bar: 3, blur: 1.5, angle: 88 }],
  ['achterover', { bar: 3, blur: 1.8, tilt: 0.08 }],
  ['donker', { bar: 3, blur: 1.8, light: 0.06, noise: 7 }],
  ['door een matige webcam', { bar: 3, blur: 2, motion: 6, rough: true }]
])('licentie lezen: %s', (_name, shot) => {
  expect(read(code, shot)).toBe(code)
})

test('nooit een licentie zien in een andere code, een leeg beeld of een te wazig beeld', () => {
  const random = randomizer(3)
  for (const blur of [0, 1.5, 3]) {
    expect(read('', { blur })).toBe('')
    expect(read(withCheckDigit('871234567890'), { blur })).toBe('')
  }
  for (let i = 0; i < 6; i++) {
    const other = withCheckDigit(`2026${String(Math.floor(random() * 1e8)).padStart(8, '0')}`)
    expect(['', other]).toContain(read(other, { bar: 3, blur: 6 + i, random }))
  }
})
