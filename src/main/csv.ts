/** Leest UTF-8, en anders de Windows-tekenset waarin de oude ledenlijsten zijn opgeslagen. */
export function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export function detectSeparator(text: string): string {
  const line = text.slice(0, text.search(/[\r\n]|$/))
  return [';', ',', '\t'].reduce((best, s) => (line.split(s).length > line.split(best).length ? s : best))
}

export function parseCsv(text: string, separator = detectSeparator(text)): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = () => {
    row.push(cell)
    if (row.some((c) => c !== '')) rows.push(row)
    row = []
    cell = ''
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') cell += text[++i]
      else quoted = false
    } else if (c === '"' && cell === '') quoted = true
    else if (c === separator) {
      row.push(cell)
      cell = ''
    } else if (c === '\n') endRow()
    else if (c !== '\r') cell += c
  }
  if (cell || row.length) endRow()
  return rows
}

/** Zelfde vorm als DRP 2 voor MyLaps schreef: komma's, ISO-8859-1 en alleen aanhalingstekens waar nodig. */
export function writeCsv(rows: string[][]): Buffer {
  const text = rows
    .map((row) => row.map((v) => (/[",\n\r\t]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v)).join(',') + '\n')
    .join('')
  const latin = Array.from(text, (c) =>
    c.codePointAt(0)! < 256 ? c : c.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\x00-\xff]/gu, '?')
  ).join('')
  return Buffer.from(latin, 'latin1')
}
