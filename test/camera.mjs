// Een nagebootste camera voor de tests: een filmpje van een pas die niet stil wordt gehouden.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { photo, randomizer } from './beelden.ts'

const [width, height] = [1280, 720]
const film = join(mkdtempSync(join(tmpdir(), 'drp-camera-')), 'camera.y4m')
export const cameraArgs = ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${film}`]

/** Zet een code voor de camera, of niets. Geldt vanaf de volgende keer dat de app de camera opent. */
export function hold(code = '', { sharp = false } = {}) {
  const random = randomizer(1)
  const parts = [Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`)]
  for (let i = 0; i < 4; i++) {
    const { data } = photo(code, { width, height, bar: 3, angle: i * 3 - 4, noise: 4, light: 0.6, random, ...(sharp ? {} : { blur: 2, motion: 6 }) })
    // Y4M rekent met 16 tot 235 in plaats van 0 tot 255.
    const light = Buffer.from(Uint8Array.from({ length: width * height }, (_, n) => 16 + data[n * 4] * 0.859))
    parts.push(Buffer.from('FRAME\n'), light, Buffer.alloc((width * height) / 2, 128))
  }
  writeFileSync(film, Buffer.concat(parts))
}
