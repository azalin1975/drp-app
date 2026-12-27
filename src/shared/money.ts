/** Leest een Nederlands bedrag, zoals "1.250,50" of "75", en geeft centen. NaN als het geen bedrag is. */
export function parseEuro(text: string): number {
  const t = text.replace(/[€\s]/g, '')
  if (!t) return 0
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) return Math.round(Number(t.replaceAll('.', '').replace(',', '.')) * 100)
  if (/^\d+([.,]\d{1,2})?$/.test(t)) return Math.round(Number(t.replace(',', '.')) * 100)
  return NaN
}

const euro = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export function formatEuro(cents: number): string {
  return euro.format(cents / 100)
}
