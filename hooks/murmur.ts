// Murmuration: the avatar flies, as a flock, from the pose it is in to another one.
//
// Every character on screen is a few birds carrying its shade. Each bird is given
// a landing place in the new drawing so that neighbours land near each other
// (sliced optimal transport), and flies there through a shared swirling current,
// so the flock moves as one body: it turns, rises and opens out together while
// the change of shape passes through it as a wave, one side first. Each frame of
// the flight is drawn back into characters: where the flock thins it turns to
// light characters, like smoke, and it thickens again as it lands. The first
// frame is exactly the drawing it starts from, the last exactly the one it lands on.
//
// It runs in the mod, while Claude works, so it is written to be quick (a field
// of the current worked out once per flight, typed arrays, native sorts) and
// to give way: `flight` is a generator that yields after each step, and the
// caller lets other work run between steps.

export const DENSITY = ' .,-~:;=!*#$@'
/** Signs that are not in DENSITY, and the one there that fills about as much of its place. (With `o` for a middling one, a face written in it was dark in the air, and lit up as it landed.) */
const LIKE: Record<string, number> = { '\u00b7': 1, '"': 8, '^': 8, '+': 9, x: 9, o: 10, '%': 10 }
/** How dark a character is, 0 to 12: its place in DENSITY, or that of the one it is most like; any other counts as middling. */
export const shadeOf = (ch: string) => {
  const d = DENSITY.indexOf(ch)
  return d >= 0 ? d : LIKE[ch] ?? 6
}
const CODES = Uint16Array.from(DENSITY, ch => ch.charCodeAt(0))
const CW = 6 // a character cell, in a loop drawing's own units: 10px font, 0.6em wide
const CH = 12

/**
 * One frame on screen: its lines, and where its character cells are. Cell (c, r)
 * has its top-left at ox + c*6*s, oy + r*12*s, in CSS pixels of the box.
 * A frame of a loop also carries its loop's center column (twice it), so it is
 * drawn exactly as the loop draws it (see svg.ts).
 */
export type Placed = {
  s: number
  ox: number
  oy: number
  lines: string[]
  c2?: number
  /** Where all of it has just gone into, if it has (see `gone` in skins.ts), in CSS pixels of the box: what comes next comes out of there. */
  hole?: { x: number; y: number }
}
export type Box = { width: number; height: number }

/** Twice the column every row of these frames is centered on (as svg.ts centers a loop). */
export function centerOf(frames: string[]): number {
  let sum = 0
  let n = 0
  for (const f of frames) {
    for (const l of f.split('\n')) {
      const s = l.search(/\S/)
      if (s < 0) continue
      sum += s + l.trimEnd().length
      n++
    }
  }
  return n ? Math.round(sum / n) : 0
}

/** Where a loop's frames land in a box, as buildSvg fits them (xMidYMid meet, 6 units of padding). */
export function placeLoop(frames: string[], box: Box) {
  const rows = frames.reduce((n, f) => Math.max(n, f.split('\n').length), 1)
  const cols = frames.reduce((n, f) => Math.max(n, ...f.split('\n').map(l => l.length)), 1)
  const pad = 6
  const w = cols * CW + pad * 2
  const h = rows * CH + pad * 2
  const s = Math.min(box.width / w, box.height / h)
  const ox = (box.width - w * s) / 2 + pad * s
  const oy = (box.height - h * s) / 2 + pad * s
  const c2 = centerOf(frames)
  const place = (frame: string): Placed => ({ s, ox, oy, lines: frame.split('\n'), c2 })
  // the loop's glow: a blur a fortieth of the drawing's width, in CSS pixels
  return Object.assign(place, { blur: (w / 40) * s })
}

export type FlightStyle = {
  /** Share of the flight over which birds take off, one side of the shape first (a wave through the flock). */
  wave: number
  /** Which way the wave sweeps, in radians (0: left to right). */
  waveAngle: number
  /** How far the swirling current carries a bird mid-flight, in CSS pixels. */
  swirl: number
  /** How large the current's eddies are, in CSS pixels. */
  eddy: number
  /** How far the flock turns about the middle mid-flight, in radians. */
  turn: number
  /** How far the flock rises mid-flight, in CSS pixels (negative: up). */
  lift: number
  /** How far the flock sweeps sideways mid-flight, in CSS pixels (negative: left). */
  sway: number
  /** How much the flock opens out mid-flight, across and up and down (0.3: a third wider). */
  spread: number
  spreadY: number
  /** How near the box's edge the flock starts to turn back, in CSS pixels. */
  wall: number
  /** Faint copies of each bird where it was a moment before (smoke trails), and how far apart in time (share of the flight). */
  trail: number
  trailGap: number
  /** How soft a bird is at the height of the flight, in character widths. */
  blot: number
  /** Birds per character. */
  birds: number
  /** How far a bird strays from its neighbours mid-flight, in characters. */
  scatter: number
  /** How strongly waves of crowding roll through the flock, in CSS pixels, and how far apart they are. */
  pulse: number
  pulseLength: number
  /** So many times the whole flock goes round, the middle of it first, before it lands (negative: the other way), in as many arms as `arms`. */
  whirl?: number
  arms?: number
  /** What it is drawn out into on its way: see WAYS. (`whirl` alone: it only winds up.) */
  drawn?: 'ring' | 'ribbon' | 'plume'
  seed: number
}

/**
 * How every change flies, of state or of avatar: the flock opens wide, turns and rolls in
 * waves, smoky, with trails, and gathers into the new shape.
 */
export const MURMURATION: FlightStyle = { wave: 0.35, waveAngle: 0.35, swirl: 110, eddy: 240, turn: 0.45, lift: -10, sway: 0, spread: 0.32, spreadY: 0.1, wall: 75, blot: 1.5, birds: 3, scatter: 0.7, pulse: 22, pulseLength: 150, trail: 3, trailGap: 0.018, seed: 3 }

/**
 * The figures a flock flies: murmurations of the one kind (wide, smoky, with trails), each
 * with its own shape. Every change flies the next figure, so no two flights in a row look
 * alike.
 */
export const FIGURES: Record<string, FlightStyle> = {
  /** the flock turns about its middle as it opens out */
  swirl: MURMURATION,
  /** it lifts like smoke, the top first, and comes down into the new shape */
  rise: { ...MURMURATION, turn: 0.16, lift: -40, spread: 0.18, spreadY: 0.24, waveAngle: Math.PI / 2, pulse: 18 },
  /** it streams out to one side in a long arc, the leading side first, and swings back */
  sweep: { ...MURMURATION, turn: 0.2, sway: 58, lift: -16, spread: 0.4, spreadY: 0.05 },
  /** it winds round a long way as it goes */
  spiral: { ...MURMURATION, turn: 1.0, spread: 0.2, spreadY: 0.16, swirl: 85, pulse: 14 },
  /** it opens out every way at once, like a bloom, and closes */
  bloom: { ...MURMURATION, turn: 0.08, spread: 0.36, spreadY: 0.3, swirl: 130, eddy: 180, pulse: 12 },
  /** it stretches into a ribbon with long waves rolling through it */
  ribbon: { ...MURMURATION, turn: 0.26, spread: 0.36, spreadY: 0.04, pulse: 36, pulseLength: 210, wave: 0.48 },
}
const ORDER = ['swirl', 'rise', 'sweep', 'spiral', 'bloom', 'ribbon']

/** The figure the `id`-th flight flies: the figures in turn, each pass turning and sweeping the other way, through its own current. */
export function figure(id: number): FlightStyle {
  const base = FIGURES[ORDER[id % ORDER.length]!]!
  const way = (id + Math.floor(id / ORDER.length)) % 2 ? 1 : -1
  const side = Math.floor(id / 2) % 2 ? 1 : -1
  return {
    ...base,
    turn: base.turn * way,
    sway: base.sway * side,
    // a sweep sets off from the side it streams out to
    waveAngle: base.sway ? (side > 0 ? Math.PI : 0) : base.waveAngle,
    seed: base.seed + id,
  }
}

/**
 * The ways out for one that whirls, in turn. All are one body of smoke that goes round on its way: it winds up into arms; it opens into a ring, hollow in the
 * middle; it is drawn out into a long ribbon, with waves running along it, that turns over; or into a plume that winds upwards, wider and wider.
 */
export const WAYS = ['whirl', 'ring', 'ribbon', 'plume'] as const

/** The same figure as smoke that goes round so many times more on its way, this way or that, softer, and with longer trails: the `id`-th time, so that no two in a row are alike (see WAYS). */
export function whirled(id: number, times: number): FlightStyle {
  const f = figure(id), way = WAYS[id % WAYS.length]!
  return { ...f, whirl: times * (Math.floor(id / WAYS.length + id) % 2 ? 1 : -1), arms: 2 + (Math.floor(id / WAYS.length) % 2), ...(way === 'whirl' ? {} : { drawn: way }), turn: f.turn * 0.4, sway: f.sway * 0.5, swirl: f.swirl * 1.15, blot: 1.9, trail: 4, trailGap: 0.02 }
}

/**
 * The share of a flight at each end spent on the ground, where the loops play as they are: the
 * flock takes off from the old loop's own frame at liftoff and lands on the new loop's own
 * frame at touchdown, gathered and still in shape, so at either moment the flock and the loop
 * are one picture, and only the motion changes.
 */
export const GROUND = 0.11

/** How a flock comes out of a hole: what comes first, and the way it takes from there. */
export type Birth = {
  /** Which birds come out first: 'around' (one way after another), 'far' (those with the farthest to go), 'near', 'any'. */
  first: 'around' | 'far' | 'near' | 'any'
  /** Where 'around' begins, in radians, and which way round it goes. */
  from: number
  way: 1 | -1
  /** Over how much of the flight they come out. */
  over: number
  /** How far round the hole they wind on their way, in radians. */
  wind: number
  /** Which way they stream at first, and how far, in CSS pixels. */
  aim: number
  reach: number
}

/**
 * The `n`-th birth: five kinds in turn (a spiral, a fountain, a burst, a stream to one side, a slow bloom), each with its
 * own winding, direction and timing every time, so that no two are alike.
 */
export function birth(n: number): Birth {
  const r = (k: number) => rand(n, k, 5, 41)
  const way = r(0) < 0.5 ? 1 : -1
  const from = r(1) * Math.PI * 2
  const base = { from, way, aim: from, reach: 0 } as const
  switch (n % 5) {
    case 0:
      return { ...base, first: 'around', over: 0.42 + 0.1 * r(2), wind: way * (1.8 + 1.2 * r(3)), reach: 20 }
    case 1: // up out of it, or down, leaning to one side
      return { ...base, first: 'far', over: 0.4 + 0.08 * r(2), wind: way * (0.3 + 0.6 * r(3)), aim: (r(4) < 0.65 ? -1 : 1) * (Math.PI / 2) + (r(5) - 0.5) * 1.1, reach: 120 + 50 * r(6) }
    case 2:
      return { ...base, first: 'any', over: 0.24 + 0.12 * r(2), wind: way * (0.5 + 1.1 * r(3)), reach: 30 * r(6) }
    case 3:
      return { ...base, first: 'around', over: 0.46 + 0.08 * r(2), wind: way * (0.6 + 0.9 * r(3)), aim: (r(4) < 0.5 ? 0 : Math.PI) + (r(5) - 0.5) * 0.9, reach: 130 + 50 * r(6) }
    default:
      return { ...base, first: r(4) < 0.5 ? 'near' : 'far', over: 0.5, wind: way * (2.4 + 1.4 * r(3)), reach: 40 * r(6) }
  }
}

/** A whirl is wider than it is high, by so much, as the box is; and its rim sets off so much later than its middle, as a share of the time in the air. */
const ROUND = 1.2, WINDS = 0.12
/** How much of what it is drawn out into it becomes. */
/** Into a brighter picture than it left, it goes round sooner by up to so much (see `sooner`). */
const SOONER = 1.4
const DRAWN = 0.92
/** From 0 to 1 at one pace, but for the first and the last 0.34 of the way, over which it gets under way and comes to rest. */
const evenly = (t: number, soft = 0.34) => {
  const way = (x: number) => (x < soft ? x ** 3 / soft ** 2 - x ** 4 / (2 * soft ** 3) : x - soft / 2)
  const whole = 1 - soft
  return t < 0.5 ? way(t) / whole : 1 - way(1 - t) / whole
}

// ---- the birds ----

function cells(p: Placed) {
  const xs: number[] = []
  const ys: number[] = []
  const ds: number[] = []
  p.lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c]!
      if (ch === ' ') continue
      xs.push(p.ox + (c * CW + CW / 2) * p.s)
      ys.push(p.oy + (r * CH + CH / 2) * p.s)
      ds.push(shadeOf(ch))
    }
  })
  return { xs, ys, ds, n: xs.length }
}

/** n birds from a frame's cells: heavier cells split into more birds, each carrying its share of the shade. */
function flock(cs: ReturnType<typeof cells>, n: number) {
  const order = cs.ds.map((_, i) => i).sort((a, b) => cs.ds[b]! - cs.ds[a]!)
  const per = new Int32Array(cs.n).fill(Math.floor(n / cs.n))
  const extra = n - per.reduce((a, b) => a + b, 0)
  for (let k = 0; k < extra; k++) per[order[k % order.length]!]!++
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const w = new Float64Array(n)
  const share = new Float64Array(n)
  let j = 0
  for (let i = 0; i < cs.n; i++) {
    for (let k = 0; k < per[i]!; k++, j++) {
      x[j] = cs.xs[i]!
      y[j] = cs.ys[i]!
      w[j] = cs.ds[i]! / per[i]!
      share[j] = per[i]!
    }
  }
  // where each bird is, its shade, and how many birds share its character
  return { x, y, w, share }
}

/** `n` birds that are yet to come out of a hole, but for the few characters still about, which have one each. For now they lie strewn about it, so that each is given a place on its own side. */
function unborn(cs: ReturnType<typeof cells>, n: number, hole: { x: number; y: number }, seed: number) {
  const x = new Float64Array(n), y = new Float64Array(n), w = new Float64Array(n), share = new Float64Array(n).fill(1)
  for (let i = 0; i < n; i++) {
    const a = rand(i, 3, 0, seed) * Math.PI * 2, d = 30 * Math.sqrt(rand(i, 4, 0, seed))
    x[i] = i < cs.n ? cs.xs[i]! : hole.x + d * Math.cos(a)
    y[i] = i < cs.n ? cs.ys[i]! : hole.y + d * Math.sin(a)
    w[i] = i < cs.n ? cs.ds[i]! : 0
  }
  return { x, y, w, share }
}

/** Each character's shade, by its code. */
const SHADE = (() => {
  const t = new Int8Array(256).fill(6)
  for (let i = 0; i < 256; i++) t[i] = shadeOf(String.fromCharCode(i))
  t[32] = 0
  return t
})()

/** Which characters are none of a flock's. */
const STRANGE = Uint8Array.from({ length: 256 }, (_, i) => +(String.fromCharCode(i) in LIKE))

/** The shade of a placed frame's character in a cell (0 where it has none). */
function shadeIn(p: Placed, r: number, c: number) {
  const line = p.lines[r]
  if (!line || c < 0 || c >= line.length) return 0
  const code = line.charCodeAt(c)
  return code < 256 ? SHADE[code]! : 6
}

/** A placed frame's shade at a point, between the four nearest characters, so it changes smoothly as the point moves. */
function shadeAt(p: Placed, x: number, y: number) {
  const gx = (x - p.ox) / (CW * p.s) - 0.5
  const gy = (y - p.oy) / (CH * p.s) - 0.5
  const c = Math.floor(gx), r = Math.floor(gy)
  const fx = gx - c, fy = gy - r
  return (
    (shadeIn(p, r, c) * (1 - fx) + shadeIn(p, r, c + 1) * fx) * (1 - fy) +
    (shadeIn(p, r + 1, c) * (1 - fx) + shadeIn(p, r + 1, c + 1) * fx) * fy
  )
}

/** How many frames a flight takes to come out of the loop it leaves, and to go into the one it lands in. */
const FRAYS = 14, MELTS = 10
/** How high in the air the flock is when its trails are at their longest: sooner, and it lurched as they were all out. */
const TRAILS = 0.9

const IDX = 16384 // birds are numbered below this in a sort key

/**
 * Sliced optimal transport: move a copy of `a` until it has `b`'s shape, so
 * each bird lands where its neighbours land near it. Yields between rounds.
 */
function* transport(ax: Float64Array, ay: Float64Array, bx: Float64Array, by: Float64Array, rounds: number) {
  const n = ax.length
  const xs = Float64Array.from(ax)
  const ys = Float64Array.from(ay)
  const keys = new Float64Array(n)
  const pb = new Float64Array(n)
  for (let it = 0; it < rounds; it++) {
    const th = it * 2.399963 // the golden angle: every direction, evenly
    const dx = Math.cos(th)
    const dy = Math.sin(th)
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < n; i++) {
      const p = xs[i]! * dx + ys[i]! * dy
      keys[i] = p
      if (p < lo) lo = p
      if (p > hi) hi = p
      pb[i] = bx[i]! * dx + by[i]! * dy
    }
    // sort the birds by where they fall along this direction: the place, scaled to
    // whole numbers, and the bird's number under it, in one native sort
    const k = (2 ** 24 - 1) / Math.max(1e-9, hi - lo)
    for (let i = 0; i < n; i++) keys[i] = Math.floor((keys[i]! - lo) * k) * IDX + i
    keys.sort()
    pb.sort()
    for (let r = 0; r < n; r++) {
      const i = keys[r]! % IDX
      const m = pb[r]! - (xs[i]! * dx + ys[i]! * dy)
      xs[i] = xs[i]! + dx * m
      ys[i] = ys[i]! + dy * m
    }
    if (it % 16 === 15) yield
  }
  return { xs, ys }
}

/**
 * Moves each bird from where the transport left it, near b's characters, onto a place of its
 * own among `slots` (one a bird, several to a character): the nearest free one, the birds
 * nearest a character's middle choosing first. Landed, the flock then draws b exactly, with
 * no gaps or clumps: at touchdown it is the new loop's own frame.
 */
function* settleOnto(xs: Float64Array, ys: Float64Array, slots: { x: Float64Array; y: Float64Array }, p: Placed) {
  const n = xs.length
  const cw = CW * p.s, ch = CH * p.s
  const colOf = (x: number) => Math.round((x - p.ox) / cw - 0.5)
  const rowOf = (y: number) => Math.round((y - p.oy) / ch - 0.5)
  const free = new Map<number, number>()
  for (let j = 0; j < n; j++) {
    const key = rowOf(slots.y[j]!) * 4096 + colOf(slots.x[j]!)
    free.set(key, (free.get(key) ?? 0) + 1)
  }
  const order = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const dx = (xs[i]! - p.ox) / cw - 0.5 - colOf(xs[i]!)
    const dy = (ys[i]! - p.oy) / ch - 0.5 - rowOf(ys[i]!)
    order[i] = Math.floor(Math.min(0.999, Math.hypot(dx, dy)) * 1000) * IDX + i
  }
  order.sort()
  for (let k = 0; k < n; k++) {
    const i = order[k]! % IDX
    const x = xs[i]!, y = ys[i]!
    const c0 = colOf(x), r0 = rowOf(y)
    // the nearest cell with room, ring by ring outwards
    for (let ring = 0; ring <= 8; ring++) {
      let best = -1, bestD = Infinity, bc = 0, br = 0
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue
          const key = (r0 + dr) * 4096 + (c0 + dc)
          if (!free.get(key)) continue
          const d = Math.hypot(p.ox + (c0 + dc + 0.5) * cw - x, p.oy + (r0 + dr + 0.5) * ch - y)
          if (d < bestD) (bestD = d), (best = key), (bc = c0 + dc), (br = r0 + dr)
        }
      }
      if (best < 0) continue
      free.set(best, free.get(best)! - 1)
      xs[i] = p.ox + (bc + 0.5) * cw
      ys[i] = p.oy + (br + 0.5) * ch
      break
    }
    if (k % 1024 === 1023) yield
  }
}

/**
 * How a drawing moves, at each of these birds, in CSS pixels a frame: where
 * transport carries the birds into the drawing `frames` frames later, smoothed
 * over the flock (a grid a few characters wide, weighted by the birds in it) so
 * it is the motion of the shape, not of single characters. A negative `frames`
 * reads the motion from a drawing that came before. Yields as transport does.
 */
function* motionOf(x: Float64Array, y: Float64Array, other: Placed, frames: number, box: Box) {
  const n = x.length
  const co = cells(other)
  const vx = new Float64Array(n)
  const vy = new Float64Array(n)
  if (!co.n || !frames) return { vx, vy }
  const fo = flock(co, n)
  const moved = yield* transport(x, y, fo.x, fo.y, 40)
  const step = Math.max(CW * other.s * 3, 8)
  const gw = Math.ceil(box.width / step) + 2
  const gh = Math.ceil(box.height / step) + 2
  const sx = new Float64Array(gw * gh)
  const sy = new Float64Array(gw * gh)
  const sn = new Float64Array(gw * gh)
  const at = (px: number, py: number) => {
    const gx = Math.max(0, Math.min(gw - 1.001, px / step + 0.5))
    const gy = Math.max(0, Math.min(gh - 1.001, py / step + 0.5))
    return [gx, gy] as const
  }
  for (let i = 0; i < n; i++) {
    const [gx, gy] = at(x[i]!, y[i]!)
    const q = Math.floor(gy) * gw + Math.floor(gx)
    sx[q] = sx[q]! + (moved.xs[i]! - x[i]!) / frames
    sy[q] = sy[q]! + (moved.ys[i]! - y[i]!) / frames
    sn[q] = sn[q]! + 1
  }
  // each grid point: the mean of its own and its neighbours' birds
  const mx = new Float64Array(gw * gh)
  const my = new Float64Array(gw * gh)
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      let ax = 0, ay = 0, an = 0
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj
          if (ii < 0 || jj < 0 || ii >= gw || jj >= gh) continue
          const q = jj * gw + ii
          const k = di || dj ? 0.5 : 1
          ax += sx[q]! * k
          ay += sy[q]! * k
          an += sn[q]! * k
        }
      }
      mx[j * gw + i] = an ? ax / an : 0
      my[j * gw + i] = an ? ay / an : 0
    }
  }
  for (let i = 0; i < n; i++) {
    const [gx, gy] = at(x[i]!, y[i]!)
    const ix = Math.floor(gx), iy = Math.floor(gy)
    const fx = gx - ix, fy = gy - iy
    const q = iy * gw + ix
    const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy
    vx[i] = mx[q]! * w00 + mx[q + 1]! * w10 + mx[q + gw]! * w01 + mx[q + gw + 1]! * w11
    vy[i] = my[q]! * w00 + my[q + 1]! * w10 + my[q + gw]! * w01 + my[q + gw + 1]! * w11
    // never faster than two characters a frame: a loop's motion, not a mismatch in transport
    const v = Math.hypot(vx[i]!, vy[i]!)
    if (v > step / 1.5) {
      vx[i] = (vx[i]! * step) / 1.5 / v
      vy[i] = (vy[i]! * step) / 1.5 / v
    }
  }
  return { vx, vy }
}

// ---- a smooth swirling current (curl of 3D value noise), the same for every bird near a place ----

function rand(x: number, y: number, z: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + z * 2246822519 + seed * 3266489917) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
function noise(x: number, y: number, z: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  const c = (dx: number, dy: number, dz: number) => rand(xi + dx, yi + dy, zi + dz, seed)
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  )
}
function curl(x: number, y: number, z: number, seed: number): [number, number] {
  const e = 0.01
  const f = (x: number, y: number) => noise(x, y, z, seed) + 0.5 * noise(x * 2.1, y * 2.1, z * 1.7, seed + 7)
  return [(f(x, y + e) - f(x, y - e)) / (2 * e), -(f(x + e, y) - f(x - e, y)) / (2 * e)]
}

/**
 * The current over the box at each frame's time, on a grid a fifth of an eddy
 * apart, read between grid points: the same current as working it out for
 * every bird, for a sliver of the time. A grid point is worked out only when a
 * bird first comes near it. `read` leaves the current at a place in `v`.
 */
function currentField(box: Box, eddy: number, seed: number, times: number[]) {
  const step = 0.2
  const margin = 0.6 // a bird can be carried a little past the box
  const x0 = -margin, y0 = -margin
  const nx = Math.ceil((box.width / eddy + 2 * margin) / step) + 2
  const ny = Math.ceil((box.height / eddy + 2 * margin) / step) + 2
  const size = nx * ny * times.length
  const vx = new Float32Array(size)
  const vy = new Float32Array(size)
  const known = new Uint8Array(size)
  const v = { x: 0, y: 0 }
  const read = (x: number, y: number, frame: number) => {
    let gx = (x / eddy - x0) / step
    let gy = (y / eddy - y0) / step
    gx = gx < 0 ? 0 : gx > nx - 1.001 ? nx - 1.001 : gx
    gy = gy < 0 ? 0 : gy > ny - 1.001 ? ny - 1.001 : gy
    const i = Math.floor(gx), j = Math.floor(gy)
    const fx = gx - i, fy = gy - j
    const q = (frame * ny + j) * nx + i
    if (!(known[q] && known[q + 1] && known[q + nx] && known[q + nx + 1])) {
      const z = times[frame]! * 1.3
      for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const k = q + dj * nx + di
        if (known[k]) continue
        const [cxv, cyv] = curl(x0 + (i + di) * step, y0 + (j + dj) * step, z, seed)
        vx[k] = cxv
        vy[k] = cyv
        known[k] = 1
      }
    }
    const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy
    v.x = vx[q]! * w00 + vx[q + 1]! * w10 + vx[q + nx]! * w01 + vx[q + nx + 1]! * w11
    v.y = vy[q]! * w00 + vy[q + 1]! * w10 + vy[q + nx]! * w01 + vy[q + nx + 1]! * w11
  }
  return { read, v }
}

const smoother = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10))

/** A Gaussian blur of a grid, sx columns and sy rows wide, keeping its total. */
function blur(src: Float32Array, cols: number, rows: number, sx: number, sy: number) {
  const kernel = (sg: number) => {
    const r = Math.max(1, Math.ceil(sg * 2.5))
    const k = Array.from({ length: r * 2 + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sg * sg)))
    const sum = k.reduce((p, q) => p + q, 0)
    return { r, k: k.map(v => v / sum) }
  }
  const kx = kernel(sx), ky = kernel(sy)
  const mid = new Float32Array(src.length)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = src[r * cols + c]!
      if (!v) continue
      for (let i = -kx.r; i <= kx.r; i++) {
        const cc = c + i
        if (cc >= 0 && cc < cols) mid[r * cols + cc] = mid[r * cols + cc]! + v * kx.k[i + kx.r]!
      }
    }
  }
  const out = new Float32Array(src.length)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = mid[r * cols + c]!
      if (!v) continue
      for (let i = -ky.r; i <= ky.r; i++) {
        const rr = r + i
        if (rr >= 0 && rr < rows) out[rr * cols + c] = out[rr * cols + c]! + v * ky.k[i + ky.r]!
      }
    }
  }
  return out
}

/**
 * The frames of a flight from `a` to `b`, `count` of them (the first is `a`, the
 * last is `b`), drawn in `box`. A generator: it yields after each step of work
 * (a few milliseconds each) and returns the frames.
 *
 * The flock moves as one body (it turns, rises and swells together, and the
 * current carries neighbours alike), while the change of shape passes through it
 * as a wave, one side first. In the air each bird is a soft blot of shade rather
 * than a point, so the flock reads as smoke, thinning where it spreads. Every
 * bird lands on a place of its own, so the landed flock draws its loop exactly.
 *
 * `playing`, if given, is the loop `b` belongs to as it plays up to the landing:
 * the frame it shows `k` frames of the flight before the end (`b` at 0).
 * `leaving`, likewise, is the loop `a` belongs to as it plays on from the
 * takeoff: the frame it would show `k` frames in (`a` at 0). From them the
 * flight reads how each loop is moving, and carries that motion through: every
 * bird takes off moving the way the old drawing moves at its place (a spin goes
 * on spinning, a twist goes on twisting) and eases off as it peels away toward
 * where it lands, and it comes in moving the way the new drawing moves there,
 * so the loop takes over a flock already in its motion. For the first and last
 * GROUND of the flight the loops themselves play: the flock leaves the old one's
 * frame at liftoff and lands on the new one's at touchdown, gathered and in shape
 * (its spread, turn, smoke and trails all rise from nothing and die away to
 * nothing), so neither end needs a fade, and there is no stop, no pause and no
 * frame held still anywhere from one loop to the next.
 *
 * Out of a hole that all has gone into (`hole` in Placed), the birds are not there to begin with: they
 * come out of it one after another, the way `born` has it. What is still to be seen then, the stars far behind, is no part of
 * the flock: they stay where they are (see `standing`), and any that what it lands on has nothing in place of goes out on the way.
 */
export function* flight(a: Placed, b: Placed, count: number, style: FlightStyle, box: Box, playing?: (k: number) => Placed, leaving?: (k: number) => Placed, born: Birth = birth(0)): Generator<void, Placed[], void> {
  const T = count - 1
  // frames on the ground at each end, and the loops' own frames the flock leaves and lands on
  const up = leaving && T > 8 ? (a.hole ? OUT : grounded(T)) : 0
  const down = playing && T > 8 ? grounded(T) : 0
  const from = up ? leaving!(up) : a
  const into = down ? playing!(down) : b
  const hole = from.hole
  // the stars, if both drawings lie on the same cells: where, how bright, and when they go out, if they do (when the flock first covers them, or by then)
  const stars: { r: number; c: number; shade: number; out: number }[] = []
  if (hole && alike(from, into)) {
    from.lines.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) if (line[c] !== ' ') stars.push({ r, c, shade: shadeOf(line[c]!), out: (into.lines[r]?.[c] ?? ' ') !== ' ' ? Infinity : 0.35 + 0.5 * rand(r, c, 6, style.seed) })
    })
  }
  const ca = cells(stars.length ? { ...from, lines: [] } : from)
  const cb = cells(stars.length ? { ...into, lines: into.lines.map((l, r) => [...l].map((ch, c) => (ch === from.lines[r]?.[c] ? ' ' : ch)).join('')) } : into)
  if ((!ca.n && !hole) || !cb.n || count < 3) return [a, b]
  const n = Math.min(IDX - 1, Math.max(ca.n, cb.n) * style.birds)
  const fa = hole ? unborn(ca, n, hole, style.seed) : flock(ca, n)
  const fb = flock(cb, n)
  const to = yield* transport(fa.x, fa.y, fb.x, fb.y, 160)
  yield* settleOnto(to.xs, to.ys, fb, into)
  // how the old loop is moving at each bird as it takes off, and the new one at each bird as it
  // lands: the flock leaves moving the way the drawing moves and arrives moving the way the new
  // one moves, so the motion carries through the whole change with no stop at either end
  const look = 3 // frames over which a loop's motion is read
  const va = leaving && !hole ? yield* motionOf(fa.x, fa.y, leaving(up + look), look, box) : null
  const vb = playing ? yield* motionOf(to.xs, to.ys, playing(down + look), -look, box) : null
  // a bird keeps its loop's motion for a while, easing off (a fifth of the flight's frames on)
  const keepOn = Math.max(2, T * 0.2)
  const carried = (frames: number) => keepOn * (1 - Math.exp(-frames / keepOn))
  // what each bird carries when it lands: b's shade where it lands, shared by the birds landing there
  const cellOf = (x: number, y: number) => {
    const c = Math.round((x - into.ox) / (CW * into.s) - 0.5)
    const r = Math.round((y - into.oy) / (CH * into.s) - 0.5)
    return r * 4096 + c
  }
  const shadeB = new Map<number, number>()
  into.lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) if (line[c] !== ' ') shadeB.set(r * 4096 + c, shadeOf(line[c]!))
  })
  const landing = new Float64Array(n)
  const crowd = new Map<number, number>()
  for (let i = 0; i < n; i++) {
    landing[i] = cellOf(to.xs[i]!, to.ys[i]!)
    crowd.set(landing[i]!, (crowd.get(landing[i]!) ?? 0) + 1)
  }
  const sharing = new Float64Array(n)
  for (let i = 0; i < n; i++) sharing[i] = crowd.get(landing[i]!)!
  // each bird's shade on its way out: until it takes off, the old loop's shade where it stands,
  // as that loop plays on, so the part of the flock still waiting goes on moving as the loop did
  const wa = Float64Array.from(fa.w)
  const wx = Math.cos(style.waveAngle), wy = Math.sin(style.waveAngle)
  let p0 = Infinity
  let p1 = -Infinity
  for (let i = 0; i < n; i++) {
    const p = fa.x[i]! * wx + fa.y[i]! * wy
    p0 = Math.min(p0, p)
    p1 = Math.max(p1, p)
  }
  // each bird: where it starts and lands, its shade at each end, when it takes off, and its own stray
  const wb = new Float64Array(n)
  const u = new Float64Array(n)
  const jit = new Float64Array(n)
  const sk = new Float64Array(n)
  const sl = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    wb[i] = (shadeB.get(landing[i]!) ?? 0) / crowd.get(landing[i]!)!
    u[i] = (fa.x[i]! * wx + fa.y[i]! * wy - p0) / Math.max(1, p1 - p0)
    jit[i] = rand(i, 0, 0, style.seed)
    sk[i] = rand(i, 1, 0, style.seed) * 2 - 1
    sl[i] = rand(i, 2, 0, style.seed) * 2 - 1
  }
  const cx = box.width / 2, cy = box.height / 2
  const qa = style.waveAngle + 0.9
  const qx = Math.cos(qa), qy = Math.sin(qa)
  const span = 1 - style.wave - 0.04
  const takeoff = new Float64Array(n)
  for (let i = 0; i < n; i++) takeoff[i] = u[i]! * style.wave + jit[i]! * 0.04
  // out of a hole: when each comes out, and how long it then has
  let time = span
  if (hole) {
    time = 1 - born.over - 0.05
    let far = 1
    for (let i = 0; i < n; i++) far = Math.max(far, Math.hypot(to.xs[i]! - hole.x, to.ys[i]! - hole.y))
    for (let i = 0; i < n; i++) {
      const dx = to.xs[i]! - hole.x, dy = to.ys[i]! - hole.y
      const turn = (((Math.atan2(dy, dx) - born.from) * born.way) / (2 * Math.PI) + 4) % 1
      const d = Math.hypot(dx, dy) / far
      const rank = born.first === 'around' ? 0.75 * turn + 0.25 * sk[i]! ** 2 : born.first === 'far' ? 1 - d : born.first === 'near' ? d : (sl[i]! + 1) / 2
      takeoff[i] = rank * born.over + jit[i]! * 0.05 - 0.035 // the first of them right away
      if (i >= ca.n) {
        fa.x[i] = hole.x
        fa.y[i] = hole.y
      }
    }
  }
  const times = Array.from({ length: count }, (_, f) => f / (count - 1))
  const field = currentField(box, style.eddy, style.seed, times)
  const v = field.v
  // the trail behind each bird: where it was a few frames ago, fainter the further back
  // (as far back as `trail` steps of `trailGap`, each step fading to 0.55)
  const dt = 1 / (count - 1)
  const back = style.trail > 0 ? Math.max(1, Math.round((style.trail * style.trailGap) / dt)) : 0
  const tw = Array.from({ length: back }, (_, k) => Math.pow(0.55, ((k + 1) * dt) / style.trailGap))
  const tsum = tw.reduce((p, q) => p + q, 0)
  const hist = Array.from({ length: back + 1 }, () => ({ x: Float32Array.from(fa.x), y: Float32Array.from(fa.y) }))
  const k = style.wall
  const W = box.width, H = box.height
  // into a brighter picture than it left, it goes round sooner, while it is still thin smoke: at the end, as all that light comes together, it would seem to rush
  const light = (p: Placed) => p.lines.reduce((n, l) => { for (const ch of l) n += shadeOf(ch); return n }, 0)
  const sooner = style.whirl ? Math.max(1, Math.min(SOONER, Math.sqrt(light(into) / Math.max(1, light(from))))) : 1
  const frames: Placed[] = [a]
  // on the ground, the old loop plays on up to the liftoff, the frame the flock leaves
  for (let f = 1; f <= up; f++) frames.push(f < up ? leaving!(f) : from)
  for (let f = up + 1; f < T - down; f++) {
    const was = leaving ? leaving(f) : null
    const will = playing ? playing(T - f) : null
    // how far through its time in the air the flock is
    const air = (f - up) / (T - up - down)
    const g = smoother(air)
    // how far into the air the flock is: it rises and comes down without a jolt, and on the
    // ground at either end the birds move only as the loops move
    // (without a lurch at either end: it lifts off softly, and glides into the new shape, it doesn't fall into it. Out of a hole it bursts, and that has its own way.)
    const body = hole ? Math.sin(Math.PI * air) ** 1.5 : smoother(Math.min(1, air / 0.65)) * (1 - smoother(Math.max(0, (air - 0.4) / 0.6)))
    // this frame's grid: the character size goes from the old loop's to the new one's
    // (where one of them is written much finer, that is only near the ground: in the air it would be but a great many more characters)
    const fine = into.s * FINER < from.s ? smoother(Math.max(0, (air - 0.65) / 0.35)) : from.s * FINER < into.s ? smoother(Math.min(1, air / 0.35)) : g
    const s = from.s + (into.s - from.s) * fine
    const gx0 = from.ox + (into.ox - from.ox) * fine
    const gy0 = from.oy + (into.oy - from.oy) * fine
    const cellW = CW * s, cellH = CH * s
    const c0 = -Math.ceil(gx0 / cellW) - 1
    const r0 = -Math.ceil(gy0 / cellH) - 1
    const cols = Math.ceil(W / cellW) + 3
    const rows = Math.ceil(H / cellH) + 3
    let acc = new Float32Array(cols * rows)
    const ox = gx0 / cellW + 0.5 + c0
    const oy = gy0 / cellH + 0.5 + r0
    const splat = (x: number, y: number, w: number) => {
      const gx = x / cellW - ox
      const gy = y / cellH - oy
      const ix = Math.floor(gx), iy = Math.floor(gy)
      const fx = gx - ix, fy = gy - iy
      const q = iy * cols + ix
      if (ix >= 0 && iy >= 0 && ix + 1 < cols && iy + 1 < rows) {
        acc[q] = acc[q]! + w * (1 - fx) * (1 - fy)
        acc[q + 1] = acc[q + 1]! + w * fx * (1 - fy)
        acc[q + cols] = acc[q + cols]! + w * (1 - fx) * fy
        acc[q + cols + 1] = acc[q + cols + 1]! + w * fx * fy
      }
    }
    // the whole flock turns, opens out and rises together, and is carried by the current
    const kx = 1 + style.spread * body
    const ky = 1 + style.spreadY * body
    const cos = Math.cos(style.turn * body), sin = Math.sin(style.turn * body)
    // a whirl: how far round the middle of it is, and how much of one it is just now
    const whirl = (style.whirl ?? 0) * 2 * Math.PI, spun = 1 - (1 - air) ** sooner, wound = whirl ? Math.sin(Math.PI * smoother(spun)) ** 2 : 0
    const shaped = style.drawn ? DRAWN * smoother(Math.min(1, spun / 0.46)) * (1 - smoother(Math.max(0, (spun - 0.46) / 0.54))) : 0, round = whirl * evenly(Math.max(0, Math.min(1, (spun - 0.07) / 0.88)))
    const lift = style.lift * body
    const sway = style.sway * body
    const swirl = style.swirl * body * 0.35
    const pulse = style.pulse * body
    const strayX = style.scatter * cellW * body
    const strayY = style.scatter * cellH * 0.5 * body
    const ring = hist[f % hist.length]!
    // a bird and its trail together weigh what the bird does. The trail grows as the flock rises
    // and shrinks away as it comes down, so none of the shapes it flew lingers as it lands
    const trailing = smoother(Math.min(1, body / (hole ? 0.25 : TRAILS))) / (1 + tsum)
    const now = 1 - trailing * tsum
    const out = carried(f - up)
    const home = carried(T - down - f)
    for (let i = 0; i < n; i++) {
      const gone = (air - takeoff[i]!) / (hole ? time : span)
      // out of a hole they shoot, and slow down as they come in; otherwise they set off as softly as they land
      let e = gone <= 0 ? 0 : gone >= 1 ? 1 : hole ? 1 - (1 - gone) ** 2.6 * (1 + 1.6 * gone) : smoother(gone ** 0.8)
      if (hole && i >= ca.n && gone <= 0) {
        // not out yet
        ring.x[i] = hole.x
        ring.y[i] = hole.y
        continue
      }
      // from where the old loop's motion carries it, to where the new loop's motion brings it in
      const sx = fa.x[i]! + (va ? va.vx[i]! * out : 0)
      const sy = fa.y[i]! + (va ? va.vy[i]! * out : 0)
      const ex = to.xs[i]! - (vb ? vb.vx[i]! * home : 0)
      const ey = to.ys[i]! - (vb ? vb.vy[i]! * home : 0)
      let x = sx + (ex - sx) * e
      let y = sy + (ey - sy) * e
      if (hole) {
        // winding round the hole, and streaming off one way first
        const rest = (1 - e) ** 1.4 * born.wind, c = Math.cos(rest), s = Math.sin(rest), hx = x - hole.x, hy = y - hole.y
        const off = born.reach * 4 * e * (1 - e) * (0.55 + 0.45 * jit[i]!)
        x = hole.x + hx * c - hy * s + Math.cos(born.aim) * off
        y = hole.y + hx * s + hy * c + Math.sin(born.aim) * off
      }
      let rx = (x - cx) * kx, ry = (y - cy) * ky
      if (style.drawn === 'ribbon' || style.drawn === 'plume') {
        // (drawn out first, and then all of it goes round)
        const [wx, wy] = style.drawn === 'ribbon'
          ? [rx * 0.86, 58 * Math.sin(rx / 88 - 1.4 * round) + ry * 0.26]
          : [(52 - ry * 0.3) * Math.sin(rx / 125 + ry / 62 + 1.5 * round), ry * 0.98 - 6]
        rx += (wx - rx) * shaped
        ry += (wy - ry) * shaped
        if (style.drawn === 'ribbon') [rx, ry] = [rx * Math.cos(round) - ry * Math.sin(round), rx * Math.sin(round) + ry * Math.cos(round)]
      } else if (whirl) {
        // The nearer to the middle, the sooner it is under way: so it winds up into arms, and by the time it lands all of it has come round.
        const far = Math.hypot(rx, ry * ROUND), late = Math.min(1, far / 300) * WINDS, t = Math.max(0, Math.min(1, (spun - 0.07 - late) / (0.92 - WINDS)))
        const on = Math.atan2(ry * ROUND, rx) + whirl * evenly(t)
        const a = on + wound * 0.34 * Math.sin(style.arms! * on - Math.sign(whirl) * (far / 42)), r = far * (1 - 0.4 * wound)
        // (a ring is the same with its middle pushed out, and three soft swells that run round it)
        const at = style.drawn ? r + (118 + 0.3 * Math.min(260, far) + 13 * Math.sin(3 * on - 2 * round) - r) * shaped : r
        rx = at * Math.cos(a)
        ry = (at * Math.sin(a)) / ROUND
      }
      x = cx + rx * cos - ry * sin + sway
      y = cy + rx * sin + ry * cos + lift
      if (swirl) {
        field.read(x, y, f)
        x += v.x * swirl
        y += v.y * swirl
      }
      // waves of crowding roll through the flock, as they do through a murmuration
      if (pulse) {
        const push = pulse * Math.sin((2 * Math.PI * (x * qx + y * qy)) / style.pulseLength - 2 * Math.PI * 1.5 * air)
        x += qx * push
        y += qy * push
      }
      // each bird keeps a little room of its own
      x += sk[i]! * strayX
      y += sl[i]! * strayY
      // a soft wall at the box's edges: the flock turns back as it nears one, never cut off
      if (k > 0) {
        if (x > W - k) x = W - k + (k - 18) * Math.tanh((x - (W - k)) / k)
        else if (x < k) x = k - (k - 18) * Math.tanh((k - x) / k)
        if (y > H - k) y = H - k + (k - 18) * Math.tanh((y - (H - k)) / k)
        else if (y < k) y = k - (k - 18) * Math.tanh((k - y) / k)
      }
      ring.x[i] = x
      ring.y[i] = y
      if (e <= 0 && was) wa[i] = shadeAt(was, sx, sy) / fa.share[i]!
      // and on its way in, as it comes down, the new loop's where it lands, as that loop plays up
      // to the landing, so the part of the flock already down moves as the new loop does
      let wIn = wb[i]!
      if (e > 0.7 && will) wIn += (shadeAt(will, ex, ey) / sharing[i]! - wIn) * smoother((e - 0.7) / 0.3)
      const w = hole && i >= ca.n ? wIn * Math.min(1, gone / 0.045) : wa[i]! + (wIn - wa[i]!) * e
      splat(x, y, w * now)
      // the trail is soft anyway (it is blurred with the rest), so each point goes in its nearest cell
      for (let j = 0; trailing > 0 && j < back; j++) {
        const h = hist[(f - j - 1 + hist.length * 4) % hist.length]!
        const ix = Math.floor(h.x[i]! / cellW - ox + 0.5)
        const iy = Math.floor(h.y[i]! / cellH - oy + 0.5)
        if (ix >= 0 && iy >= 0 && ix < cols && iy < rows) acc[iy * cols + ix] = acc[iy * cols + ix]! + w * trailing * tw[j]!
      }
    }
    // aloft, the flock is soft: a blur as wide as it is high in the air (cells are twice
    // as tall as wide, so half as many rows as columns), a point on the ground
    const sigma = style.blot * body
    if (sigma > 0.05) acc = blur(acc, cols, rows, sigma, sigma / 2)
    for (const star of stars) {
      const q = (star.r - r0) * cols + (star.c - c0)
      if (star.out < Infinity && (acc[q]! > star.shade || air > star.out)) star.out = -1
      if (star.out > 0) acc[q] = Math.max(acc[q]!, star.shade)
    }
    // It softens as it leaves the one loop and sharpens as it comes to the other, little by little: for a few frames it is part flock, part that very loop as it plays.
    const near = hole ? null : f - up < FRAYS ? was : T - down - f < MELTS ? will : null
    if (near) {
      const w = smoother(near === was ? (f - up) / FRAYS : (T - down - f) / MELTS)
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) acc[r * cols + c] = acc[r * cols + c]! * w + shadeAt(near, gx0 + (c + 0.5 + c0) * cellW, gy0 + (r + 0.5 + r0) * cellH) * (1 - w)
    }
    // Some of a picture's signs are none of a flock's (see LIKE). Near the ground they turn up where they belong, once it is about as light there: or her face came in too bright, and went dimmer as it landed.
    const own = hole ? null : f - up < 2 * FRAYS ? was : T - down - f < 2 * MELTS ? will : null
    const lines: string[] = []
    const codes = new Uint16Array(cols)
    for (let r = 0; r < rows; r++) {
      let end = 0
      for (let c = 0; c < cols; c++) {
        const val = acc[r * cols + c]!
        const d = val < 0.5 ? 0 : val >= 11.5 ? 12 : Math.round(val)
        codes[c] = CODES[d]!
        if (own && d > 6) {
          const sign = own.lines[Math.floor((gy0 + (r + 0.5 + r0) * cellH - own.oy) / (CH * own.s))]?.charCodeAt(Math.floor((gx0 + (c + 0.5 + c0) * cellW - own.ox) / (CW * own.s))) ?? 32
          if (STRANGE[sign] && Math.abs(SHADE[sign]! - d) < 2) codes[c] = sign
        }
        if (d) end = c + 1
      }
      lines.push(end ? String.fromCharCode.apply(null, codes.subarray(0, end) as unknown as number[]) : '')
    }
    frames.push({ s, ox: gx0 + c0 * cellW, oy: gy0 + r0 * cellH, lines })
    yield
  }
  // on the ground, the flock lands on the new loop's frame at touchdown, which plays on into the landing
  for (let f = Math.max(up + 1, T - down); f < T; f++) frames.push(f > T - down ? playing!(T - f) : into)
  frames.push(b)
  return frames
}

/** What a flight leaves or comes to, by the frame it shows: ms from the takeoff, or for what it comes to, ms since that began (before that, what would have led up to it). */
export type End = (ms: number) => Placed

export type Flight = {
  /** Its frames, each `ms` long, from the takeoff on. A few at the end are the new loop's own, for the change-over. */
  frames: Placed[]
  ms: number
  /** When it is over. */
  length: number
  /** When it touches down: the loop it comes to begins then, under it. */
  lands: number
  /** What is seen at a moment from the takeoff on, the loop it comes to included. */
  at: End
  /** It is a shift: nothing is in the air. */
  shifts?: boolean
  /** What stands still behind it from beginning to end: so it can be drawn once, as the loops have it. */
  still?: Placed
  /** What is behind the one it leaves, and the one it comes to, and has no part in the flock: that fades out as it takes off, and in until it lands. */
  behind?: { from?: Placed; into?: Placed; /** The first frame in the air. */ lifts: number }
}

/** A frame parted in two: what is written in `signs`, which is what is behind, and all else. */
function parted(p: Placed, signs: string | undefined): { behind?: Placed; before: Placed } {
  if (!signs) return { before: p }
  const its = signs.replace(/[\]\\^-]/g, '\\$&'), all = new RegExp(`[${its}]`, 'g'), other = new RegExp(`[^${its}]`, 'g')
  return { behind: { ...p, lines: p.lines.map(l => l.replace(other, ' ').trimEnd()) }, before: { ...p, lines: p.lines.map(l => l.replace(all, ' ').trimEnd()) } }
}

const COUNT = 91 // 3 s
/** So many times smaller are the characters of a loop that is written much finer than another. */
const FINER = 1.5
/** A longer one: out of the hole that "done" went into, back to "idle". Nothing waits for that. */
export const LONG = 121 // 4 s
/** How much more there is to work out for a longer one. */
export const LONGER = LONG / COUNT
const MS = 1000 / 30
const MORE = 3

/**
 * Out of a hole that all has just gone into, that is next to nothing. The app has what is up and the flight over it a little out of step,
 * by how long each was on its way: a flight that began with the last of what goes in showed it shrink, and then again.
 */
const OUT = 2 // frames
/** How long it is before the first of the flock comes out, in ms. */
export const COMES = OUT * MS
/** The frames on the ground at each end of a flight that is `T` frames long: a longer one has no more of them, it is longer in the air. */
const grounded = (T: number) => Math.round(GROUND * Math.min(T, COUNT - 1))
/** When a flight of the usual length lands, in ms. */
export const USUAL = (COUNT - 1 - grounded(COUNT - 1)) * MS

/**
 * Works out the `id`-th flight from whatever `from` shows to a loop; out of a hole, it is the `births`-th birth. A generator, as `flight` is.
 * `signs`: what is behind the one and the other is written in (see `behind` in skins.ts).
 */
export function* murmuration(from: End, to: End, id: number, box: Box, births = id, count = COUNT, signs: { from?: string; into?: string } = {}, whirls = 0): Generator<void, Flight, void> {
  const T = count - 1
  const down = grounded(T)
  // the middle of a frame's time, so that a frame that ends or begins just then is no question
  const kept = new Map<string, Placed>() // (each is asked for many times over)
  const once = (key: string, make: () => Placed) => kept.get(key) ?? (kept.set(key, make()), kept.get(key)!)
  const leaves = (k: number) => from(k * MS + MS / 4), comes = (k: number) => to((down - k) * MS + MS / 4)
  const leaving = signs.from ? (k: number) => once(`a${k}`, () => parted(leaves(k), signs.from).before) : leaves
  const playing = signs.into ? (k: number) => once(`b${k}`, () => parted(comes(k), signs.into).before) : comes
  const still = standing(leaving(OUT), playing(down))
  const frames = yield* flight(leaving(0), playing(0), count, whirls ? whirled(id, whirls) : figure(id), box, playing, leaving, birth(births))
  for (let k = 1; k <= MORE; k++) frames.push(playing(-k))
  const lands = (T - down) * MS
  const length = (T + MORE - 1) * MS
  return { frames, ms: MS, length, lands, at: ms => (ms < length ? frames[Math.max(0, Math.floor(ms / MS + 1e-6))]! : to(ms - lands)), ...(still ? { still } : {}), ...(signs.from || signs.into ? { behind: { from: parted(leaves(0), signs.from).behind, into: parted(comes(0), signs.into).behind, lifts: (leaving(0).hole ? OUT : grounded(T)) + 1 } } : {}) }
}

/** Of a frame in which all has gone into a hole, what is left (the stars) and has something in its place in the frame landed on, too: a star again, or what hides it. */
function standing(from: Placed, into: Placed): Placed | null {
  if (!from.hole || !alike(from, into)) return null
  return { ...from, lines: from.lines.map((l, r) => [...l].map((ch, c) => ((into.lines[r]?.[c] ?? ' ') === ' ' ? ' ' : ch)).join('').trimEnd()) }
}

/** Whether two frames lie on the very same character cells. */
const alike = (a: Placed, b: Placed) => Math.abs(a.s - b.s) < 1e-6 && Math.abs(a.ox - b.ox) < 0.01 && Math.abs(a.oy - b.oy) < 0.01

/**
 * From one loop to another that is much the same picture, with nothing taking off: each character
 * goes from the shade it has in the one to the shade it has in the other, while both play on. It goes
 * through the picture in patches that wind round its middle, so that at no moment two pictures show
 * at once. A little shorter than a flight, so that it goes in one drawing; null if the two don't lie on the same cells.
 */
export function* shift(from: End, to: End): Generator<void, Flight | null, void> {
  const T = SHIFTS - 1
  const up = EDGE
  const lands = (T - up) * MS
  const leaving = (k: number) => from(k * MS + MS / 4)
  const playing = (k: number) => to((k - T + up) * MS + MS / 4)
  if (!alike(leaving(0), playing(T))) return null
  const frames: Placed[] = []
  for (let k = 0; k <= T + MORE; k++) {
    if (k <= up || k >= T - up) {
      frames.push(k <= up ? leaving(k) : playing(k))
      continue
    }
    const a = leaving(k)
    const b = playing(k)
    if (!alike(a, b)) return null
    const t = (k - up) / (T - 2 * up)
    const rows = Math.max(a.lines.length, b.lines.length)
    const cols = Math.max(...a.lines.map(l => l.length), ...b.lines.map(l => l.length))
    const lines: string[] = []
    for (let r = 0; r < rows; r++) {
      const p = a.lines[r] ?? ''
      const q = b.lines[r] ?? ''
      let line = ''
      for (let c = 0; c < cols; c++) {
        const x = p[c] ?? ' '
        const y = q[c] ?? ' '
        if (x === y) {
          line += x
          continue
        }
        const X = c / cols - 0.5
        const Y = r / rows - 0.5
        const round = Math.atan2(Y, X)
        const out = Math.hypot(X, Y)
        const late = 0.5 + 0.3 * Math.sin(2 * round + 7 * out - 1.2 * t) + 0.2 * Math.sin(3 * round - 9 * out - 1.2 * t + 1.7)
        const e = Math.min(1, Math.max(0, (t - PATCHY * late) / (1 - PATCHY)))
        const mix = e * e * (3 - 2 * e)
        const shade = Math.round(shadeOf(x) * (1 - mix) + shadeOf(y) * mix)
        const nearer = mix < 0.5 ? x : y
        line += shade === shadeOf(nearer) ? nearer : DENSITY[shade]!
      }
      lines.push(line.trimEnd())
    }
    frames.push({ s: b.s, ox: b.ox, oy: b.oy, lines, c2: b.c2 })
    if (k % 6 === 0) yield
  }
  const length = (T + MORE - 1) * MS
  return { frames, ms: MS, length, lands, at: ms => (ms < length ? frames[Math.max(0, Math.floor(ms / MS + 1e-6))]! : to(ms - lands)), shifts: true }
}
const SHIFTS = 67 // 2.2 s
const EDGE = 6 // so many frames at each end are the loops' own
/** When a shift has come to the loop it ends in, in ms (the middle of that frame's time: see `leaving`). */
export const SHIFTED = (SHIFTS - 1 - EDGE) * MS + MS / 4
/** How much of a shift goes by between the first patch of it and the last, 0 to 1. */
const PATCHY = 0.45

/** Runs a generator to its end at once (for tests and tools). */
export function finish<T>(g: Generator<void, T, void>): T {
  for (;;) {
    const r = g.next()
    if (r.done) return r.value
  }
}
