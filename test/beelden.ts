// Nagebootste camerabeelden van een pas: onscherp, bewogen, scheef, donker en met ruis.
const digits = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const parity = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
const flip = (bits: string) => [...bits].map((b) => (b === '1' ? '0' : '1')).join('')
const reverse = (bits: string) => [...bits].reverse().join('')

/** Een geldige streepjescode met een kloppend controlecijfer. */
export function withCheckDigit(code: string): string {
  const sum = [...code].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0)
  return code + ((10 - (sum % 10)) % 10)
}

function bars(code: string): string {
  const left = [...code.slice(1, 7)].map((d, i) => (parity[Number(code[0])][i] === 'L' ? digits[Number(d)] : reverse(flip(digits[Number(d)]))))
  return `101${left.join('')}01010${[...code.slice(7)].map((d) => flip(digits[Number(d)])).join('')}101`
}

/** Willekeurige getallen die elke keer hetzelfde zijn. */
export function randomizer(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Shot { width?: number; height?: number; bar?: number; blur?: number; motion?: number; angle?: number; tilt?: number; light?: number; noise?: number; rough?: boolean; random?: () => number }

/**
 * Tekent een beeld van de camera. `bar` is de breedte van het smalste streepje in beeldpunten; `blur` (onscherpte) en
 * `motion` (beweging tijdens de opname, langs de code) zijn ook in beeldpunten; `angle` is in graden en `tilt`
 * is hoe schuin de pas naar achteren staat (0 tot ongeveer 0.2).
 * Met `rough` wijkt het beeld af van wat de lezer verwacht: uitgelopen inkt, een schokkende beweging, een ander
 * contrast en de verscherping die veel webcams toevoegen.
 */
export function photo(code: string, { width = 1920, height = 1080, bar = 3, blur = 0, motion = 0, angle = 0, tilt = 0, light = 1, noise = 3, rough = false, random = Math.random }: Shot = {}) {
  const image = new Uint8ClampedArray(width * height * 4)
  const pattern = code ? bars(code) : ''
  const fine = 8 // stapjes per beeldpunt
  const margin = 12 * bar
  const length = Math.round((95 * bar + 2 * margin) * fine)
  let line = Float32Array.from({ length }, (_, i) => (pattern[Math.floor((i / fine - margin) / bar)] === '1' || (rough && pattern[Math.floor((i / fine - margin) / bar - 0.12)] === '1') ? 0.05 : 0.8))
  const box = (source: Float32Array, size: number) => {
    const n = Math.max(1, Math.round(size * fine))
    const out = new Float32Array(length)
    for (let i = 0; i < length; i++) {
      let sum = 0
      for (let k = 0; k < n; k++) sum += source[Math.min(length - 1, Math.max(0, i + k - (n >> 1)))]
      out[i] = sum / n
    }
    return out
  }
  // Drie keer een blok benadert een normale verdeling.
  if (blur) for (let i = 0; i < 3; i++) line = box(line, blur * 2)
  if (motion) {
    const even = box(line, motion)
    const jerk = rough ? box(line, motion * 0.5) : even
    line = even.map((value, i) => (value + jerk[Math.max(0, i - (rough ? Math.round(motion * fine * 0.15) : 0))]) / 2)
  }
  if (rough) {
    // Verscherpen in de camera geeft lichte en donkere randen.
    const soft = box(line, 5)
    line = line.map((value, i) => Math.max(0.01, value + 0.6 * (value - soft[i])))
  }
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
  const cx = width / 2 + (random() - 0.5) * 80
  const cy = height / 2 + (random() - 0.5) * 80
  const half = length / fine / 2
  const tall = 32 * bar
  for (let y = 0, at = 0; y < height; y++) {
    for (let x = 0; x < width; x++, at += 4) {
      const flat = (x - cx) * cos + (y - cy) * sin
      const u = flat * (1 + (tilt * flat) / half)
      const v = (y - cy) * cos - (x - cx) * sin
      let value = 0.12 + 0.05 * Math.sin(x / 90) * Math.cos(y / 70)
      // Buiten de streepjes is de pas wit; de rand van de pas is net zo onscherp als de streepjes.
      const edge = Math.min(half + 40 - Math.abs(u), tall * 1.6 - Math.abs(v))
      const cover = Math.min(1, Math.max(0, 0.5 + edge / (1 + 3 * blur + motion)))
      if (cover > 0) value += ((Math.abs(u) < half && Math.abs(v) < tall ? line[Math.floor((u + half) * fine)] : 0.8) - value) * cover
      // Een camera slaat licht niet evenredig op, en de verlichting loopt altijd wat af.
      value = 255 * (value * light * (0.85 + (0.3 * x) / width)) ** (rough ? 1 / 1.7 : 1 / 2.2) + (random() + random() + random() - 1.5) * 2 * noise
      image[at] = image[at + 1] = image[at + 2] = value
      image[at + 3] = 255
    }
  }
  return { data: image, width, height }
}
