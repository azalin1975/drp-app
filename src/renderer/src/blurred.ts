/**
 * Leest een streepjescode van dertien cijfers (EAN-13) uit een bewogen of onscherp beeld.
 *
 * Een gewone lezer zoekt de randen van de streepjes, en die zijn er in zo'n beeld niet meer. Hier gaat het andersom: van
 * elke mogelijke code is te berekenen hoe hij er onscherp uit zou zien, en de code die het best past wint. Het laatste
 * cijfer is een controlecijfer, dus de meeste vergissingen vallen af.
 *
 * Voor andere soorten codes zoekt dit bestand de streepjes op en maakt het de lijn weer scherp, zodat de gewone lezer hem kan
 * lezen (zie decode.ts).
 */
export interface BlurredRead {
  text: string
  /** Welk deel van het beeld de code verklaart, van 0 tot 1. */
  fit: number
  /** Hoeveel slechter de op een na beste code past. Hoe hoger, hoe zekerder. */
  margin: number
}

/** Zeker genoeg om over te nemen. In de proeven (test/beelden.mjs) haalt een verkeerde code dit niet. */
export const isLikely = (read: BlurredRead) => read.fit > 0.85 && read.margin > 45
/** Zo zeker dat één beeld genoeg is. */
export const isCertain = (read: BlurredRead) => read.fit > 0.93 && read.margin > 100

const odd = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const bitsOf = (text: string) => [...text].map(Number)
const right = odd.map((p) => bitsOf(p).map((b) => 1 - b))
const left = odd.map(bitsOf)
const even = right.map((p) => [...p].reverse())
type Kind = 'L' | 'G' | 'R' | 'LG'
const shapes: Record<Kind, number[][]> = { L: left, G: even, R: right, LG: [...left, ...even] }
// Het eerste cijfer staat niet in streepjes, maar in de afwisseling van de zes cijfers links.
const words = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
interface Layout { kinds: Kind[]; first: number }
const ending: Kind[] = ['R', 'R', 'R', 'R', 'R', 'R']
const layouts: Layout[] = words.map((word, first) => ({ kinds: [...([...word] as Kind[]), ...ending], first }))
/** Om de plaats te vinden, als het eerste cijfer nog niet bekend is. */
const openLayout: Layout = { kinds: ['L', 'LG', 'LG', 'LG', 'LG', 'LG', ...ending], first: 0 }

const starts = [3, 10, 17, 24, 31, 38, 50, 57, 64, 71, 78, 85]
const guards = [0, 2, 46, 48, 92, 94]
const weights = [3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1]

// Alles is gerekend in streepjes (de code is er 95 breed), met twee metingen per streepje en vier streepjes wit eromheen.
const quiet = 4
const samples = (95 + 2 * quiet) * 2 + 1
const reach = 3.5
const indexOf = (position: number) => (position + quiet) * 2

interface Blur {
  /** Hoe donker elk cijfer zijn omgeving maakt, vanaf vier streepjes vóór het cijfer. */
  digits: Record<Kind, Float32Array[]>
  /** Per paar soorten: hoeveel twee cijfers naast elkaar in elkaar overlopen, gewoon en over het midden heen. */
  overlap: (previous: Kind, current: Kind, across: boolean) => Float32Array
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
  const draw = (bits: number[]) => Float32Array.from({ length: 31 }, (_, i) => bits.reduce((sum, bit, j) => sum + (bit ? at(i / 2 - 4 - j - 0.5) : 0), 0))
  const digits = { L: shapes.L.map(draw), G: shapes.G.map(draw), R: shapes.R.map(draw), LG: shapes.LG.map(draw) }
  const known = new Map<string, Float32Array>()
  const overlap = (previous: Kind, current: Kind, across: boolean) => {
    const key = `${previous} ${current} ${across}`
    let table = known.get(key)
    if (!table) {
      const [size, shift] = across ? [24, -9] : [14, 1]
      table = Float32Array.from({ length: digits[previous].length * digits[current].length }, (_, n) => {
        const before = digits[previous][Math.floor(n / digits[current].length)]
        const own = digits[current][n % digits[current].length]
        let sum = 0
        for (let i = 0; i < size; i++) sum += (before[15 + i] ?? 0) * (own[shift + i] ?? 0)
        return 2 * sum
      })
      known.set(key, table)
    }
    return table
  }
  return { digits, fixed, overlap }
})

const inf = 1e30

interface Solution { cost: number; second: number; digits: number[]; layout: Layout }

const slots = 20
const rest = new Float32Array(samples)
const costP = new Float64Array(slots)
const costD = new Float64Array(slots)

/** Zoekt de cijfers die samen het best passen. `strict` telt het controlecijfer mee en geeft ook de op een na beste. */
function solve(line: Float32Array, blur: Blur, layout: Layout, strict: boolean): Solution {
  for (let i = 0; i < samples; i++) rest[i] = line[i] - blur.fixed[i]
  const middle = (k: number) => indexOf(starts[k] + 3.5)
  // De fout van een cijfer op een stuk van de lijn, los van zijn buur. Wat de buren samen doen staat in `overlap`.
  const alone = (out: Float64Array, set: Float32Array[], base: number, begin: number, stop: number) => {
    for (let d = 0; d < set.length; d++) {
      const own = set[d]
      let sum = 0
      for (let i = Math.max(begin, base); i < Math.min(stop, base + 31); i++) {
        const v = own[i - base]
        sum += v * (v - 2 * rest[i])
      }
      out[d] = sum
    }
  }
  const baseOf = (k: number) => indexOf(starts[k]) - 8
  let nothing = 0
  for (let i = 0; i < samples; i++) nothing += rest[i] * rest[i]
  const states = strict ? 10 : 1
  let best = new Float64Array(slots * states).fill(inf)
  let other = new Float64Array(slots * states).fill(inf)
  const from: Int16Array[] = []
  const opening = blur.digits[layout.kinds[0]]
  alone(costD, opening, baseOf(0), 0, middle(0))
  // Het eerste cijfer telt één keer mee in het controlecijfer.
  for (let d = 0; d < opening.length; d++) best[d * states + (strict ? (layout.first + d * weights[0]) % 10 : 0)] = nothing + costD[d]
  for (let k = 1; k < 12; k++) {
    const next = new Float64Array(slots * states).fill(inf)
    const nextOther = new Float64Array(slots * states).fill(inf)
    const back = new Int16Array(slots * states)
    const previous = blur.digits[layout.kinds[k - 1]]
    const current = blur.digits[layout.kinds[k]]
    alone(costP, previous, baseOf(k - 1), middle(k - 1), middle(k))
    alone(costD, current, baseOf(k), middle(k - 1), middle(k))
    const overlap = blur.overlap(layout.kinds[k - 1], layout.kinds[k], k === 6)
    for (let p = 0; p < previous.length; p++) {
      for (let c = 0; c < states; c++) {
        const s = p * states + c
        if (best[s] >= inf) continue
        for (let d = 0; d < current.length; d++) {
          const cost = costP[p] + costD[d] + overlap[p * current.length + d]
          const t = d * states + (strict ? (c + d * weights[k]) % 10 : 0)
          const total = best[s] + cost
          if (total < next[t]) {
            nextOther[t] = Math.min(next[t], other[s] + cost)
            next[t] = total
            back[t] = s
          } else nextOther[t] = Math.min(nextOther[t], total, other[s] + cost)
        }
      }
    }
    from.push(back)
    best = next
    other = nextOther
  }
  alone(costD, blur.digits.R, baseOf(11), middle(11), samples)
  let end = -1
  let cost = inf
  let second = inf
  for (let d = 0; d < 10; d++) {
    const tail = costD[d]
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
  return { cost, second, digits, layout }
}

/** De beste van alle mogelijke eerste cijfers. */
function solveAll(line: Float32Array, blur: Blur): Solution {
  const [best, next] = layouts.map((layout) => solve(line, blur, layout, true)).sort((a, b) => a.cost - b.cost)
  return { ...best, second: Math.min(best.second, next.cost) }
}

function model({ digits, layout }: Solution, blur: Blur): Float32Array {
  const out = Float32Array.from(blur.fixed)
  digits.forEach((d, k) => {
    const base = indexOf(starts[k]) - 8
    const own = blur.digits[layout.kinds[k]][d]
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
    guesses.push({ line: from, place, cost: solve(normalize(raw, firstLevels(raw)), blurs[2], openLayout, false).cost })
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
    const ranked = blurs.map((blur) => ({ blur, cost: solve(normalize(start, firstLevels(start)), blur, openLayout, false).cost })).sort((a, b) => a.cost - b.cost)
    for (const { blur } of ranked.slice(0, 3)) {
      let place = guess.place
      let levels = firstLevels(start)
      const evaluate = (p: Place) => solve(normalize(sample(guess.line, p), levels), blur, openLayout, false)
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
        const fitted = fitLevels(sample(guess.line, place), model(current, blur))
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
  const found = solveAll(normalize(raw, winner.levels), winner.blur)
  const { fit, contrast } = fitLevels(raw, model(found, winner.blur))
  if (contrast < 3) return null
  return { text: `${found.layout.first}${found.digits.join('')}`, fit, margin: (samples * (found.second - found.cost)) / Math.max(found.cost, 0.05) }
}

const block = 16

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
  for (let tries = 0; tries < 48 && areas.length < 24; tries++) {
    let top = -1
    for (let n = 0; n < score.length; n++) if (!used[n] && (top < 0 || score[n] > score[top])) top = n
    if (top < 0 || score[top] < 1500) break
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
    if (members.length < 5) continue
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
  return all
}

/** Hoe ver boven en onder het midden er gemeten wordt. */
const size = (area: Area) => Math.max(4, Math.min(60, area.tall * 0.6))

/** Middelt het beeld langs de streepjes tot één lijn. Dat haalt ook de ruis eruit. */
function profile(grey: Uint8Array, width: number, height: number, area: Area, angle: number, half: number, rows = 33, from = -1, to = 1): Float32Array {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const length = Math.round(half * 2)
  const out = new Float32Array(length)
  const tall = size(area)
  for (let i = 0; i < length; i++) {
    const u = i - half
    let sum = 0
    let count = 0
    for (let r = 0; r < rows; r++) {
      const v = tall * (from + ((to - from) * r) / (rows - 1))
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

/**
 * Hoeveel een plek op een streepjescode lijkt: onder elkaar steeds dezelfde lijn, met veel wisselingen. Tekst heeft dat niet.
 * Verspringt de lijn van boven naar onder, dan klopt de richting nog niet helemaal; die komt bijgesteld terug.
 */
function inspect(grey: Uint8Array, width: number, height: number, area: Area): { score: number; angle: number } {
  const at = (from: number, to: number, angle: number) => {
    const line = profile(grey, width, height, area, angle, area.reach, 5, from, to)
    // Alleen de verschillen langs de lijn tellen, zodat een schaduw niet uitmaakt.
    return line.map((v, i) => (i < 3 ? 0 : v - line[i - 3]))
  }
  const compare = (a: Float32Array, b: Float32Array, shift: number) => {
    let [same, power] = [0, 1e-6]
    for (let i = Math.max(0, -shift); i < Math.min(a.length, a.length - shift); i++) {
      same += a[i] * b[i + shift]
      power += (a[i] ** 2 + b[i + shift] ** 2) / 2
    }
    return same / power
  }
  const middle = at(-0.12, 0.12, area.angle)
  const typical = Math.sqrt(middle.reduce((sum, v) => sum + v * v, 0) / middle.length)
  let turns = 0
  let sign = 0
  for (const v of middle) {
    if (Math.abs(v) < typical * 0.35 || Math.sign(v) === sign) continue
    sign = Math.sign(v)
    turns++
  }
  if (turns < 14) return { score: 0, angle: area.angle }
  const [above, below] = [at(-0.62, -0.38, area.angle), at(0.38, 0.62, area.angle)]
  const most = Math.max(2, Math.ceil(size(area) * 0.12))
  let best = { score: 0, shift: 0 }
  for (let shift = -most; shift <= most; shift++) {
    const score = (compare(above, middle, shift) + compare(middle, below, shift)) / 2
    if (score > best.score) best = { score, shift }
  }
  return { score: best.score * Math.min(1, turns / 30), angle: area.angle - Math.atan(best.shift / (size(area) * 0.5)) }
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
  return begin >= 0 && end - begin > 80 ? [begin, end + 1] : null
}

export interface Strip {
  line: Float32Array
  begin: number
  end: number
  /** Hoeveel het op een streepjescode lijkt, van 0 tot 1. */
  score: number
}

/** Zoekt de plekken met streepjes en geeft van elk één gemiddelde lijn, de meest waarschijnlijke eerst. */
export function findStrips(image: { data: Uint8ClampedArray; width: number; height: number }): Strip[] {
  const { data, width, height } = image
  const grey = new Uint8Array(width * height)
  for (let i = 0, n = 0; n < grey.length; i += 4, n++) grey[n] = (data[i] * 77 + data[i + 1] * 151 + data[i + 2] * 28) >> 8
  const areas = findAllAreas(grey, width, height)
    .map((area) => ({ ...area, ...inspect(grey, width, height, area) }))
    .filter((area) => area.score > 0.25)
    .sort((a, b) => b.score - a.score)
  const strips: Strip[] = []
  for (const area of areas.slice(0, 2)) {
    const half = area.reach * 1.8 + 60
    // De richting fijn bijstellen: bij de goede hoek zijn de verschillen in de lijn het grootst.
    let line: Float32Array = new Float32Array(0)
    let sharpest = -1
    for (const turn of [0, -1, 1]) {
      const tried = profile(grey, width, height, area, area.angle + (turn * Math.PI) / 360, half)
      let energy = 0
      for (let i = 2; i < tried.length; i++) energy += (tried[i] - tried[i - 2]) ** 2
      if (energy > sharpest) [sharpest, line] = [energy, tried]
    }
    const ends = findEnds(line, half, area.reach)
    if (ends) strips.push({ line, begin: ends[0], end: ends[1], score: area.score })
  }
  return strips
}

const stretch = 3
const height = 24

/**
 * Maakt de lijn weer scherp en tekent hem als een schone streepjescode, voor een gewone lezer. Bij elke geschatte onscherpte
 * (in beeldpunten) zoekt het stap voor stap naar zwarte en witte streepjes die er onscherp net zo uit zouden zien.
 */
export function sharpen({ line, begin, end }: Strip, blur: number): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  const margin = Math.round((end - begin) * 0.08) + 4
  const start = begin - margin
  const count = (end - begin + 2 * margin) * stretch
  const wanted = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const x = Math.max(0, Math.min(line.length - 1.001, start + i / stretch))
    const n = Math.floor(x)
    wanted[i] = line[n] * (1 - x + n) + line[n + 1] * (x - n)
  }
  // Wit en zwart verschillen per plek door de verlichting. Neem ze uit de omgeving.
  const inside = wanted.slice().sort()
  const [low, high] = [inside[Math.floor(count * 0.04)], inside[Math.floor(count * 0.9)]]
  const range = Math.max(1, high - low)
  for (let i = 0; i < count; i++) wanted[i] = Math.max(-0.2, Math.min(1.2, (wanted[i] - low) / range))
  const sigma = blur * stretch
  const reach = Math.ceil(sigma * 2.5)
  const kernel = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)))
  const total = kernel.reduce((a, b) => a + b, 0)
  const smear = (from: Float32Array) => from.map((_, i) => {
    let sum = 0
    for (let k = -reach; k <= reach; k++) sum += from[Math.max(0, Math.min(count - 1, i + k))] * kernel[k + reach]
    return sum / total
  })
  let guess = wanted.slice()
  let ahead = guess
  for (let round = 1; round <= 40; round++) {
    const seen = smear(ahead)
    const change = smear(seen.map((v, i) => wanted[i] - v))
    const next = ahead.map((v, i) => Math.max(0, Math.min(1, v + 1.6 * change[i])))
    const speed = (round - 1) / (round + 2)
    ahead = next.map((v, i) => v + speed * (v - guess[i]))
    guess = next
  }
  const data = new Uint8ClampedArray(count * height * 4).fill(255)
  for (let y = 0; y < height; y++) for (let x = 0; x < count; x++) {
    const n = (y * count + x) * 4
    data[n] = data[n + 1] = data[n + 2] = guess[x] * 255
  }
  return { data, width: count, height }
}

/** Leest een code van dertien cijfers uit de gevonden lijnen. */
export function readEan13(strips: Strip[]): BlurredRead | null {
  let best: BlurredRead | null = null
  for (const { line, begin, end } of strips) {
    const read = readLine(line, begin, end)
    if (read && (!best || read.fit > best.fit)) best = read
    if (best && isCertain(best)) break
  }
  return best
}
