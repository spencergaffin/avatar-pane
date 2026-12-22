/**
 * Bakes the black hole (`/avatar black-hole`): node tools/bake-black-hole.mjs [state ...]
 *
 * It is the donut, flattened into a ring of dust around a black hole: a solid ring, lit from above
 * as the donut is, and seen along the paths light really takes there (Schwarzschild's; lengths are
 * in the hole's own radius). That is what lifts the ring's far side into an arch over the hole, and
 * what draws the thin ring of light inside it. The side that comes toward you is the brighter one.
 * Thinking is a storm in it, which now and then swallows a lot of dust and shoots it out at both
 * poles. Done is another view of it: from above, a vortex, which in the end swallows itself.
 *
 * The dust's markings are streaks, each going round a whole number of times in a loop, the nearer
 * the faster, so no loop has a seam. Writing is a murmuration (see bake-flock.mjs).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { murmuration } from './bake-flock.mjs'

const dir = join(resolve(dirname(new URL(import.meta.url).pathname), '..'), 'ascii/black-hole')
const FPS = 30, COLS = 72, ROWS = 30
const RAMP = ' .,-~:;=!*#$@', TAU = Math.PI * 2, rad = d => (d * Math.PI) / 180
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const bump = (x, w) => Math.exp(-((x / w) ** 2))

/**
 * Each state, `u` going from 0 to 1 over its loop of `seconds`:
 * view: how far above the dust the eye is (tilt) and how far it leans right (roll), in degrees; the
 *   picture's width (span) and middle (cx, cy); the ring's radius R, half its breadth a and thickness b, and how much farther out its flat edge reaches at the sides (wing)
 * turn: how far round things have gone; dust: its streaks, and how many turns the inner and outer ones make
 *   (inner, outer); besides those it has big soft clouds, `clouds` of them, as thick as `puff`
 * specks: how many go round it, and in; stars: how many stand still far behind (these cost next to nothing: they are drawn once); sky: which ones (idle and the storm have the same)
 * flow: how many times a loop the specks in front are swept in; drift: instead, each goes its own way at its own pace (see `drifting`); faint: no speck is brighter than this
 * look: the ring's light. beam: how much brighter the near-coming side is; mark: how deep the streaks
 *   are; ring: the thin ring of light, wide: how wide (in idle and done it is `dotted`, see `dots`, and this is only its flare); least: what is fainter is left out; wave: an extra glow at each place across the dust (-1 inner rim, 1 outer)
 */
const SPAN = 24 // how far off idle and the storm are seen from: near enough for a big hole, far enough for the outer dust (at 21.6 the ring by itself fills the picture)
const CALM = u => ({ tilt: 7 + 1.1 * Math.sin(TAU * u), roll: 8 + 3 * Math.sin(TAU * u + 0.9), span: SPAN, cx: -SPAN / COLS / 2, cy: -0.55, R: 6.1, a: 3.9, b: 0.3, wing: 0.4 })
const soft = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** The storm's view: how it sways, and how it swells as it surges (`surge` 0 to 1). */
const STORM = surge => u => ({ tilt: 9.5 + 0.6 * Math.sin(TAU * u), roll: 8 + 1.6 * Math.sin(TAU * u), span: SPAN, cx: -SPAN / COLS / 2, cy: -0.55, R: 6.1, a: 3.8 + 0.15 * surge, b: 0.3 + 0.2 * surge, wing: 0.4 })
/**
 * Heaves in the dust, no two alike, each `[calm before it, how long it lasts, how strong it is]`, in seconds: it swells
 * fast and ebbs slowly. `at`: how strong at `u` of the loop (`late` seconds after it is); `turn`: how far round things
 * have gone, which goes `more` times faster at the height of the strongest than in the calm.
 */
function heaves(list, more) {
  const seconds = list.reduce((n, [calm, long]) => n + calm + long, 0), n = 4000, sum = [0]
  let from = 0
  const all = list.map(([calm, long, strong]) => { const at = from + calm; from = at + long; return { at, long, strong } })
  const at = (u, late = 0) => { const t = (((u * seconds - late) % seconds) + seconds) % seconds; return all.reduce((v, h) => v + h.strong * soft(t, h.at, h.at + 0.36 * h.long) * (1 - soft(t, h.at + 0.42 * h.long, h.at + h.long)), 0) }
  for (let i = 0; i < n; i++) sum.push(sum[i] + 1 + more * at((i + 0.5) / n))
  return { seconds, at, turn: u => { const x = u * n, i = Math.min(n - 1, Math.floor(x)); return (sum[i] + (sum[i + 1] - sum[i]) * (x - i)) / sum[n] } }
}
const HEAVES = heaves([[7, 2.6, 1], [12, 2.4, 0.8]], 1.9)
/** The same for the short loop: just one. */
const HEAVE = heaves([[1.6, 2.4, 0.9]], 1.6)
/** The thin outer dust of idle and the storm (see `outer`): how far it reaches to the sides, and how far down in front and up behind it is seen to. HAZE: how bright it is. Without `outer` in a state there is none. */
const OUTER = { wide: SPAN / 2 - 0.35, down: 4.4, up: 2 }, HAZE = 5.2
const STATES = {
  idle: {
    label: 'Idle', seconds: 16, anywhere: true, view: CALM, dotted: true, specks: 60,
    dust: { seed: 4, n: 170, long: 1.1, inner: 6, outer: 3 }, outer: { ...OUTER, dust: { seed: 21, n: 150, long: 0.9, inner: 3, outer: 2, puff: 4 } },
    look: () => ({ beam: 1.9, mark: 0.88, gain: 1.45, amb: 0.1, deep: 1.6, light: [0.55, 0.75, 0.35] }),
  },
  // the storm: it turns slowly (its calm), and now and then a burst comes out of that (see `burst`)
  thinking: {
    label: 'Thinking', seconds: 4, storm: true, view: STORM(0), dotted: true, specks: 10, stars: 66, sky: 4, flow: 1,
    dust: { seed: 9, n: 130, long: 1.1, inner: 2, outer: 1, arms: 0.7, puff: 11 }, outer: { ...OUTER, dust: { seed: 21, n: 150, long: 0.9, inner: 1, outer: 1, puff: 4 } },
    look: () => ({ beam: 1.9, mark: 0.93, gain: 1.4, amb: 0.1, deep: 1.5, light: [0.55, 0.75, 0.35] }),
  },
  tool: {
    label: 'Running', seconds: 24, anywhere: true, bottom: true, specks: 14, stars: 50, drift: 1, faint: 2,
    // it holds still and stares: only the dust grinds round, slowly, and now and then heaves, and the ring glares with that (see `heaves`)
    turn: HEAVES.turn,
    view: () => ({ tilt: 5, roll: 0, span: 20.8, cx: 0, cy: -0.42, R: 6, a: 3.75, b: 0.2 }),
    dust: { seed: 7, n: 110, long: 1.2, inner: 12, outer: 6, arms: 0.4, clouds: 11, puff: 11 },
    look: u => ({ beam: 0.8, mark: 0.94, gain: 1.15, least: 1.6, ring: 0.45 + 0.6 * HEAVES.at(u, 0.25), amb: 0.25, deep: 1.25, light: [0.1, 0.9, 0.5], inner: 0.9 }),
  },
  // the vortex, which then swallows itself (see `swallow`)
  done: {
    // `takes`: so many of it, each folding from another side, so that what is left the longest is somewhere else each time
    label: 'Done', seconds: 8.8, vortex: true, seed: 9, specks: 44, takes: 4,
    view: u => ({ long: 226 + 4 * Math.sin(TAU * u), broad: 186 - 4 * Math.sin(TAU * u), lean: 20 + 4 * Math.sin(TAU * u + 1) }),
    look: () => ({ gain: 1.12 }),
  },
}

const BAND = 2.95 // the ring's own band, out to here: the dust's faint further images in it are left out, for they flicker
/** Where every point of the picture looks: onto the ring, into the hole, or past it all. */
function rays({ cols, rows, sub, bottom, dotted }, { tilt, roll, span, cx, cy, R, a, b, wing = 0 }) {
  const breadth = (x, q) => (q > R ? a + wing * (x / q) ** 2 : a * 0.8)
  const S = [], D = 42, ct = Math.cos(rad(tilt)), st = Math.sin(rad(tilt)), cr = Math.cos(rad(roll)), sr = Math.sin(rad(roll)), k = span / cols
  const inside = (x, y, z) => { const q = Math.sqrt(x * x + z * z), e = breadth(x, q), p = (q - R) / e; return p * p + (y / b) ** 2 < 1 }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let j = 0; j < sub; j++) for (let i = 0; i < sub; i++) {
    const U = (c + (i + 0.5) / sub - cols / 2) * k - cx, V = -((r + (j + 0.5) / sub - rows / 2) * k * 2) - cy, u = U * cr - V * sr, v = U * sr + V * cr
    let x = u, y = D * st + v * ct, z = D * ct - v * st, vx = 0, vy = -st, vz = -ct, under = y < 0, hit = null, fell = false
    const h2 = (y * vz - z * vy) ** 2 + (z * vx - x * vz) ** 2 + (x * vy - y * vx) ** 2
    for (let n = 0; n < 1500; n++) {
      const r2 = x * x + y * y + z * z, Q = Math.sqrt(r2)
      if (Q < 1.01) { fell = true; break }
      if (Q > R + a + wing + 1 && x * vx + y * vy + z * vz > 0) break
      let dt = Q > 14 ? Math.max(0.4, (Q - 13) * 0.35) : Math.max(0.02, 0.07 * Q) * (Q < 4 ? 0.55 : 1)
      if (Q < R + a + wing + 2) dt = Math.min(dt, Math.max(0.05, Math.abs(y) * 0.4))
      const g = (-1.5 * h2) / (r2 * r2 * Q) * dt
      vx += x * g; vy += y * g; vz += z * g
      const px = x, py = y, pz = z
      x += vx * dt; y += vy * dt; z += vz * dt
      if (Math.abs(y) < b && inside(x, y, z)) {
        let lo = 0, hi = 1
        for (let m = 0; m < 8; m++) { const t = (lo + hi) / 2; inside(px + (x - px) * t, py + (y - py) * t, pz + (z - pz) * t) ? (hi = t) : (lo = t) }
        x = px + (x - px) * hi; y = py + (y - py) * hi; z = pz + (z - pz) * hi
        const q = Math.sqrt(x * x + z * z), e = breadth(x, q), nr = (q - R) / (e * e), ny = y / (b * b), nl = Math.hypot(nr, ny)
        const toward = ((vx * z - vz * x) / (q * Math.hypot(vx, vy, vz))) * Math.sqrt(0.5 / Math.max(1, q - 1))
        hit = { a: Math.atan2(z, x), p: (q - R) / e, nx: ((nr / nl) * x) / q, ny: Math.abs(ny / nl), nz: ((nr / nl) * z) / q, g: 1 / (1 - toward), front: x * vx + y * vy + z * vz < 0 }
        break
      }
      if (py > 0 !== y > 0 && Math.sqrt(x * x + z * z) > R) under = true // past the dust and below it: from there on, only its underside
    }
    S.push({ hit: ((under || v < -1) && (!bottom || h2 < 9)) || (dotted && hit && !hit.front && !under && v > -0.4 && h2 < BAND * BAND) ? null : hit, fell, low: under || v < -0.4, b: Math.sqrt(h2) })
  }
  return S
}

/**
 * The thin ring of light as evenly spaced dots that never move: it is a circle about the hole, which
 * stays put while the dust sways. A row has room for a dot low (.) and one higher up (\u00b7), or both (:).
 * Only what is in sight for the whole loop is dotted. Gives the character for each cell that has one.
 */
function dots(state, cols, rows, sub) {
  const at = new Map(), { span, cx, cy } = state.view(0), k = span / cols, W = 560 / cols, H = 462 / rows, X = (cx / k + cols / 2) * W, Y = (rows / 2 - cy / k / 2) * H, A = (2.598 / k) * W, B = (2.598 / k / 2) * H
  const hidden = new Float32Array(cols * rows), views = [...new Set(Array.from({ length: 16 }, (_, i) => JSON.stringify(state.view(i / 16))))].map(v => JSON.parse(v))
  for (const v of views) rays({ cols, rows, sub, bottom: state.bottom, dotted: true }, v).forEach((s, i) => { if (s.hit || s.low) hidden[Math.floor(i / sub / sub)] += 1 / sub / sub / views.length })
  for (const side of [-1, 1]) {
    // the first in the middle, or, where that is between two columns, one on each side of it
    let gone = Math.abs((X / W) % 1 - 0.5) < 0.25 ? W : W / 2, x0 = X, y0 = Y - B
    for (let t = 0; t < Math.PI * 0.62; t += 0.002) {
      const x = X + side * A * Math.sin(t), y = Y - B * Math.cos(t)
      gone += Math.hypot(x - x0, y - y0); x0 = x; y0 = y
      if (gone < W) continue
      gone = 0
      const c = Math.floor(x / W), half = Math.round((y / H - 0.45) * 2), r = Math.floor(half / 2), i = r * cols + c
      if (hidden[i] < 0.4) at.set(i, (at.get(i) ?? 0) | (half % 2 ? 1 : 2))
    }
  }
  return new Map([...at].map(([i, m]) => [i, ['', '.', '\u00b7', ':'][m]]))
}

/**
 * The outer dust: thin and faint, round the ring and far out in front of it, as in Luminet's picture. How much of it lies in each cell:
 * it goes on from the ring's edge, `wide` to the sides, where it ends round, and far toward us, in a few bands. `map` is its streaks.
 * Seen straight on, for it is too far out for its light to be bent much; `S`, what each point of the picture looks at, says what hides it.
 */
function outer({ wide, down, up }, { tilt, roll, span, cx, cy, R, a }, S, map, cols, rows, sub) {
  const g = new Float32Array(cols * rows), st = Math.sin(rad(tilt)), cr = Math.cos(rad(roll)), sr = Math.sin(rad(roll)), k = span / cols, n = sub * sub, from = R + a - 0.5
  S.forEach((s, i) => {
    if (s.hit) return
    const cell = Math.floor(i / n), q = i % n, U = ((cell % cols) + ((q % sub) + 0.5) / sub - cols / 2) * k - cx, V = -((Math.floor(cell / cols) + (Math.floor(q / sub) + 0.5) / sub - rows / 2) * k * 2) - cy
    const x = U * cr - V * sr, v = U * sr + V * cr, z = -v / st
    if (v > 0 && (s.fell || s.b < 3.3)) return
    // which of the ellipses, from the ring's edge (0) to its own (1), goes through here
    const far = (v > 0 ? up : down) / st, at = t => (x / (from + (wide - from) * t)) ** 2 + (z / (from + (far - from) * t)) ** 2
    if (at(1) >= 1 || at(0) < 1) return
    let lo = 0, hi = 1
    for (let m = 0; m < 9; m++) { const t = (lo + hi) / 2; at(t) > 1 ? (lo = t) : (hi = t) }
    const band = 0.66 + 0.34 * Math.cos(TAU * (3 * lo - 0.12)), edge = 1 - soft(lo, 0.93, 1)
    g[cell] += ((1 - 0.6 * lo) * band * edge * (0.06 + 0.94 * Math.min(2, map(2 * lo - 1, Math.atan2(z / far, x / wide)))) * (1 + (0.25 * x) / wide)) / n
  })
  return g
}

const NR = 40, NP = 512
/** The dust's streaks: how thick they lie at each place across the ring and round it, once things have gone `turned` round. */
function dust({ seed, n, long, inner, outer, arms = 0, clouds = 12, puff = 9 }) {
  const R = rng(seed)
  const streaks = Array.from({ length: n }, () => {
    const p = R() * 2 - 1, arm = arms && R() < arms, across = (p + 1) / 2
    // an arm turns as one, wound back toward its outer end; the rest goes the faster the nearer
    return { p, a: arm ? (Math.floor(R() * 2) / 2) * TAU - p * 2.6 + (R() - 0.5) * 1.2 : R() * TAU, l: long * (0.4 + 1.2 * R()), w: 0.4 + R() * 1.1, k: arm ? Math.round((inner + outer) / 2) : Math.max(1, Math.min(inner, Math.floor(inner + (outer - inner) * across + R()))) }
  })
  // big soft clouds among them, spread evenly enough that some are always in sight: what is seen to go round
  const puffs = Array.from({ length: clouds }, (_, i) => { const p = -0.75 + 1.5 * ((i * 0.618 + 0.2) % 1); return { p, a: (i / clouds) * TAU * 3 + R() * 0.9, l: (0.34 + 0.3 * R()) * (1.15 - 0.3 * p), h: 0.2 + 0.16 * R(), w: puff * (0.6 + 0.6 * R()), k: Math.max(1, Math.round(inner + ((outer - inner) * (p + 1)) / 2)) } })
  return turned => {
    const M = new Float32Array(NR * NP)
    for (const s of streaks) {
      const half = (s.l / TAU) * NP, c = ((s.a + TAU * s.k * turned) / TAU) * NP, y = Math.max(0, Math.min(NR - 1.001, ((s.p + 1) / 2) * NR - 0.5)), j = Math.floor(y), f = y - j
      for (let i = Math.ceil(c - half); i <= c + half; i++) { const w = s.w * (1 - Math.abs(i - c) / half), at = ((i % NP) + NP) % NP; M[j * NP + at] += w * (1 - f); M[(j + 1) * NP + at] += w * f }
    }
    for (const s of puffs) {
      const c = ((s.a + TAU * s.k * turned) / TAU) * NP, wide = (s.l / TAU) * NP
      for (let j = 0; j < NR; j++) {
        const p = ((j + 0.5) / NR) * 2 - 1, across = s.w * bump(p - s.p, s.h)
        if (across < 0.05) continue
        const at = c - (p - s.p) * 0.12 * NP // drawn out behind it as it goes, the outer side last
        for (let i = Math.ceil(at - 2.4 * wide); i <= at + 2.4 * wide; i++) M[j * NP + (((i % NP) + NP) % NP)] += across * bump(i - at, wide)
      }
    }
    let mean = 0
    for (const v of M) mean += v
    mean /= M.length
    // `inward`: how far the dust has moved in, in half breadths; what goes in at the inner rim follows on from outside
    return (p, a, inward = 0) => {
      if (inward) p = ((((p + inward + 1) % 2) + 2) % 2) - 1
      const q = Math.max(0, Math.min(NR - 1.001, ((p + 1) / 2) * NR - 0.5)), j = Math.floor(q), t = q - j, w = (a / TAU + 1) * NP, i = Math.floor(w), f = w - i, i0 = i % NP, i1 = (i + 1) % NP
      return ((M[j * NP + i0] * (1 - f) + M[j * NP + i1] * f) * (1 - t) + (M[(j + 1) * NP + i0] * (1 - f) + M[(j + 1) * NP + i1] * f) * t) / mean
    }
  }
}

/** Lays specks down softly, so that they glide from character to character. */
const layer = (cols, rows) => {
  const g = new Float32Array(cols * rows)
  return { g, put: (x, y, w) => {
    const X = x - 0.5, Y = y - 0.5, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j
    for (const [c, r, m] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]]) if (c >= 0 && r >= 0 && c < cols && r < rows) g[r * cols + c] += w * m
  } }
}
/** The ones far behind, which stand still: spread evenly, a few of them brighter. */
const stars = (n, seed) => { const R = rng(seed + 300), at = Array.from({ length: n }, (_, i) => [(i * 0.7549 + R() * 0.06) % 1, (i * 0.5698 + R() * 0.06) % 1, R() < 0.25 ? 2.1 : 1.1]); return (put, cols, rows) => { for (const [x, y, w] of at) put(Math.floor(x * cols) + 0.5, Math.floor(y * rows) + 0.5, w) } }

/** Specks round the dust, in pairs across from each other, so that any number of half turns brings them round; and specks in front, swept up into it. */
function specks(n, seed, far = Math.round(n * 0.75), sky = seed) {
  const R = rng(seed + 100), gauss = () => (R() + R() + R() - 1.5) / 1.5
  const near = Array.from({ length: n }, () => { const q = 7.5 + 4 * R() ** 1.3; return { q, a: R() * TAU, h: q * gauss() * 0.42, w: 1.5 + 2 * R() * Math.max(0.25, 1 - (q - 7.5) / 5) } })
  // each comes in from far out and below, winding inward and up, and is gone into the dust; then again
  const swept = Array.from({ length: Math.round(n * 2.2) }, (_, i) => ({ t: (i * 0.618) % 1, a: R() < 0.85 ? -0.6 + 3.2 * R() : R() * TAU, h: -5.2 * R() ** 0.8, from: 11.5 + 3.5 * R(), w: 1.7 + 1.7 * R() }))
  const behind = stars(far, sky)
  return (put, turned, { tilt, roll, span, cx, cy }, cols, rows, flow) => {
    if (!n) return
    const ct = Math.cos(rad(tilt)), st = Math.sin(rad(tilt)), cr = Math.cos(rad(roll)), sr = Math.sin(rad(roll)), k = span / cols
    const place = (q, a, h, w) => { const x = q * Math.cos(a), y = h * ct - q * Math.sin(a) * st; put((x * cr + y * sr + cx) / k + cols / 2, -(-x * sr + y * cr + cy) / k / 2 + rows / 2, w) }
    for (const s of near) for (const half of [0, Math.PI]) place(s.q, s.a + half + Math.PI * 3 * turned, s.h, s.w)
    for (const s of swept) { const t = (s.t + flow) % 1, q = s.from + (8.2 - s.from) * t ** 1.4; place(q, s.a + 1.9 * t ** 1.5, s.h * (1 - t) ** 1.3, s.w * Math.min(1, t * 6) * (0.75 + 0.6 * t)) }
    behind(put, cols, rows)
  }
}

/**
 * The same, but each speck by itself: some take the whole loop to drift in, some half of it, along paths of their own that
 * waver, however the dust goes. In a short loop each is one of `line` that follow the same path, so that none has to hurry.
 */
function drifting(n, seed, far, line) {
  const R = rng(seed + 200), behind = stars(far, seed), some = k => Array.from({ length: Math.round(k / line) }, () => ({
    t: R(), a: R(), h: R(), q: R(), w: R(), pace: line > 1 ? 1 : R() < 0.6 ? 1 : 2, on: R() * TAU, off: R() * TAU, far: 0.3 + 0.7 * R(), way: 1 + Math.floor(R() * 3) }))
  const swept = some(n * 2.2), near = some(n * 1.6)
  return (put, u, { tilt, roll, span, cx, cy }, cols, rows) => {
    const ct = Math.cos(rad(tilt)), st = Math.sin(rad(tilt)), cr = Math.cos(rad(roll)), sr = Math.sin(rad(roll)), k = span / cols
    const place = (q, a, h, w) => { const x = q * Math.cos(a), y = h * ct - q * Math.sin(a) * st; put((x * cr + y * sr + cx) / k + cols / 2, -(-x * sr + y * cr + cy) / k / 2 + rows / 2, w) }
    for (let j = 0; j < line; j++) {
      for (const s of swept) {
        const t = (s.t + (j + s.pace * u) / line) % 1, from = 10.5 + 5 * s.q, sway = 0.16 * s.far * Math.sin(TAU * s.way * t + s.on)
        place(from + (8.2 - from) * t ** (1.1 + 0.8 * s.far), (s.a < 0.8 ? -0.7 + 4.2 * s.a : TAU * s.h) + (0.8 + 1.3 * s.far) * t ** 1.5 + sway, (-5.6 * s.h ** 0.8 + 0.5 * Math.sin(TAU * s.way * t + s.off)) * (1 - t) ** 1.3, (1.7 + 1.7 * s.w) * Math.min(1, t * 8) * (0.7 + 0.6 * t))
      }
      // round the dust, the nearer the faster, bobbing
      for (const s of near) {
        const q = 7.6 + 4.2 * s.q ** 1.3, t = u + j, turns = line > 1 ? 1 : s.q < 0.35 ? 3 : s.q < 0.7 ? 2 : 1
        place(q + 0.35 * Math.sin(TAU * (s.way * t) / line + s.on), s.a * TAU + (TAU * turns * t) / line, q * (s.h * 2 - 1) * 0.36 + 0.4 * Math.sin((TAU * s.way * t) / line + s.off), 1.4 + 1.8 * s.w)
      }
    }
    behind(put, cols, rows)
  }
}

/** Where idle's hole is, as shares of the picture. */
const HOLE = (() => { const { span, cx, cy } = CALM(0); return [0.5 + cx / span, 0.5 - cy / (span / COLS) / 2 / ROWS] })()

/**
 * How the vortex swallows itself, over a loop of `seconds`. It turns slowly, a little faster toward the end.
 * From FOLDS on its rim folds over inward, all round, and lies on the ring as a second layer that slides
 * over it and down into the hole, until all of it has rolled in there and the hole has closed behind it.
 * Then there is nothing; and, for whoever goes on watching, it opens out of there again.
 * way: how many trips from rim to hole have gone by; fold: how far it has folded in, 0 to 1.
 */
const FOLDS = 0.18, GONE = 0.76, BACK = 0.83 // shares of the loop: when it begins to fold, when all of it is in, and when it comes out again
const OPENS = 0.932 // where one comes in on it: as it opens out of the hole, already of some size
const TRIP = 6.5 // seconds from the rim to the hole, at its slowest
function swallow(seconds) {
  const n = 3000, pace = u => 1 + 1.1 * soft(u, FOLDS, GONE) * (1 - soft(u, GONE, 1)), sum = [0]
  for (let i = 0; i < n; i++) sum.push(sum[i] + pace((i + 0.5) / n) / n)
  const total = Math.max(1, Math.round((sum[n] * seconds) / TRIP))
  return u => {
    const x = u * n, i = Math.min(n - 1, Math.floor(x)), t = Math.max(0, Math.min(1, (u - FOLDS) / (GONE - FOLDS)))
    return { way: ((sum[i] + (sum[i + 1] - sum[i]) * (x - i)) / sum[n]) * total, fold: u < BACK ? t ** 2.1 * (1 + 0.6 * t * (1 - t)) : 0, size: u < BACK ? 1 : soft(u, BACK, 0.985), none: u >= GONE && u <= BACK }
  }
}

/** Which of idle's stars its dust and its hole never hide: `(c, r)` of a cell. The others are left out here, so that none has to go as idle comes back. */
function inSight(cols, rows) {
  const { idle } = STATES, sub = 4, seen = new Uint8Array(cols * rows).fill(1)
  for (let i = 0; i < 16; i++) rays({ cols, rows, sub, bottom: idle.bottom, dotted: true }, idle.view(i / 16)).forEach((s, k) => { if (s.hit || s.fell || s.b <= 3.2) seen[Math.floor(k / sub / sub)] = 0 })
  return (c, r) => seen[r * cols + c] === 1
}

/**
 * The vortex: a broad ring seen from above, leaning, with a clear hole, made of streaks that wind
 * inward, faster the nearer, until the hole has them. Each follows one spiral, over and over.
 */
function vortex(state, cols, rows, seconds, still = null, take = 0) {
  const R = rng(state.seed), N = Math.round(seconds * FPS), sub = 3, n = sub * sub, IN = 0.36, OUT = 1.1, WIND = 0.2, P = 1.3, MR = 44, side = (take / state.takes) * TAU
  const streak = (i, big) => ({ t: (i * 0.618) % 1, a: R() * TAU, l: big ? 0.7 + 0.5 * R() : 0.7 + 1.1 * R(), h: big ? 0.06 + 0.03 * R() : 0.022 + 0.012 * R(), w: big ? 1.5 : 0.7 + R(), out: OUT - 0.2 * R() ** 2 })
  const all = [...Array.from({ length: 210 }, (_, i) => streak(i, false)), ...Array.from({ length: 24 }, (_, i) => streak(i, true))]
  const loose = Array.from({ length: state.specks }, (_, i) => ({ t: (i * 0.618) % 1, a: R() * TAU, from: 1.25 + 0.55 * R(), w: 1.6 + 1.7 * R() })), behind = stars(45, STATES.idle.dust.seed), shows = inSight(cols, rows) // the same ones as idle's
  const end = swallow(seconds)
  return (still === null ? Array.from({ length: N }, (_, f) => f) : [still]).map(f => {
    const u = f / N, { way, size, fold, none } = end(u), view = state.view(u), long = Math.max(1, view.long * size), broad = Math.max(1, view.broad * size), lean = view.lean, gain = state.look(u).gain, cl = Math.cos(rad(lean)), sl = Math.sin(rad(lean))
    // where its middle is: as it closes, it goes to where idle's hole is
    const off = Math.max(1 - size, fold ** 2), midX = (HOLE[0] - 0.5) * 560 * off, midY = (HOLE[1] - 0.5) * 462 * off
    // as it folds: how much of the ring, from the rim in, is over by now at an angle (here sooner, there later, like petals), and how wide the hole still is
    const petals = 0.46 * Math.min(1, fold * 4) * (1 - fold) ** 1.2, folded = a => Math.max(0, Math.min(1, fold + petals * (0.75 * Math.cos(a - side - 5 * way) + 0.3 * Math.cos(2 * (a - side) - 7 * way + 1)))), IN1 = IN * (1 - fold ** 2.2), RIM = 1
    const M = new Float32Array(MR * NP), whole = new Float32Array(MR)
    for (const s of all) {
      const t = (s.t + way) % 1, r = (s.out ** P - t * (s.out ** P - IN ** P)) ** (1 / P), at = s.a + Math.log(s.out / r) / WIND, fade = Math.min(1, t * 5)
      for (let d = 0; d < s.l; d += TAU / NP) {
        const rr = r * Math.exp(d * WIND), w = s.w * fade * Math.sin((Math.PI * (d / s.l + 0.04)) / 1.04) ** 0.7, y = ((rr - IN) / (OUT + 0.1 - IN)) * MR, h = (s.h / (OUT + 0.1 - IN)) * MR
        if (rr > OUT + 0.08) break
        const i = (((Math.round(((at - d) / TAU) * NP)) % NP) + NP) % NP
        for (let j = Math.max(0, Math.ceil(y - 2 * h - 0.5)); j < MR && j < y + 2 * h; j++) { const m = w * bump(j + 0.5 - y, h); whole[j] += m; M[j * NP + i] += m }
      }
    }
    // as thick everywhere, on the whole, from the rim to the hole
    for (let j = 0; j < MR; j++) { const m = whole[j] / NP || 1; for (let i = 0; i < NP; i++) M[j * NP + i] /= m }
    const g = new Float32Array(cols * rows), sky = layer(cols, rows), clear = new Uint8Array(cols * rows)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let q = 0; q < n; q++) {
      const x = ((c + ((q % sub) + 0.5) / sub) / cols) * 560 - 280 - midX, y = ((r + (Math.floor(q / sub) + 0.5) / sub) / rows) * 462 - 231 - midY, X = (x * cl + y * sl) / long, Y = (y * cl - x * sl) / broad, d = Math.hypot(X, Y)
      const a = Math.atan2(Y, X), over = fold ? folded(a) : 0, edge = fold ? IN1 + (1 - over) * (RIM - IN) : OUT + 0.08
      if (q === 4 && (none || d > (fold ? Math.min(1.06, edge + 0.04) : 1.06))) clear[r * cols + c] = 1
      if (none || d < IN1 || d > (over ? edge : OUT + 0.08)) continue
      // the dust at a place of the ring as it lies flat, from the hole to the rim; as it folds, its arms wind up tighter
      const dustAt = p => { const w = ((((a + 2.6 * fold * (OUT - p)) / TAU) % 1) + 1) * NP, i = Math.floor(w), fw = w - i, z = Math.max(0, Math.min(MR - 1.001, ((p - IN) / (OUT + 0.1 - IN)) * MR - 0.5)), j = Math.floor(z), fz = z - j; return (M[j * NP + (i % NP)] * (1 - fw) + M[j * NP + ((i + 1) % NP)] * fw) * (1 - fz) + (M[(j + 1) * NP + (i % NP)] * (1 - fw) + M[(j + 1) * NP + ((i + 1) % NP)] * fw) * fz }
      // brightest from the upper right round to the lower right, bright again at the upper left, dim at the lower left
      const near = (from, wide) => bump(Math.atan2(Math.sin(a - from), Math.cos(a - from)), wide), lit = 0.3 + 0.75 * near(-0.95, 0.85) + 0.7 * near(0.55, 0.8) + 0.4 * near(-2.75, 0.75)
      const thick = m => 0.16 + 0.84 * Math.min(2.6, m), out = (p, m) => 1 - soft(p, 0.8 + 0.12 * Math.min(1.5, m), 0.94 + 0.12 * Math.min(1.5, m))
      const m = dustAt(IN + d - IN1)
      let v = thick(m) * (over ? 1 : out(d, m))
      if (over) {
        // the layer on top: what was out past the fold. Round at the fold like a donut's edge, and its own edge throws a shadow on what is under it
        const back = edge - d, p = RIM - over * (RIM - IN) + back, m2 = dustAt(Math.min(p, OUT)), top = p > OUT + 0.08 ? 0 : out(p, m2), round = Math.min(1, over * 5)
        const roll = 1 + round * (0.7 * bump(back - 0.08, 0.06) - 0.55 * bump(back, 0.03) - 0.3 * soft(back, 0.12, 0.35))
        v = v * (1 - round * (0.3 + 0.65 * bump(Math.max(0, p - 0.94), 0.13))) * (1 - top) + (0.35 + 0.95 * thick(m2)) * top * roll
      }
      g[r * cols + c] += (lit * soft(d, IN1, IN1 + 0.05) * v) / n
    }
    const place = (d, a, w) => { const X = d * Math.cos(a) * long, Y = d * Math.sin(a) * broad; sky.put(((X * cl - Y * sl + 280 + midX) / 560) * cols, ((X * sl + Y * cl + 231 + midY) / 462) * rows, w) }
    const pulled = (1 - soft(fold, 0.35, 0.9)) * (none ? 0 : size)
    for (const s of loose) { const t = (s.t + way) % 1, d = s.from + (0.96 - s.from) * t ** 1.3; place(d * (1 - 0.6 * fold), s.a + 1.6 * t ** 1.4, pulled * s.w * Math.min(1, t * 6) * (0.75 + 0.6 * t)) }
    behind((x, y, w) => { if (shows(Math.floor(x), Math.floor(y))) sky.put(x, y, w) }, cols, rows)
    return Array.from({ length: rows }, (_, r) => {
      let l = ''
      for (let c = 0; c < cols; c++) { const i = r * cols + c, v = Math.max(12 * (1 - Math.exp(-g[i] * gain * 2)), clear[i] ? Math.min(3, sky.g[i]) : 0); l += RAMP[v < 0.6 ? 0 : Math.min(12, Math.round(v))] }
      return l.trimEnd()
    }).join('\n')
  })
}

// ---- the storm's burst: it speeds up, a lot of dust streams in, and is shot out at both poles ----

const CALM_S = 4, BURST = 6.8, PEAK = 3.1 // seconds: one round of the calm storm, a burst, and how far into it the jets come
const ROUNDS = 3 // how many of the calm storm's rounds the dust goes in a burst
/** How much faster than calm things go, 0 to 1, `t` seconds into a burst: slowly up to the jets, then off again. */
const surgeAt = t => (t < PEAK ? soft(t, 0, PEAK) ** 1.6 : 1 - soft(t, PEAK, BURST - 0.4))
/** How many rounds things have gone by then. It sets out and ends at the calm storm's own pace. */
const roundsAt = (() => {
  const n = 2000, sum = [0]
  for (let i = 0; i < n; i++) sum.push(sum[i] + (surgeAt(((i + 0.5) / n) * BURST) * BURST) / n)
  const more = (ROUNDS - BURST / CALM_S) / sum[n]
  return t => { const x = (t / BURST) * n, i = Math.min(n - 1, Math.floor(x)); return t / CALM_S + more * (sum[i] + (sum[i + 1] - sum[i]) * (x - i)) }
})()
const burst = {
  label: 'Burst', dotted: true, specks: 10, stars: 66, sky: 4, dust: STATES.thinking.dust, outer: STATES.thinking.outer,
  turn: u => roundsAt(u * BURST), view: u => STORM(surgeAt(u * BURST))(u),
  look: u => {
    const t = u * BURST, s = surgeAt(t), out = soft(t, PEAK - 1.1, PEAK + 0.2) * (1 - soft(t, PEAK + 1.1, BURST - 0.6)), front = 1.25 - 2.5 * soft(t, 0.5, PEAK)
    return { ...STATES.thinking.look(u), gain: 1.4 + 0.45 * s, ring: 4 * bump(t - PEAK, 0.4), wide: 0.2,
      inward: 2 * soft(t, 0.4, PEAK + 2.2),
      // a crest of dust goes in, and leaves the ring behind it thin for a while
      wave: p => 1.5 * bump(p - front, 0.4) * soft(t, 0.4, 1.2) * (1 - soft(t, PEAK - 0.3, PEAK + 0.4)) - 0.62 * out * soft(p, -0.9, 0.3) }
  },
  jets: u => u * BURST - PEAK,
}

/**
 * The jets, one out of each pole along the dust's axis: smoke. A few thin strands wind round one another,
 * each of them torn here and there; they rise fast, slow down, curl, spread and thin out to nothing.
 */
const BLOWS = 1.8, LASTS = 1.9 // seconds: how long the smoke comes out, and how long a wisp of it lasts
const STARTS = { 1: 2.2, '-1': 1 } // how far from the hole's middle each comes into sight, the upper one (1) near the top of the hole
const WISPS = (() => {
  const R = rng(77), gauss = () => (R() + R() + R() - 1.5) / 1.5
  return [1, -1].flatMap(side => {
    const strands = Array.from({ length: 4 }, (_, i) => ({ turn: (i / 4) * TAU + R(), wind: 0.75 + 0.5 * R(), torn: R() * TAU, wide: 0.5 + 0.7 * R() }))
    return Array.from({ length: 620 }, (_, i) => {
      const s = strands[i % 4], at = BLOWS * (i + R()) / 620, stray = i % 9 === 0
      const torn = Math.max(0, 0.62 + 0.5 * Math.sin(s.torn + 9 * at) + 0.35 * Math.sin(2.3 * s.torn + 21 * at)) // thick and thin along the strand
      return { side, at, s, v: 10 + 0.8 * Math.sin(s.torn + 5 * at) + 0.5 * gauss(), off: (stray ? 1 : 0.16) * gauss(), size: 0.7 + 0.6 * R(), w: (stray ? 0.35 : torn) * (0.5 + 0.7 * R()) * Math.min(1, at / 0.15, (BLOWS - at) / 0.5) }
    })
  })
})()
function jets(t, { roll, span, cx, cy }, cols, rows) {
  const g = { 1: new Float32Array(cols * rows), '-1': new Float32Array(cols * rows) }, k = span / cols, cr = Math.cos(rad(roll)), sr = Math.sin(rad(roll))
  if (t < 0 || t > BLOWS + LASTS) return null
  for (const q of WISPS) {
    const s = t - q.at
    if (s < 0 || s > LASTS) continue
    const far = STARTS[q.side] + q.v * s * (1 - 0.2 * s), wide = 0.05 + 0.024 * far + 0.0025 * far * far
    // winding round the axis, and more and more astray in eddies that rise with it
    const curl = Math.sin(0.9 * far - 2.2 * t + q.s.torn) + 0.6 * Math.sin(1.7 * far - 3.1 * t + 2 * q.s.torn + q.side)
    const u = wide * (q.s.wide * Math.sin(q.s.turn + q.s.wind * far - 1.6 * q.at) + q.off * (1 + s)) + 0.024 * far * curl * Math.min(1, s), v = q.side * far
    const x = (u * cr + v * sr + cx) / k + cols / 2 - 0.5, y = -(-u * sr + v * cr + cy) / k / 2 + rows / 2 - 0.5
    const wisp = (0.05 + 0.05 * s) * q.size, sx = Math.max(0.38, wisp / k), sy = Math.max(0.5, (1.5 * wisp) / k / 2), w = (q.w * Math.min(1, s / 0.06) * (1 - soft(s, 0.8, LASTS)) * 0.135) / (sx * sy * 2)
    for (let j = Math.max(0, Math.ceil(y - 2.2 * sy)); j < rows && j <= y + 2.2 * sy; j++) for (let i = Math.max(0, Math.ceil(x - 2.2 * sx)); i < cols && i <= x + 2.2 * sx; i++) g[q.side][j * cols + i] += w * bump(i - x, sx) * bump(j - y, sy)
  }
  // thinner toward the pane's edge, so that none is cut off there
  for (let j = 0; j < rows; j++) { const e = Math.min(1, (Math.min(j, rows - 1 - j) + 0.6) / 1.8); for (let i = 0; i < cols; i++) { g[1][j * cols + i] *= e; g[-1][j * cols + i] *= e } }
  return g
}

function hole(state, cols, rows, seconds, still = null, dotsOf = [state]) {
  const N = Math.round(seconds * FPS), sub = 4, n = sub * sub, streaks = dust(state.dust), size = (cols * rows) / (COLS * ROWS), loose = state.drift ? drifting(state.specks * size, state.dust.seed, Math.round(state.stars * size), state.drift) : specks(Math.round(state.specks * size), state.dust.seed, state.stars && Math.round(state.stars * size), state.sky)
  const around = state.outer ? dust(state.outer.dust) : null, ringed = state.dotted ? dots(dotsOf[0], cols, rows, sub) : new Map(), { faint = 3, flow = 2 } = state
  let fixed = null, was = ''
  return (still === null ? Array.from({ length: N }, (_, f) => f) : [still]).map(f => {
    const u = f / N, view = state.view(u), turned = (state.turn ?? (x => x))(u), key = JSON.stringify(view)
    const S = key === was ? fixed : rays({ cols, rows, sub, bottom: state.bottom, dotted: state.dotted }, view)
    fixed = S; was = key
    const map = streaks(turned), { beam, mark, gain, ring = 0, amb, deep, light, inner = 0.5, wide = 0.14, least = 0.6, inward = 0, wave = () => 0 } = state.look(u)
    const L = Math.hypot(...light), [lx, ly, lz] = light.map(x => x / L), g = new Float32Array(cols * rows), clear = new Float32Array(cols * rows), front = new Float32Array(cols * rows)
    S.forEach((s, i) => {
      const cell = Math.floor(i / n), h = s.hit
      if (h) {
        if (h.front) front[cell] += 1 / n
        const lit = Math.max(0, h.nx * lx + h.ny * ly + h.nz * lz)
        g[cell] += ((amb + (1 - amb) * lit ** deep) * (1 - mark + mark * Math.min(2.4, map(h.p, h.a, inward))) * h.g ** beam * (1 + inner * Math.max(0, -h.p)) * (1 - 0.85 * Math.max(0, h.p) ** 2) * (1 + wave(h.p))) / n
        return
      }
      const o = Math.abs(s.b - 2.598)
      if (o < wide && !s.low) g[cell] += (ring * (1 - o / wide)) / n
      else if (!s.fell && s.b > 3.2) clear[cell] += 1 / n
    })
    const haze = around && outer(state.outer, view, S, around(turned), cols, rows, sub)
    const sky = layer(cols, rows), jet = state.jets && jets(state.jets(u), view, cols, rows)
    loose(sky.put, state.drift ? u : turned, view, cols, rows, state.jets ? turned : flow * u)
    return Array.from({ length: rows }, (_, r) => {
      let l = ''
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c, lit = 12 * (1 - Math.exp(-g[i] * gain * 2)), speck = clear[i] > 0.99 ? Math.min(faint, sky.g[i]) : 0
        let v = Math.max(lit < least ? 0 : lit, speck < 0.6 ? 0 : speck, haze ? Math.min(6, HAZE * haze[i]) : 0)
        if (jet) {
          // the upper one comes toward us in front of the dust behind the hole, the lower one from behind the dust in front of it
          const G = jet[1][i] + jet[-1][i] * (1 - front[i]), smoke = 8.5 * (1 - Math.exp(-1.3 * G)), over = Math.min(0.8, 1.3 * G)
          v = v > smoke ? v * (1 - over) + smoke * over : Math.max(v, smoke) // it is thin: what is bright behind it shines through
        }
        l += ringed.has(i) && v < 5 ? ringed.get(i) : RAMP[v < 0.6 ? 0 : Math.min(12, Math.round(v))]
      }
      return l.trimEnd()
    }).join('\n')
  })
}

/** The storm: a round of its calm, then a burst, which sets out from the calm's first frame and ends in it. */
const stormy = (state, cols, rows) => [...hole(state, cols, rows, CALM_S), ...hole(burst, cols, rows, BURST, null, [state])]

const made = (state, ...rest) => (state.vortex ? vortex : hole)(state, ...rest)
/** Bash for a loop of 4 seconds: one heave, and specks in lines, each four loops on its way. */
const BRIEF = { ...STATES.tool, drift: 4, turn: HEAVE.turn, dust: { ...STATES.tool.dust, inner: 3, outer: 2 }, look: u => ({ ...STATES.tool.look(0), ring: 0.45 + 0.6 * HEAVE.at(u, 0.25) }) }
/** All of a state's frames; where a whole loop has to fit in one drawing, a short one. */
const film = (state, cols, rows, small) => (small && state === STATES.tool ? hole(BRIEF, cols, rows, 4) : state.storm ? (small ? hole(burst, cols, rows, 4, null, [state]) : stormy(state, cols, rows)) : made(state, cols, rows, small ? 4 : state.seconds))
const WRITING = { label: 'Writing', seconds: 24, seed: 34, pace: 1.1, open: 0.9 }
const LABELS = { idle: 'Idle', thinking: 'Thinking', talking: 'Writing', tool: 'Running', done: 'Done' }
const flying = (cols, rows, seconds, birds) => { const m = murmuration({ ...WRITING, seconds, birds, fps: FPS, cols, rows }); return Array.from({ length: m.N }, (_, f) => m.frame(f)) }
const bake = (name, cols, rows, small) => (name === 'talking' ? flying(cols, rows, small ? 4 : WRITING.seconds, small ? 1500 : 3400) : film(STATES[name], cols, rows, small))
// the first frame to the full size of the grid, so that all states are placed alike
const full = (frames, cols, rows) => [frames[0].split('\n').map((l, r) => (r === rows - 1 ? l.padEnd(cols) : l)).join('\n'), ...frames.slice(1)]

mkdirSync(dir, { recursive: true })
const names = process.argv.slice(2).length ? process.argv.slice(2).filter(name => name in STATES || name in LABELS) : Object.keys(LABELS)
for (const name of names) {
  const long = bake(name, COLS, ROWS, false)
  writeFileSync(join(dir, `${name}-${COLS}.txt`), full(long, COLS, ROWS).join('\f'))
  // where a whole loop has to fit in one drawing: smaller and shorter
  const small = bake(name, 48, 20, true)
  writeFileSync(join(dir, `${name}-48.txt`), full(small, 48, 20).join('\f'))
  // the other takes, for where one is picked each time: only where a loop may take several drawings
  for (let take = 1; take < (STATES[name]?.takes ?? 1); take++) writeFileSync(join(dir, `${name}-${COLS}-${take + 1}.txt`), full(vortex(STATES[name], COLS, ROWS, STATES[name].seconds, null, take), COLS, ROWS).join('\f'))
  console.log(`${name}: ${long.length} frames, ${Math.round(long.reduce((n, f) => n + f.replace(/ /g, '').length, 0) / long.length)} characters each; small ${Math.round(small.join('').length / 1000)}K`)
}
const modes = Object.fromEntries(Object.entries(LABELS).map(([name, label]) => [name, {
  color: '#bdf7c8', label, ramp: RAMP.trim(), msPerFrame: 1000 / FPS, ...(STATES[name]?.storm ? { storm: { calm: CALM_S * FPS, burst: BURST * FPS } } : {}),
  ...(STATES[name]?.vortex ? { ...(STATES[name].takes > 1 ? { takes: STATES[name].takes } : {}), gone: { frame: Math.ceil(GONE * STATES[name].seconds * FPS), at: HOLE, opens: Math.round(OPENS * STATES[name].seconds * FPS) } } : {}),
  ...(STATES[name]?.storm || STATES[name]?.vortex ? {} : { anywhere: true }),
  ...(name === 'idle' ? { near: ['thinking'] } : name === 'thinking' ? { near: ['idle'] } : {}), // one hole, seen from the same place
  frames: name === 'talking' ? [murmuration({ ...WRITING, fps: FPS, cols: 62, rows: 26 }).frame(60)] : made(STATES[name], 72, 30, 4, 0),
  stream: { dir: 'ascii/black-hole', sizes: [['48', 48]], count: 4 * FPS },
}]))
writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: '#04110b', draw: COLS, modes }))
