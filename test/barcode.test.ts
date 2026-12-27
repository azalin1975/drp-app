import { expect, test } from 'vitest'
import { isLicenseBarcode, memberNumber } from '../src/shared/barcode'

test('bondslidnummer uit de streepjescode van een basislicentie', () => {
  expect(memberNumber('2026961234566')).toEqual({ nr: 96123456 })
  expect(memberNumber(' 96123456 ')).toEqual({ nr: 96123456 })
})

test('een wedstrijdlicentie of andere code geeft uitleg in plaats van een verkeerd nummer', () => {
  expect(memberNumber('2026012345678')).toHaveProperty('error', expect.stringContaining('licentienummer'))
  for (const code of ['2026961234562', '4006381333931', 'ABC-123', '12345', '']) expect(memberNumber(code)).toHaveProperty('error')
})

test('alleen een hele licentiecode met een kloppend controlecijfer telt als scan', () => {
  expect(isLicenseBarcode('2026961234566')).toBe(true)
  for (const code of ['2026961234562', '96123456', '4006381333931']) expect(isLicenseBarcode(code)).toBe(false)
})
