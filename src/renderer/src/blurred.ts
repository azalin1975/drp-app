/**
 * Leest de streepjescode van een licentie uit een bewogen of onscherp beeld.
 *
 * Een gewone lezer zoekt de randen van de streepjes, en die zijn er in zo'n beeld niet meer. Hier gaat het andersom: van
 * elke mogelijke code is te berekenen hoe hij er onscherp uit zou zien, en de code die het best past wint. Dat lukt alleen
 * doordat veel al vaststaat: de code is een EAN-13, begint met een jaartal (20..) en eindigt met een controlecijfer.
 */
export interface BlurredRead {
  text: string
  /** Welk deel van het beeld de code verklaart, van 0 tot 1. */
  fit: number
  /** Hoeveel slechter de op een na beste code past. Hoe hoger, hoe zekerder. */
  margin: number
}

/** Zeker genoeg om over te nemen. In de proeven (test/beelden.mjs) haalt een verkeerde code dit niet. */
export const isLikely = (read: BlurredRead) => read.fit > 0.9 && read.margin > 30
/** Zo zeker dat één beeld genoeg is. */
export const isCertain = (read: BlurredRead) => read.fit > 0.93 && read.margin > 100

const odd = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const bitsOf = (text: string) => [...text].map(Number)
const right = odd.map((p) => bitsOf(p).map((b) => 1 - b))
const left = odd.map(bitsOf)
const even = right.map((p) => [...p].reverse())
// Het eerste cijfer staat niet in streepjes, maar in de afwisseling van de zes cijfers links. Bij een 2 is dat deze.
const patterns = [left, left, even, even, left, even, right, right, right, right, right, right]
const starts = [3, 10, 17, 24, 31, 38, 50, 57, 64, 71, 78, 85]
const guards = [0, 2, 46, 48, 92, 94]
const weights = [3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1]
const allowed = (k: number, digit: number) => (k === 0 ? digit === 0 : k === 1 ? digit >= 1 && digit <= 3 : true)

// Alles is gerekend in streepjes (de code is er 95 breed), met twee metingen per streepje en vier streepjes wit eromheen.
const quiet = 4
const samples = (95 + 2 * quiet) * 2 + 1
const reach = 3.5
const indexOf = (position: number) => (position + quiet) * 2

interface Blur {
  /** Bijdrage van elk cijfer op elke plaats: [plaats][cijfer], vanaf vier streepjes vóór het cijfer. */
  digits: Float32Array[][]
  fixed: Float32Array
}

/** Hoe donker één zwart streepje op afstand t is, bij deze onscherpte (sigma) en beweging. */
function spread(sigma: number, motion: number): (t: number) => number {
  const steps = 32
  const density = (x: number) => {
    // Beweging smeert gelijkmatig uit, onscherpte als een normale verdeling.
    let sum = 0
    for (let i = 0; i < 8; i++) {
      const shift = motion * ((i + 0.5) / 8 - 0.5)
      sum += Math.exp(-((x - shift) ** 2) / (2 * sigma * sigma))
    }
    return sum / (8 * sigma * Math.sqrt(2 * Math.PI))
  }
  return (t) => {
    if (Math.abs(t) > reach) return 0
    let sum = 0
    for (let i = 0; i < steps; i++) sum += density(t - 0.5 + (i + 0.5) / steps)
    return sum / steps
  }
}

const blurs: Blur[] = [[0.35, 0], [0.55, 0], [0.75, 0], [0.95, 0], [1.15, 0], [0.35, 1.5], [0.35, 2], [0.35, 2.5], [0.35, 3], [0.6, 2], [0.6, 3]].map(([sigma, motion]) => {
  const dark = spread(sigma, motion)
  const table = Array.from({ length: 4 * 16 + 1 }, (_, i) => dark((i - 32) / 4))
  const at = (t: number) => table[Math.round(t * 4) + 32] ?? 0
  const fixed = Float32Array.from({ length: samples }, (_, i) => guards.reduce((sum, g) => sum + at(i / 2 - quiet - g - 0.5), 0))
  const digits = patterns.map((set) => set.map((bits) => Float32Array.from({ length: 31 }, (_, i) => bits.reduce((sum, bit, j) => sum + (bit ? at(i / 2 - 4 - j - 0.5) : 0), 0))))
  return { digits, fixed }
})

const inf = 1e30

/** Zoekt de cijfers die samen het best passen. `strict` telt het controlecijfer mee en geeft ook de op een na beste. */
function solve(line: Float32Array, blur: Blur, strict: boolean): { cost: number; second: number; digits: number[] } {
  const rest = new Float32Array(samples)
  for (let i = 0; i < samples; i++) rest[i] = line[i] - blur.fixed[i]
  const middle = (k: number) => indexOf(starts[k] + 3.5)
  const states = strict ? 10 : 1
  let best = new Float32Array(10 * states).fill(inf)
  let other = new Float32Array(10 * states).fill(inf)
  const from: Int16Array[] = []
  for (let d = 0; d < 10; d++) {
    if (!allowed(0, d)) continue
    let cost = 0
    const own = blur.digits[0][d]
    const base = indexOf(starts[0]) - 8
    for (let i = 0; i < middle(0); i++) {
      const own_ = i >= base ? own[i - base] : 0
      cost += (rest[i] - own_) ** 2
    }
    // Vooraan staat de 2, die telt één keer mee in het controlecijfer.
    best[d * states + (strict ? (2 + d * weights[0]) % 10 : 0)] = cost
  }
  const prior = new Float32Array(40)
  for (let k = 1; k < 12; k++) {
    const next = new Float32Array(10 * states).fill(inf)
    const nextOther = new Float32Array(10 * states).fill(inf)
    const back = new Int16Array(10 * states)
    const begin = middle(k - 1)
    const size = middle(k) - begin
    const baseP = begin - (indexOf(starts[k - 1]) - 8)
    const baseN = begin - (indexOf(starts[k]) - 8)
    for (let p = 0; p < 10; p++) {
      if (!allowed(k - 1, p)) continue
      const before = blur.digits[k - 1][p]
      for (let i = 0; i < size; i++) prior[i] = rest[begin + i] - (before[baseP + i] ?? 0)
      for (let d = 0; d < 10; d++) {
        if (!allowed(k, d)) continue
        const own = blur.digits[k][d]
        let cost = 0
        for (let i = 0; i < size; i++) {
          const e = baseN + i >= 0 ? prior[i] - own[baseN + i] : prior[i]
          cost += e * e
        }
        for (let c = 0; c < states; c++) {
          const s = p * states + c
          if (best[s] >= inf) continue
          const t = d * states + (strict ? (c + d * weights[k]) % 10 : 0)
          const total = best[s] + cost
          if (total < next[t]) {
            nextOther[t] = Math.min(next[t], other[s] + cost)
            next[t] = total
            back[t] = s
          } else nextOther[t] = Math.min(nextOther[t], total)
          nextOther[t] = Math.min(nextOther[t], other[s] + cost)
        }
      }
    }
    from.push(back)
    best = next
    other = nextOther
  }
  let end = -1
  let cost = inf
  let second = inf
  for (let d = 0; d < 10; d++) {
    const own = blur.digits[11][d]
    const base = indexOf(starts[11]) - 8
    let tail = 0
    for (let i = middle(11); i < samples; i++) tail += (rest[i] - (own[i - base] ?? 0)) ** 2
    const s = d * states
    if (best[s] + tail < cost) {
      second = cost
      cost = best[s] + tail
      end = s
    } else second = Math.min(second, best[s] + tail)
    second = Math.min(second, other[s] + tail)
  }
  const digits: number[] = []
  for (let k = 11, s = end; k >= 0 && s >= 0; k--) {
    digits[k] = Math.floor(s / states)
    if (k) s = from[k - 1][s]
  }
  return { cost, second, digits }
}

function model(digits: number[], blur: Blur): Float32Array {
  const out = Float32Array.from(blur.fixed)
  digits.forEach((d, k) => {
    const base = indexOf(starts[k]) - 8
    const own = blur.digits[k][d]
    for (let i = 0; i < own.length; i++) if (base + i >= 0 && base + i < samples) out[base + i] += own[i]
  })
  return out
}

/** Begin en einde van de code op de meetlijn, plus een kleine kromming voor een pas die schuin in beeld is. */
type Place = [begin: number, end: number, bend: number]

function sample(line: Float32Array, [begin, end, bend]: Place): Float32Array {
  const out = new Float32Array(samples)
  const step = (end - begin) / 95
  for (let i = 0; i < samples; i++) {
    const t = i / 2 - quiet
    const x = begin + t * step + bend * step * (t / 95) * (1 - t / 95) * 4
    const at = Math.max(0, Math.min(line.length - 2, Math.floor(x)))
    const part = Math.max(0, Math.min(1, x - at))
    out[i] = line[at] * (1 - part) + line[at + 1] * part
  }
  return out
}

interface Levels { white: number; slope: number; contrast: number }

function normalize(raw: Float32Array, { white, slope, contrast }: Levels): Float32Array {
  return raw.map((v, i) => (white + slope * i - v) / contrast)
}

function firstLevels(raw: Float32Array): Levels {
  const edge = (from: number) => (raw[from] + raw[from + 1] + raw[from + 2]) / 3
  const white = edge(0)
  const slope = (edge(samples - 3) - white) / (samples - 1)
  let sum = 0
  for (let i = quiet * 2; i < samples - quiet * 2; i++) sum += white + slope * i - raw[i]
  return { white, slope, contrast: Math.max(1, sum / (samples - quiet * 4) / 0.49) }
}

/** Kleinste kwadraten: welke helderheid en welk contrast horen bij deze code. */
function fitLevels(raw: Float32Array, dark: Float32Array): Levels & { fit: number } {
  const m = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
  let mean = 0
  for (let i = 0; i < samples; i++) {
    const row = [1, i / samples, -dark[i]]
    mean += raw[i] / samples
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) m[a][b] += row[a] * row[b]
      m[a][3] += row[a] * raw[i]
    }
  }
  for (let a = 0; a < 3; a++) {
    for (let b = 0; b < 3; b++) {
      if (a === b) continue
      const f = m[b][a] / m[a][a]
      for (let c = a; c < 4; c++) m[b][c] -= f * m[a][c]
    }
  }
  const [white, tilt, contrast] = m.map((row, a) => row[3] / row[a])
  let error = 0
  let total = 0
  for (let i = 0; i < samples; i++) {
    error += (raw[i] - white - (tilt * i) / samples + contrast * dark[i]) ** 2
    total += (raw[i] - mean) ** 2
  }
  return { white, slope: tilt / samples, contrast, fit: 1 - error / Math.max(total, 1) }
}

function readLine(line: Float32Array, begin: number, end: number): BlurredRead | null {
  const step = (end - begin) / 95
  const size = line.length
  // De pas kan ook ondersteboven zijn, dus beide kanten op proberen.
  const directions = [{ line, begin, end }, { line: line.slice().reverse(), begin: size - end, end: size - begin }]
  const guesses: { line: Float32Array; place: Place; cost: number }[] = []
  const guess = (from: Float32Array, place: Place) => {
    const raw = sample(from, place)
    guesses.push({ line: from, place, cost: solve(normalize(raw, firstLevels(raw)), blurs[2], false).cost })
  }
  for (const d of directions) {
    for (let a = -2.25; a <= 2.25; a += 0.75) for (let b = -2.25; b <= 2.25; b += 0.75) guess(d.line, [d.begin + a * step, d.end + b * step, 0])
  }
  guesses.sort((a, b) => a.cost - b.cost)
  for (const { line: from, place } of guesses.slice(0, 14)) for (const bend of [-4.5, -3, -1.5, 1.5, 3, 4.5]) guess(from, [place[0], place[1], bend])
  guesses.sort((a, b) => a.cost - b.cost)
  let winner: { line: Float32Array; place: Place; blur: Blur; levels: Levels; cost: number } | null = null
  for (const guess of guesses.slice(0, 2)) {
    const start = sample(guess.line, guess.place)
    const ranked = blurs.map((blur) => ({ blur, cost: solve(normalize(start, firstLevels(start)), blur, false).cost })).sort((a, b) => a.cost - b.cost)
    for (const { blur } of ranked.slice(0, 3)) {
      let place = guess.place
      let levels = firstLevels(start)
      const evaluate = (p: Place) => solve(normalize(sample(guess.line, p), levels), blur, false)
      let current = evaluate(place)
      for (let shift = 0.5; shift > 0.1; shift /= 2) {
        for (let i = 0; i < 3; i++) {
          for (const sign of [-1, 1]) {
            const next = [...place] as Place
            // De kromming telt al in streepjes, begin en einde in beeldpunten.
            next[i] += sign * shift * (i === 2 ? 1 : step)
            const tried = evaluate(next)
            if (tried.cost < current.cost) {
              place = next
              current = tried
              break
            }
          }
        }
        const fitted = fitLevels(sample(guess.line, place), model(current.digits, blur))
        if (fitted.contrast > 0) {
          levels = fitted
          current = evaluate(place)
        }
      }
      if (!winner || current.cost < winner.cost) winner = { line: guess.line, place, blur, levels, cost: current.cost }
    }
  }
  if (!winner) return null
  const raw = sample(winner.line, winner.place)
  const { cost, second, digits } = solve(normalize(raw, winner.levels), winner.blur, true)
  if (digits.length !== 12) return null
  const { fit, contrast } = fitLevels(raw, model(digits, winner.blur))
  if (contrast < 3) return null
  return { text: `2${digits.join('')}`, fit, margin: (samples * (second - cost)) / Math.max(cost, 0.05) }
}

const block = 24

interface Area { score: number; x: number; y: number; angle: number; reach: number; tall: number }

/** Zoekt waar in het beeld veel evenwijdige streepjes staan. */
function findAreas(grey: Uint8Array, width: number, height: number): Area[] {
  const columns = Math.floor(width / block)
  const rows = Math.floor(height / block)
  const xx = new Float32Array(columns * rows)
  const yy = new Float32Array(columns * rows)
  const xy = new Float32Array(columns * rows)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      let [a, b, d] = [0, 0, 0]
      for (let y = Math.max(2, r * block); y < Math.min(height - 2, (r + 1) * block); y += 3) {
        for (let x = Math.max(2, c * block), i = y * width + x; x < Math.min(width - 2, (c + 1) * block); x += 2, i += 2) {
          const gx = grey[i + 2] - grey[i - 2]
          const gy = grey[i + 2 * width] - grey[i - 2 * width]
          a += gx * gx
          b += gy * gy
          d += gx * gy
        }
      }
      const n = r * columns + c
      xx[n] = a
      yy[n] = b
      xy[n] = d
    }
  }
  // Per blok met de buren erbij: hoe sterk en hoe eensgezind is de richting.
  const score = new Float32Array(columns * rows)
  const angle = new Float32Array(columns * rows)
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < columns - 1; c++) {
      let [a, b, d] = [0, 0, 0]
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const n = (r + y) * columns + c + x
        a += xx[n]
        b += yy[n]
        d += xy[n]
      }
      const n = r * columns + c
      const strength = Math.hypot(a - b, 2 * d)
      score[n] = strength * (strength / (a + b + 1)) ** 2
      angle[n] = Math.atan2(2 * d, a - b) / 2
    }
  }
  const areas: Area[] = []
  const used = new Uint8Array(columns * rows)
  for (let tries = 0; tries < 16 && areas.length < 3; tries++) {
    let top = -1
    for (let n = 0; n < score.length; n++) if (!used[n] && (top < 0 || score[n] > score[top])) top = n
    if (top < 0 || score[top] < 4000) break
    const members = [top]
    used[top] = 1
    let [a, b, d] = [0, 0, 0]
    for (let i = 0; i < members.length; i++) {
      const n = members[i]
      a += xx[n]
      b += yy[n]
      d += xy[n]
      for (const m of [n - 1, n + 1, n - columns, n + columns]) {
        if (m < 0 || m >= score.length || used[m] || score[m] < score[top] * 0.12) continue
        if (Math.abs(Math.sin(angle[m] - angle[top])) > 0.3) continue
        used[m] = 1
        members.push(m)
      }
    }
    if (members.length < 6) continue
    const direction = Math.atan2(2 * d, a - b) / 2
    const [cos, sin] = [Math.cos(direction), Math.sin(direction)]
    let [u0, u1, v0, v1] = [inf, -inf, inf, -inf]
    for (const n of members) {
      const x = ((n % columns) + 0.5) * block
      const y = (Math.floor(n / columns) + 0.5) * block
      const u = x * cos + y * sin
      const v = y * cos - x * sin
      u0 = Math.min(u0, u)
      u1 = Math.max(u1, u)
      v0 = Math.min(v0, v)
      v1 = Math.max(v1, v)
    }
    // Eén rand, zoals die van de pas zelf, is geen rij streepjes.
    if (u1 - u0 < 4 * block) continue
    const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2]
    areas.push({ score: score[top], x: u * cos - v * sin, y: u * sin + v * cos, angle: direction, reach: (u1 - u0) / 2 + block, tall: (v1 - v0) / 2 })
  }
  return areas
}

/** Een camera slaat donker lichter op dan het is; onscherpte klopt alleen als dat eerst wordt teruggerekend. */
const linear = Float32Array.from({ length: 256 }, (_, i) => 255 * (i / 255) ** 2.2)

function halve(grey: Uint8Array, width: number, height: number): Uint8Array {
  const [w, h] = [width >> 1, height >> 1]
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0, n = y * 2 * width; x < w; x++, n += 2) out[y * w + x] = (grey[n] + grey[n + 1] + grey[n + width] + grey[n + width + 1]) >> 2
  }
  return out
}

/** Zoekt op ware grootte en verkleind: brede, onscherpe streepjes vallen pas in het verkleinde beeld op. */
function findAllAreas(grey: Uint8Array, width: number, height: number): Area[] {
  const small = findAreas(halve(grey, width, height), width >> 1, height >> 1)
    .map((a) => ({ ...a, x: a.x * 2, y: a.y * 2, reach: a.reach * 2, tall: a.tall * 2 }))
  const all: Area[] = []
  for (const area of [...findAreas(grey, width, height), ...small].sort((a, b) => b.score - a.score)) {
    const same = all.some((a) => Math.hypot(a.x - area.x, a.y - area.y) < 40 && Math.abs(a.reach - area.reach) < 60)
    if (!same) all.push(area)
  }
  return all.slice(0, 4)
}

/** Middelt het beeld langs de streepjes tot één lijn. Dat haalt ook de ruis eruit. */
function profile(grey: Uint8Array, width: number, height: number, area: Area, angle: number, half: number): Float32Array {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const size = Math.round(half * 2)
  const out = new Float32Array(size)
  const tall = Math.max(4, Math.min(60, area.tall * 0.6))
  const rows = 17
  for (let i = 0; i < size; i++) {
    const u = i - half
    let sum = 0
    let count = 0
    for (let r = 0; r < rows; r++) {
      const v = tall * ((2 * r) / (rows - 1) - 1)
      const x = area.x + u * cos - v * sin
      const y = area.y + u * sin + v * cos
      const [x0, y0] = [Math.floor(x), Math.floor(y)]
      if (x0 < 0 || y0 < 0 || x0 >= width - 1 || y0 >= height - 1) continue
      const [fx, fy] = [x - x0, y - y0]
      const n = y0 * width + x0
      sum += (linear[grey[n]] * (1 - fx) + linear[grey[n + 1]] * fx) * (1 - fy) + (linear[grey[n + width]] * (1 - fx) + linear[grey[n + width + 1]] * fx) * fy
      count++
    }
    out[i] = count ? sum / count : i ? out[i - 1] : 0
  }
  return out
}

/** Begin en einde van de streepjes: daarbuiten blijft het een stuk lang wit. */
function findEnds(line: Float32Array, center: number, reachable: number): [number, number] | null {
  const inside = line.slice(Math.max(0, center - reachable * 0.6), center + reachable * 0.6).sort()
  const low = inside[Math.floor(inside.length * 0.1)]
  const high = inside[Math.floor(inside.length * 0.92)]
  if (!(high - low > 2)) return null
  const limit = high - (high - low) * 0.3
  const gap = Math.max(8, (reachable * 2 * 6) / 95)
  const walk = (step: number) => {
    let last = -1
    for (let i = Math.round(center); i >= 0 && i < line.length; i += step) {
      if (line[i] < limit) last = i
      else if (last >= 0 && Math.abs(i - last) > gap) return last
    }
    return last
  }
  const [begin, end] = [walk(-1), walk(1)]
  return begin >= 0 && end - begin > 110 ? [begin, end + 1] : null
}

export function readBlurred(image: { data: Uint8ClampedArray; width: number; height: number }): BlurredRead | null {
  const { data, width, height } = image
  const grey = new Uint8Array(width * height)
  for (let i = 0, n = 0; n < grey.length; i += 4, n++) grey[n] = (data[i] * 77 + data[i + 1] * 151 + data[i + 2] * 28) >> 8
  let best: BlurredRead | null = null
  for (const area of findAllAreas(grey, width, height)) {
    const half = area.reach * 1.8 + 60
    // De richting fijn bijstellen: bij de goede hoek zijn de verschillen in de lijn het grootst.
    let line: Float32Array | null = null
    let sharpest = -1
    for (let turn = -3; turn <= 3; turn++) {
      const tried = profile(grey, width, height, area, area.angle + (turn * Math.PI) / 240, half)
      let energy = 0
      for (let i = 2; i < tried.length; i++) energy += (tried[i] - tried[i - 2]) ** 2
      if (energy > sharpest) [sharpest, line] = [energy, tried]
    }
    const ends = findEnds(line!, half, area.reach)
    if (!ends) continue
    const read = readLine(line!, ...ends)
    if (read && (!best || read.fit > best.fit)) best = read
    if (best && isCertain(best)) break
  }
  return best
}
