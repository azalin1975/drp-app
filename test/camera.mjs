// Een nagebootste camera voor de tests: een filmpje waarin een verzonnen streepjescode in beeld is.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer'

prepareZXingModule({ overrides: { wasmBinary: readFileSync(fileURLToPath(import.meta.resolve('zxing-wasm/writer/zxing_writer.wasm'))) } })
const [width, height, scale] = [1280, 720, 6]
const film = join(mkdtempSync(join(tmpdir(), 'drp-camera-')), 'camera.y4m')
export const cameraArgs = ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${film}`]

/** Zet een code voor de camera, of niets. Geldt vanaf de volgende keer dat de app de camera opent. */
export async function hold(code) {
  const light = Buffer.alloc(width * height, 150)
  if (code) {
    const { symbol } = await writeBarcode(code, { format: 'EAN13' })
    const row = symbol.data.subarray(0, symbol.width)
    const left = Math.round((width - row.length * scale) / 2)
    // Een wit pasje met de streepjes erop.
    for (let y = 160; y < 560; y++) {
      for (let x = left - 60; x < width - left + 60; x++) {
        const bar = y > 220 && y < 500 ? row[Math.floor((x - left) / scale)] : undefined
        light[y * width + x] = bar === undefined || bar > 127 ? 235 : 25
      }
    }
  }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), light, Buffer.alloc((width * height) / 2, 128)])
  writeFileSync(film, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`), ...Array(5).fill(frame)]))
}
