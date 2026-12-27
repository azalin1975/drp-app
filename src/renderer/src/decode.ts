import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
// Als tekst in de app gebouwd: anders haalt de bibliotheek dit bestand van internet.
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url&inline'

const binary = atob(wasm.slice(wasm.indexOf(',') + 1))
prepareZXingModule({ overrides: { wasmBinary: Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer } })

/** Leest één streepjescode uit een beeld. Geeft een lege tekst als er geen (hele) code op staat. */
export async function decode(image: ImageData): Promise<string> {
  const [found] = await readBarcodes(image, { formats: ['EAN13', 'Code128', 'Code39'], tryHarder: true, maxNumberOfSymbols: 1 })
  return found?.isValid ? found.text.trim() : ''
}
