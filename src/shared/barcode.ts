/**
 * De streepjescode van de KNWU is een EAN-13. Op de basislicentie staat het jaar, het bondslidnummer in acht cijfers en
 * een controlecijfer. Op de wedstrijdlicentie staat na het jaar het licentienummer in vijf cijfers met drie volgcijfers.
 * Bondslidnummers beginnen daarom bijna altijd met 87 of hoger, terwijl een licentienummer niet boven 79 begint.
 */
const lowestMemberCode = 85_000_000

/** Haalt het jaar en de acht cijfers erachter uit de code, of geeft null als het geen licentie van de KNWU kan zijn. */
function readLicense(code: string): { year: number; value: number } | null {
  if (!/^20\d{11}$/.test(code)) return null
  const sum = [...code].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0)
  return sum % 10 ? null : { year: Number(code.slice(0, 4)), value: Number(code.slice(4, 12)) }
}

export function isLicenseBarcode(code: string): boolean {
  return readLicense(code.trim()) !== null
}

/** Het bondslidnummer uit een gescande code, of uitleg waarom dat niet kan. Bij twijfel nooit een nummer. */
export function memberNumber(code: string): { nr: number } | { error: string } {
  const text = code.trim()
  const license = readLicense(text)
  if (license) {
    if (license.value >= lowestMemberCode) return { nr: license.value }
    return { error: 'Op deze pas staat waarschijnlijk een licentienummer en geen bondslidnummer. Scan de basislicentie of typ het bondslidnummer.' }
  }
  // Een andere pas met alleen het bondslidnummer erop.
  if (/^\d{8}$/.test(text) && Number(text) >= lowestMemberCode) return { nr: Number(text) }
  return { error: `In code ${text} staat geen bondslidnummer dat DRP herkent. Scan de basislicentie of typ het bondslidnummer.` }
}
