// Maakt build/icon.png, build/icon.ico en build/icons/ uit de twee svg-bestanden.
// Gebruik: node scripts/icons.mjs <pad naar Chrome of Chromium>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const build = new URL('../build/', import.meta.url)
const large = readFileSync(new URL('icon.svg', build), 'utf8')
const small = readFileSync(new URL('icon-klein.svg', build), 'utf8')

const browser = await chromium.launch({ executablePath: process.argv[2] })
const page = await browser.newPage()
async function render(size) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${size <= 32 ? small : large}`)
  return page.screenshot({ omitBackground: true })
}
const images = new Map()
for (const size of [16, 20, 24, 32, 40, 48, 64, 128, 256, 512]) images.set(size, await render(size))
await browser.close()

writeFileSync(new URL('icon.png', build), images.get(512))

// Ubuntu: elk formaat als los bestand.
mkdirSync(new URL('icons/', build), { recursive: true })
for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
  writeFileSync(new URL(`icons/${size}x${size}.png`, build), images.get(size))
}

// Windows: alle formaten tot en met 256 in één ico-bestand.
const entries = [...images].filter(([size]) => size <= 256)
const header = Buffer.alloc(6 + 16 * entries.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(entries.length, 4)
let offset = header.length
entries.forEach(([size, png], i) => {
  const at = 6 + 16 * i
  header.writeUInt8(size % 256, at)
  header.writeUInt8(size % 256, at + 1)
  header.writeUInt16LE(1, at + 4)
  header.writeUInt16LE(32, at + 6)
  header.writeUInt32LE(png.length, at + 8)
  header.writeUInt32LE(offset, at + 12)
  offset += png.length
})
writeFileSync(new URL('icon.ico', build), Buffer.concat([header, ...entries.map(([, png]) => png)]))
