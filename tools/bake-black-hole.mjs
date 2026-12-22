/**
 * Bakes the black hole (`/avatar black-hole`): node tools/bake-black-hole.mjs [state ...]
 *
 * It is the donut, flattened into a ring of dust around a black hole: a solid ring, lit from above
 * as the donut is, and seen along the paths light really takes there (Schwarzschild's; lengths are
 * in the hole's own radius). That is what lifts the ring's far side into an arch over the hole, and
 * what draws the thin ring of light inside it. The side that comes toward you is the brighter one.
 * Thinking is another view of it: from above, a vortex.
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
 * look: the ring's light. beam: how much brighter the near-coming side is; mark: how deep the streaks
 *   are; ring: the thin ring of light, wide: how wide (in idle and done it is `dotted`, see `ringOf`, and this is only its flare); least: what is fainter is left out; wave: an extra glow at each place across the dust (-1 inner rim, 1 outer)
 */
const CALM = u => ({ tilt: 7 + 1.1 * Math.sin(TAU * u), roll: 8 + 3 * Math.sin(TAU * u + 0.9), span: 23, cx: 0.16 * Math.sin(TAU * u + 0.9), cy: -0.55, R: 6.1, a: 3.9, b: 0.3, wing: 1 })
const STATES = {
  idle: {
    label: 'Idle', seconds: 16, anywhere: true, view: CALM, dotted: true, specks: 60,
    dust: { seed: 4, n: 170, long: 1.1, inner: 6, outer: 3 },
    look: () => ({ beam: 1.9, mark: 0.88, gain: 1.45, amb: 0.1, deep: 1.6, light: [0.55, 0.75, 0.35] }),
  },
  thinking: {
    label: 'Thinking', seconds: 20 / 3, anywhere: true, vortex: true, seed: 9, specks: 120,
    // the storm comes in surges, one in a loop: faster and brighter, then easing off
    turn: u => u - (0.35 * Math.sin(TAU * u)) / TAU,
    // half its length and breadth in CSS pixels, and how far it leans, in degrees; it wobbles like a top
    view: u => ({ long: 226 + 4 * Math.sin(TAU * u), broad: 186 - 4 * Math.sin(TAU * u), lean: 20 + 4 * Math.sin(TAU * u + 1) }),
    look: u => ({ gain: 1.25 - 0.18 * Math.cos(TAU * u - 0.5) }),
  },
  tool: {
    label: 'Running', seconds: 8, anywhere: true, bottom: true, specks: 0,
    // it holds still and stares: only the dust grinds round, in slow heaves, and the ring glares with them
    turn: u => u - (0.45 * Math.sin(3 * TAU * u)) / (3 * TAU),
    view: () => ({ tilt: 5, roll: 0, span: 20.8, cx: 0, cy: -0.42, R: 6, a: 3.75, b: 0.2 }),
    dust: { seed: 7, n: 110, long: 1.2, inner: 6, outer: 3, arms: 0.4, clouds: 11, puff: 11 },
    look: u => ({ beam: 0.8, mark: 0.94, gain: 1.15, least: 1.6, ring: 0.75 - 0.3 * Math.cos(3 * TAU * u - 0.7), amb: 0.25, deep: 1.25, light: [0.1, 0.9, 0.5], inner: 0.9 }),
  },
  done: {
    label: 'Done', seconds: 9, view: CALM, dotted: true, specks: 60,
    dust: { seed: 12, n: 170, long: 1.1, inner: 4, outer: 2 },
    // the ring flares once, and its light runs out through the dust
    look: u => {
      const t = u * 9, flare = t < 1 ? Math.sin((Math.PI / 2) * t) ** 2 : Math.exp(-(t - 1) / 0.9), out = -1.2 + (t - 0.7) * 1.1
      return { beam: 1.9, mark: 0.88, gain: 1.45, ring: 5 * flare, amb: 0.1, deep: 1.6, light: [0.55, 0.75, 0.35], wide: 0.27 * flare, wave: p => 1.5 * bump(p - out, 0.42) * Math.max(0, 1 - t / 4.2) }
    },
  },
}

const BAND = 3.05 // the ring's own band, out to here: the dust's faint further images in it are left out, for they flicker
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
 * The thin ring of light as evenly spaced dots, `gap` CSS pixels apart. It is a circle about the hole: it drifts
 * with it, and leans along with the dust as that sways (LEAN times as far). Gives it as `dots` in skins.ts has it,
 * with those dots that are in sight for the whole loop.
 */
function ringOf(state, cols, rows, sub, gap, N) {
  const { span, roll: mid } = { ...state.view(0), roll: 8 }, k = span / cols, W = 560 / cols, H = 462 / rows, wide = 2.598 / k, high = 2.598 / k / 2
  const at = u => { const { cx, cy, roll } = state.view(u); return [cx / k + cols / 2, rows / 2 - cy / k / 2, rad(roll - mid) * LEAN] }
  const looks = Array.from({ length: 16 }, (_, i) => { const h = new Float32Array(cols * rows); rays({ cols, rows, sub, bottom: state.bottom, dotted: true }, state.view(i / 16)).forEach((s, q) => { if (s.hit || s.low) h[Math.floor(q / sub / sub)] += 1 / sub / sub }); return [h, at(i / 16)] })
  const hidden = a => looks.reduce((n, [h, [x, y, t]]) => n + h[Math.floor(y - high * Math.cos(a + t)) * cols + Math.floor(x + wide * Math.sin(a + t))], 0) / looks.length
  const angles = []
  for (const side of [-1, 1]) for (let t = 0, gone = gap / 2; t < Math.PI * 0.62; t += 0.001) {
    gone += Math.hypot(wide * W * Math.cos(t), high * H * Math.sin(t)) * 0.001
    if (gone < gap) continue
    gone = 0
    if (hidden(side * t) > 0.5) break
    angles.push(+(side * t).toFixed(3))
  }
  return { wide: +wide.toFixed(3), high: +high.toFixed(3), angles, frames: Array.from({ length: N }, (_, f) => at(f / N).map(v => +v.toFixed(3))) }
}
/** Which character each cell of it has in a frame: at the size drawn on the desktop only a mark, for there the dots go where they are; at others, where it stands still, a dot low in the row (.), higher up (\u00b7), or both (:). */
function ringed(state, cols, rows, sub, N) {
  if (!state.dotted) return () => new Map()
  const exact = cols === COLS, ring = ringOf(state, cols, rows, sub, exact ? GAP : 560 / cols, N)
  return f => {
    const at = new Map(), [X, Y, turn] = exact ? ring.frames[f] : [cols / 2, ring.frames[0][1], 0]
    for (const a of ring.angles) { const x = X + ring.wide * Math.sin(a + turn), y = Y - ring.high * Math.cos(a + turn), half = Math.round((y - 0.45) * 2), i = Math.floor(exact ? y : half / 2) * cols + Math.floor(x); at.set(i, exact ? 2 : (at.get(i) ?? 0) | (half % 2 ? 1 : 2)) }
    return new Map([...at].map(([i, m]) => [i, exact ? '\u00b7' : ['', '.', '\u00b7', ':'][m]]))
  }
}
const GAP = 7.6, LEAN = 2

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
    return (p, a) => {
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
function specks(n, seed) {
  const R = rng(seed + 100), gauss = () => (R() + R() + R() - 1.5) / 1.5
  const near = Array.from({ length: n }, () => { const q = 7.5 + 4 * R() ** 1.3; return { q, a: R() * TAU, h: q * gauss() * 0.42, w: 1.5 + 2 * R() * Math.max(0.25, 1 - (q - 7.5) / 5) } })
  // each comes in from far out and below, winding inward and up, and is gone into the dust; then again
  const swept = Array.from({ length: Math.round(n * 2.2) }, (_, i) => ({ t: (i * 0.618) % 1, a: R() < 0.85 ? -0.6 + 3.2 * R() : R() * TAU, h: -5.2 * R() ** 0.8, from: 11.5 + 3.5 * R(), w: 1.7 + 1.7 * R() }))
  const behind = stars(Math.round(n * 0.75), seed)
  return (put, turned, { tilt, roll, span, cx, cy }, cols, rows, u) => {
    if (!n) return
    const ct = Math.cos(rad(tilt)), st = Math.sin(rad(tilt)), cr = Math.cos(rad(roll)), sr = Math.sin(rad(roll)), k = span / cols
    const place = (q, a, h, w) => { const x = q * Math.cos(a), y = h * ct - q * Math.sin(a) * st; put((x * cr + y * sr + cx) / k + cols / 2, -(-x * sr + y * cr + cy) / k / 2 + rows / 2, w) }
    for (const s of near) for (const half of [0, Math.PI]) place(s.q, s.a + half + Math.PI * 3 * turned, s.h, s.w)
    for (const s of swept) { const t = (s.t + 2 * u) % 1, q = s.from + (8.2 - s.from) * t ** 1.4; place(q, s.a + 1.9 * t ** 1.5, s.h * (1 - t) ** 1.3, s.w * Math.min(1, t * 6) * (0.75 + 0.6 * t)) }
    behind(put, cols, rows)
  }
}

/**
 * The vortex: a broad ring seen from above, leaning, with a clear hole, made of streaks that wind
 * inward, faster the nearer, until the hole has them. Each follows one spiral, over and over.
 */
function vortex(state, cols, rows, seconds, still = null) {
  const R = rng(state.seed), N = Math.round(seconds * FPS), sub = 3, n = sub * sub, IN = 0.36, OUT = 1.1, WIND = 0.2, P = 1.3, MR = 44, trips = Math.max(1, Math.round(seconds / 3.4))
  const streak = (i, big) => ({ t: (i * 0.618) % 1, a: R() * TAU, l: big ? 0.7 + 0.5 * R() : 0.7 + 1.1 * R(), h: big ? 0.06 + 0.03 * R() : 0.022 + 0.012 * R(), w: big ? 1.5 : 0.7 + R(), out: OUT - 0.2 * R() ** 2 })
  const all = [...Array.from({ length: 210 }, (_, i) => streak(i, false)), ...Array.from({ length: 24 }, (_, i) => streak(i, true))]
  const loose = Array.from({ length: state.specks }, (_, i) => ({ t: (i * 0.618) % 1, a: R() * TAU, from: 1.25 + 0.55 * R(), w: 1.6 + 1.7 * R() })), behind = stars(45, state.seed)
  const soft = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  return (still === null ? Array.from({ length: N }, (_, f) => f) : [still]).map(f => {
    const u = f / N, turned = state.turn(u), { long, broad, lean } = state.view(u), { gain } = state.look(u), cl = Math.cos(rad(lean)), sl = Math.sin(rad(lean))
    const M = new Float32Array(MR * NP)
    for (const s of all) {
      const t = (s.t + trips * turned) % 1, r = (s.out ** P - t * (s.out ** P - IN ** P)) ** (1 / P), at = s.a + Math.log(s.out / r) / WIND, fade = Math.min(1, t * 5)
      for (let d = 0; d < s.l; d += TAU / NP) {
        const rr = r * Math.exp(d * WIND), w = s.w * fade * Math.sin((Math.PI * (d / s.l + 0.04)) / 1.04) ** 0.7, y = ((rr - IN) / (OUT + 0.1 - IN)) * MR, h = (s.h / (OUT + 0.1 - IN)) * MR
        if (rr > OUT + 0.08) break
        const i = (((Math.round(((at - d) / TAU) * NP)) % NP) + NP) % NP
        for (let j = Math.max(0, Math.ceil(y - 2 * h - 0.5)); j < MR && j < y + 2 * h; j++) M[j * NP + i] += w * bump(j + 0.5 - y, h)
      }
    }
    // as thick everywhere, on the whole, from the rim to the hole
    for (let j = 0; j < MR; j++) { let m = 0; for (let i = 0; i < NP; i++) m += M[j * NP + i]; m = m / NP || 1; for (let i = 0; i < NP; i++) M[j * NP + i] /= m }
    const g = new Float32Array(cols * rows), sky = layer(cols, rows), clear = new Uint8Array(cols * rows)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let q = 0; q < n; q++) {
      const x = ((c + ((q % sub) + 0.5) / sub) / cols) * 560 - 280, y = ((r + (Math.floor(q / sub) + 0.5) / sub) / rows) * 462 - 231, X = (x * cl + y * sl) / long, Y = (y * cl - x * sl) / broad, d = Math.hypot(X, Y)
      if (d > 1.06 && q === 4) clear[r * cols + c] = 1
      if (d < IN || d > OUT + 0.08) continue
      const a = Math.atan2(Y, X), w = (a / TAU + 1) * NP, i = Math.floor(w), fw = w - i, z = Math.max(0, Math.min(MR - 1.001, ((d - IN) / (OUT + 0.1 - IN)) * MR - 0.5)), j = Math.floor(z), fz = z - j
      const m = (M[j * NP + (i % NP)] * (1 - fw) + M[j * NP + ((i + 1) % NP)] * fw) * (1 - fz) + (M[(j + 1) * NP + (i % NP)] * (1 - fw) + M[(j + 1) * NP + ((i + 1) % NP)] * fw) * fz
      // brightest from the upper right round to the lower right, bright again at the upper left, dim at the lower left
      const near = (from, wide) => bump(Math.atan2(Math.sin(a - from), Math.cos(a - from)), wide), lit = 0.3 + 0.75 * near(-0.95, 0.85) + 0.7 * near(0.55, 0.8) + 0.4 * near(-2.75, 0.75)
      const rim = soft(d, IN, IN + 0.05) * (1 - soft(d, 0.8 + 0.12 * Math.min(1.5, m), 0.94 + 0.12 * Math.min(1.5, m)))
      g[r * cols + c] += (lit * rim * (0.16 + 0.84 * Math.min(2.6, m))) / n
    }
    const place = (d, a, w) => { const X = d * Math.cos(a) * long, Y = d * Math.sin(a) * broad; sky.put(((X * cl - Y * sl + 280) / 560) * cols, ((X * sl + Y * cl + 231) / 462) * rows, w) }
    for (const s of loose) { const t = (s.t + trips * turned) % 1, d = s.from + (0.96 - s.from) * t ** 1.3; place(d, s.a + 1.6 * t ** 1.4, s.w * Math.min(1, t * 6) * (0.75 + 0.6 * t)) }
    behind(sky.put, cols, rows)
    return Array.from({ length: rows }, (_, r) => {
      let l = ''
      for (let c = 0; c < cols; c++) { const i = r * cols + c, v = Math.max(12 * (1 - Math.exp(-g[i] * gain * 2)), clear[i] ? Math.min(3, sky.g[i]) : 0); l += RAMP[v < 0.6 ? 0 : Math.min(12, Math.round(v))] }
      return l.trimEnd()
    }).join('\n')
  })
}

function hole(state, cols, rows, seconds, still = null) {
  const N = Math.round(seconds * FPS), sub = 4, n = sub * sub, streaks = dust(state.dust), loose = specks(Math.round((state.specks * cols * rows) / (COLS * ROWS)), state.dust.seed)
  const dotsIn = ringed(state, cols, rows, sub, N)
  let fixed = null, was = ''
  return (still === null ? Array.from({ length: N }, (_, f) => f) : [still]).map(f => {
    const u = f / N, view = state.view(u), turned = (state.turn ?? (x => x))(u), key = JSON.stringify(view)
    const S = key === was ? fixed : rays({ cols, rows, sub, bottom: state.bottom, dotted: state.dotted }, view)
    fixed = S; was = key
    const dots = dotsIn(f)
    const map = streaks(turned), { beam, mark, gain, ring = 0, amb, deep, light, inner = 0.5, wide = 0.14, least = 0.6, wave = () => 0 } = state.look(u)
    const L = Math.hypot(...light), [lx, ly, lz] = light.map(x => x / L), g = new Float32Array(cols * rows), clear = new Float32Array(cols * rows)
    S.forEach((s, i) => {
      const cell = Math.floor(i / n), h = s.hit
      if (h) {
        const lit = Math.max(0, h.nx * lx + h.ny * ly + h.nz * lz)
        g[cell] += ((amb + (1 - amb) * lit ** deep) * (1 - mark + mark * Math.min(2.4, map(h.p, h.a))) * h.g ** beam * (1 + inner * Math.max(0, -h.p)) * (1 - 0.85 * Math.max(0, h.p) ** 2) * (1 + wave(h.p))) / n
        return
      }
      const o = Math.abs(s.b - 2.598)
      if (o < wide && !s.low) g[cell] += (ring * (1 - o / wide)) / n
      else if (!s.fell && s.b > 3.2) clear[cell] += 1 / n
    })
    const sky = layer(cols, rows)
    loose(sky.put, turned, view, cols, rows, u)
    return Array.from({ length: rows }, (_, r) => {
      let l = ''
      for (let c = 0; c < cols; c++) { const i = r * cols + c, v = Math.max(12 * (1 - Math.exp(-g[i] * gain * 2)), clear[i] > 0.99 ? Math.min(3, sky.g[i]) : 0); l += dots.has(i) && v < 5 ? dots.get(i) : RAMP[v < least ? 0 : Math.min(12, Math.round(v))] }
      return l.trimEnd()
    }).join('\n')
  })
}

const made = (state, ...rest) => (state.vortex ? vortex : hole)(state, ...rest)
const WRITING = { label: 'Writing', seconds: 24, seed: 34, pace: 1.1, open: 0.9 }
const LABELS = { idle: 'Idle', thinking: 'Thinking', talking: 'Writing', tool: 'Running', done: 'Done' }
const flying = (cols, rows, seconds, birds) => { const m = murmuration({ ...WRITING, seconds, birds, fps: FPS, cols, rows }); return Array.from({ length: m.N }, (_, f) => m.frame(f)) }
const bake = (name, cols, rows, small) => (name === 'talking' ? flying(cols, rows, small ? 4 : WRITING.seconds, small ? 1500 : 3400) : made(STATES[name], cols, rows, small ? (STATES[name].vortex ? 3.4 : 4) : STATES[name].seconds))
// the first frame to the full size of the grid, so that all states are placed alike
const full = (frames, cols, rows) => [frames[0].split('\n').map((l, r) => (r === rows - 1 ? l.padEnd(cols) : l)).join('\n'), ...frames.slice(1)]

mkdirSync(dir, { recursive: true })
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LABELS)
for (const name of names) {
  const long = bake(name, COLS, ROWS, false)
  writeFileSync(join(dir, `${name}-${COLS}.txt`), full(long, COLS, ROWS).join('\f'))
  // where a whole loop has to fit in one drawing: smaller and shorter
  const small = bake(name, 48, 20, true)
  writeFileSync(join(dir, `${name}-48.txt`), full(small, 48, 20).join('\f'))
  console.log(`${name}: ${long.length} frames, ${Math.round(long.reduce((n, f) => n + f.replace(/ /g, '').length, 0) / long.length)} characters each; small ${Math.round(small.join('').length / 1000)}K`)
}
const modes = Object.fromEntries(Object.entries(LABELS).map(([name, label]) => [name, {
  color: '#bdf7c8', label, ramp: RAMP.trim(), msPerFrame: 1000 / FPS, ...(name === 'done' ? {} : { anywhere: true }), ...(STATES[name]?.dotted ? { dots: ringOf(STATES[name], COLS, ROWS, 4, GAP, Math.round(STATES[name].seconds * FPS)) } : {}),
  frames: name === 'talking' ? [murmuration({ ...WRITING, fps: FPS, cols: 62, rows: 26 }).frame(60)] : made(STATES[name], 72, 30, 4, 0),
  stream: { dir: 'ascii/black-hole', sizes: [['48', 48]], count: 4 * FPS },
}]))
writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: '#04110b', draw: COLS, modes }))
