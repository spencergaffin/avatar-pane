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
const CODES = Uint16Array.from(DENSITY, ch => ch.charCodeAt(0))
const CW = 6 // a character cell, in a loop drawing's own units: 10px font, 0.6em wide
const CH = 12

/**
 * One frame on screen: its lines, and where its character cells are. Cell (c, r)
 * has its top-left at ox + c*6*s, oy + r*12*s, in CSS pixels of the box.
 * A frame of a loop also carries its loop's center column (twice it), so it is
 * drawn exactly as the loop draws it (see svg.ts).
 */
export type Placed = { s: number; ox: number; oy: number; lines: string[]; c2?: number }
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
  seed: number
}

/** Between two avatars: the flock opens wide and turns, smoky, with trails. */
export const MURMURATION: FlightStyle = { wave: 0.35, waveAngle: 0.35, swirl: 110, eddy: 240, turn: 0.45, lift: -10, spread: 0.32, spreadY: 0.1, wall: 75, blot: 1.5, birds: 3, scatter: 0.7, pulse: 22, pulseLength: 150, trail: 3, trailGap: 0.018, seed: 3 }
/** Between two states of one avatar: a smaller murmuration. The flock loosens, swirls and trails a little smoke, and stays close. */
export const DRIFT: FlightStyle = { wave: 0.3, waveAngle: 0.35, swirl: 65, eddy: 200, turn: 0.12, lift: -6, spread: 0.1, spreadY: 0.04, wall: 55, blot: 1.4, birds: 3, scatter: 0.35, pulse: 10, pulseLength: 150, trail: 2, trailGap: 0.018, seed: 5 }

// ---- the birds ----

function cells(p: Placed) {
  const xs: number[] = []
  const ys: number[] = []
  const ds: number[] = []
  p.lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c]!
      if (ch === ' ') continue
      const d = DENSITY.indexOf(ch)
      xs.push(p.ox + (c * CW + CW / 2) * p.s)
      ys.push(p.oy + (r * CH + CH / 2) * p.s)
      ds.push(d < 0 ? 6 : d)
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
  let j = 0
  for (let i = 0; i < cs.n; i++) {
    for (let k = 0; k < per[i]!; k++, j++) {
      x[j] = cs.xs[i]!
      y[j] = cs.ys[i]!
      w[j] = cs.ds[i]! / per[i]!
    }
  }
  return { x, y, w }
}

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

/** Each cell's shade in a placed frame, on another grid's cells (rounded to the nearest cell). */
function shadesOn(p: Placed, gx0: number, gy0: number, s: number, c0: number, r0: number, cols: number, rows: number) {
  const out = new Float32Array(cols * rows)
  p.lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c]!
      if (ch === ' ') continue
      const d = DENSITY.indexOf(ch)
      const x = p.ox + (c * CW + CW / 2) * p.s
      const y = p.oy + (r * CH + CH / 2) * p.s
      const gc = Math.round((x - gx0) / (CW * s) - 0.5) - c0
      const gr = Math.round((y - gy0) / (CH * s) - 0.5) - r0
      if (gc >= 0 && gr >= 0 && gc < cols && gr < rows) out[gr * cols + gc] = Math.max(out[gr * cols + gc]!, d < 0 ? 6 : d)
    }
  })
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
 * than a point, so the flock reads as smoke, thinning where it spreads. It lands
 * where transport puts it, and the last stretch settles into `b` exactly.
 *
 * `playing`, if given, is the loop `b` belongs to as it plays up to the landing:
 * the frame it shows `k` frames of the flight before the end (`b` at 0).
 * `leaving`, likewise, is the loop `a` belongs to as it plays on from the
 * takeoff: the frame it would show `k` frames in (`a` at 0). From them the
 * flight reads how each loop is moving, and carries that motion through: every
 * bird takes off moving the way the old drawing moves at its place (a spin goes
 * on spinning, a twist goes on twisting) and eases off as it peels away toward
 * where it lands, and it comes in moving the way the new drawing moves there,
 * so the loop takes over a flock already in its motion. The flock rises into
 * the air and comes down without a jolt, and the first and last stretches blend
 * with the loops themselves as they play, so there is no stop, no pause and no
 * frame held still anywhere from one loop to the next.
 */
export function* flight(a: Placed, b: Placed, count: number, style: FlightStyle, box: Box, playing?: (k: number) => Placed, leaving?: (k: number) => Placed): Generator<void, Placed[], void> {
  const ca = cells(a)
  const cb = cells(b)
  if (!ca.n || !cb.n || count < 3) return [a, b]
  const n = Math.min(IDX - 1, Math.max(ca.n, cb.n) * style.birds)
  const fa = flock(ca, n)
  const fb = flock(cb, n)
  const to = yield* transport(fa.x, fa.y, fb.x, fb.y, 160)
  // how the old loop is moving at each bird as it takes off, and the new one at each bird as it
  // lands: the flock leaves moving the way the drawing moves and arrives moving the way the new
  // one moves, so the motion carries through the whole change with no stop at either end
  const T = count - 1
  const look = 3 // frames over which a loop's motion is read
  const va = leaving ? yield* motionOf(fa.x, fa.y, leaving(look), look, box) : null
  const vb = playing ? yield* motionOf(to.xs, to.ys, playing(look), -look, box) : null
  // a bird keeps its loop's motion for a while, easing off (a fifth of the flight's frames on)
  const keepOn = Math.max(2, T * 0.2)
  const carried = (frames: number) => keepOn * (1 - Math.exp(-frames / keepOn))
  // what each bird carries when it lands: b's shade where it lands, shared by the birds landing there
  const cellOf = (x: number, y: number) => {
    const c = Math.round((x - b.ox) / (CW * b.s) - 0.5)
    const r = Math.round((y - b.oy) / (CH * b.s) - 0.5)
    return r * 4096 + c
  }
  const shadeB = new Map<number, number>()
  b.lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) if (line[c] !== ' ') shadeB.set(r * 4096 + c, Math.max(0, DENSITY.indexOf(line[c]!)) || 6)
  })
  const landing = new Float64Array(n)
  const crowd = new Map<number, number>()
  for (let i = 0; i < n; i++) {
    landing[i] = cellOf(to.xs[i]!, to.ys[i]!)
    crowd.set(landing[i]!, (crowd.get(landing[i]!) ?? 0) + 1)
  }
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
  const times = Array.from({ length: count }, (_, f) => f / (count - 1))
  const field = currentField(box, style.eddy, style.seed, times)
  const v = field.v
  // the trail behind each bird: where it was a few frames ago, fainter the further back
  // (as far back as `trail` steps of `trailGap`, each step fading to 0.55)
  const dt = 1 / (count - 1)
  const back = style.trail > 0 ? Math.max(1, Math.round((style.trail * style.trailGap) / dt)) : 0
  const tw = Array.from({ length: back }, (_, k) => Math.pow(0.55, ((k + 1) * dt) / style.trailGap))
  const keep = 1 / (1 + tw.reduce((p, q) => p + q, 0))
  const hist = Array.from({ length: back + 1 }, () => ({ x: Float32Array.from(fa.x), y: Float32Array.from(fa.y) }))
  const k = style.wall
  const W = box.width, H = box.height
  const frames: Placed[] = [a]
  for (let f = 1; f < count - 1; f++) {
    const t = times[f]!
    const g = smoother(t)
    // how far into the air the flock is: it rises and comes down without a jolt, so at
    // either end the birds move only as the loops move
    const body = Math.sin(Math.PI * t) ** 1.5
    // this frame's grid: the character size goes from a's to b's
    const s = a.s + (b.s - a.s) * g
    const gx0 = a.ox + (b.ox - a.ox) * g
    const gy0 = a.oy + (b.oy - a.oy) * g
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
    const lift = style.lift * body
    const swirl = style.swirl * body * 0.35
    const pulse = style.pulse * body
    const strayX = style.scatter * cellW * body
    const strayY = style.scatter * cellH * 0.5 * body
    const ring = hist[f % hist.length]!
    const now = keep * (body > 0 ? 1 : 1 / keep)
    const out = carried(f)
    const home = carried(T - f)
    for (let i = 0; i < n; i++) {
      let e = (t - takeoff[i]!) / span
      e = e <= 0 ? 0 : e >= 1 ? 1 : e * e * e * (e * (e * 6 - 15) + 10)
      // from where the old loop's motion carries it, to where the new loop's motion brings it in
      const sx = fa.x[i]! + (va ? va.vx[i]! * out : 0)
      const sy = fa.y[i]! + (va ? va.vy[i]! * out : 0)
      const ex = to.xs[i]! - (vb ? vb.vx[i]! * home : 0)
      const ey = to.ys[i]! - (vb ? vb.vy[i]! * home : 0)
      let x = sx + (ex - sx) * e
      let y = sy + (ey - sy) * e
      const rx = (x - cx) * kx, ry = (y - cy) * ky
      x = cx + rx * cos - ry * sin
      y = cy + rx * sin + ry * cos + lift
      if (swirl) {
        field.read(x, y, f)
        x += v.x * swirl
        y += v.y * swirl
      }
      // waves of crowding roll through the flock, as they do through a murmuration
      if (pulse) {
        const push = pulse * Math.sin((2 * Math.PI * (x * qx + y * qy)) / style.pulseLength - 2 * Math.PI * 1.5 * t)
        x += qx * push
        y += qy * push
      }
      // each bird keeps a little room of its own
      x += sk[i]! * strayX
      y += sl[i]! * strayY
      // a soft wall at the box's edges: the flock turns back as it nears one, never cut off
      if (k > 0) {
        if (x > W - k) x = W - k + k * Math.tanh((x - (W - k)) / k)
        else if (x < k) x = k - k * Math.tanh((k - x) / k)
        if (y > H - k) y = H - k + k * Math.tanh((y - (H - k)) / k)
        else if (y < k) y = k - k * Math.tanh((k - y) / k)
      }
      ring.x[i] = x
      ring.y[i] = y
      const w = fa.w[i]! + (wb[i]! - fa.w[i]!) * e
      splat(x, y, w * now)
      // the trail is soft anyway (it is blurred with the rest), so each point goes in its nearest cell
      for (let j = 0; j < back; j++) {
        const h = hist[(f - j - 1 + hist.length * 4) % hist.length]!
        const ix = Math.floor(h.x[i]! / cellW - ox + 0.5)
        const iy = Math.floor(h.y[i]! / cellH - oy + 0.5)
        if (ix >= 0 && iy >= 0 && ix < cols && iy < rows) acc[iy * cols + ix] = acc[iy * cols + ix]! + w * keep * tw[j]!
      }
    }
    // aloft, the flock is soft: a blur as wide as it is high in the air (cells are twice
    // as tall as wide, so half as many rows as columns), a point on the ground
    const sigma = style.blot * body
    if (sigma > 0.05) acc = blur(acc, cols, rows, sigma, sigma / 2)
    // the last stretch settles into b's own shading, as b's loop plays up to the landing,
    // and the first lifts out of a's, as a's loop plays on
    const settle = smoother((t - 0.85) / 0.15)
    const land = settle > 0 ? shadesOn(playing ? playing(count - 1 - f) : b, gx0, gy0, s, c0, r0, cols, rows) : null
    const stay = leaving ? 1 - smoother(t / 0.15) : 0
    const rise = stay > 0 ? shadesOn(leaving!(f), gx0, gy0, s, c0, r0, cols, rows) : null
    const lines: string[] = []
    const codes = new Uint16Array(cols)
    for (let r = 0; r < rows; r++) {
      let end = 0
      for (let c = 0; c < cols; c++) {
        let val = acc[r * cols + c]!
        if (land) val = val * (1 - settle) + land[r * cols + c]! * settle
        if (rise) val = val * (1 - stay) + rise[r * cols + c]! * stay
        const d = val < 0.5 ? 0 : val >= 11.5 ? 12 : Math.round(val)
        codes[c] = CODES[d]!
        if (d) end = c + 1
      }
      lines.push(end ? String.fromCharCode.apply(null, codes.subarray(0, end) as unknown as number[]) : '')
    }
    frames.push({ s, ox: gx0 + c0 * cellW, oy: gy0 + r0 * cellH, lines })
    yield
  }
  frames.push(b)
  return frames
}

/** Runs a generator to its end at once (for tests and tools). */
export function finish<T>(g: Generator<void, T, void>): T {
  for (;;) {
    const r = g.next()
    if (r.done) return r.value
  }
}
