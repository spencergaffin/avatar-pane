#!/usr/bin/env node
/*
 * Bakes the flock: the murmurations every avatar can fly through, and the Flock avatar's own
 * performances. Needs nothing but Node.
 *
 *   node tools/bake-flock.mjs [performance ...]      (all of them if none is named)
 *
 * flock/flock.json says what is flown, and which performance the Flock avatar flies in each state.
 * For each performance, one scene after another (their names
 * are in SCENES below), each for so many bars of music. This works out where every bird is all
 * the way through, a closed loop, and writes flock/<performance>.json: for each leader its path,
 * as few keyframes as follow it to within a few pixels, each stretch a curve that meets the next
 * at the same speed, so that a bird never turns a corner. Hooks read them as they run
 * (hooks/flock.ts).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const root = resolve(dirname(new URL(import.meta.url).pathname), '..')

// ---- the scenes: ways for a whole flock to fly ----

// A bird is three numbers from 0 to 1 that say where in the flock it is: a mostly along it, b across
// it, c through it. A scene gives its place t seconds in: x and y in pixels from the middle of
// the pane, and z toward us (-1 far, 1 near). They keep moving all the time, so a flock passes
// from one to another in flight.
const TAU = Math.PI * 2, { sin, cos, abs, sqrt, exp, sign, max, min, pow } = Math
const mix = (p, q, u) => p + (q - p) * u
const rot = (x, y, r) => [x * cos(r) - y * sin(r), x * sin(r) + y * cos(r)]
/** tilts a flat figure back about its long axis (up and down turned into depth), then turns it on the page */
const pose = (x, y, z, tilt, turn, R) => { const Y = y * cos(tilt) - z * sin(tilt), Z = y * sin(tilt) + z * cos(tilt); const [X, W] = rot(x, Y, turn); return [X, W, Z / R] }
const SCENES = {
  // a gathered cloud, turning in itself, breathing in and out
  cloud: (o = {}) => (a, b, c, t) => { const { R = 128, w = .5, x = 0, y = 0, breath = .16, bp = 5.33, flat = .74 } = o
    const r = R * (.16 + .84 * pow(b, .62)) * (1 + breath * sin(TAU * t / bp)), th = TAU * a + w * t * (1.25 - .5 * b), h = (c * 2 - 1) * sqrt(max(0, 1 - b * b * .8))
    const [X, Y] = rot(r * cos(th), r * sin(th) * flat + h * 34, -.35); return [x + X, y + Y, sin(th) * .75 * (.4 + b * .6) + h * .25] },
  // a ring with nothing in the middle, rolling over itself, seen from an angle
  ring: (o = {}) => (a, b, c, t) => { const { R = 150, r = 34, w = .62, tilt = .95, turn = -.3, x = 0, y = 0, roll = 1.1 } = o
    const th = TAU * a + w * t, ph = TAU * b + roll * t, q = R + r * (.45 + .55 * c) * cos(ph); const [X, Y, Z] = pose(q * cos(th), q * sin(th), r * sin(ph), tilt + .16 * sin(t * .5), turn + .1 * sin(t * .37), R); return [x + X, y + Y, Z] },
  // a long river of birds, each following the one before
  river: (o = {}) => (a, b, c, t) => { const { X = 225, Y = 120, w = .62, lag = 3.1, wide = 46, p = 0, x = 0, y = 0, twist = 1.5 } = o
    const s = t * w - a * lag * w + p, px = X * sin(s), py = Y * sin(2 * s + .6), dx = X * cos(s), dy = 2 * Y * cos(2 * s + .6), l = max(60, sqrt(dx * dx + dy * dy)), e = (b * 2 - 1) * wide * (.35 + .65 * sin(Math.PI * min(1, a * .96 + .04))), k = cos(twist * s + a * 2.4)
    return [x + px - dy / l * e * k, y + py + dx / l * e * k, sin(s * 1.3 + 1) * .6 + (b * 2 - 1) * sin(twist * s + a * 2.4) * .4] },
  // two flocks circling each other, empty between
  twins: (o = {}) => (a, b, c, t) => { const { D = 145, R = 66, w = .5, x = 0, y = 0 } = o
    const k = a < .5 ? 0 : 1, q = (a * 2) % 1, th = w * t + k * Math.PI, r = R * (.2 + .8 * sqrt(b)) * (k ? .82 : 1.05), ph = TAU * q + (k ? -1 : 1) * 1.05 * t
    return [x + D * cos(th) + r * cos(ph), y + D * .5 * sin(th) + r * .74 * sin(ph) + (c - .5) * 14, sin(th) * .75 + sin(ph) * .2] },
  // a spiral of arms, like a galaxy
  galaxy: (o = {}) => (a, b, c, t) => { const { R = 215, arms = 2, w = .42, tilt = .98, turn = -.32, x = 0, y = 0 } = o
    const k = Math.floor(a * arms), q = a * arms - k, r = 16 + R * pow(q, .8), th = TAU * k / arms + 3.7 * pow(q, .72) - w * t * (1 + .5 * (1 - q)) + (b - .5) * (.75 - .35 * q)
    const [X, Y, Z] = pose(r * cos(th), r * sin(th), (c - .5) * 26, tilt, turn, R); return [x + X, y + Y, Z] },
  // one great bird, gliding, its wings beating slowly
  bird: (o = {}) => (a, b, c, t) => { const { W = 215, beat = 2.667, x = 0, y = -6, size = 1 } = o
    if (a > .86) { const q = (a - .86) / .14, yy = mix(-52, 78, q), ww = q < .3 ? 11 : mix(15, 24, abs(q - .55) * 1.4) * (q > .8 ? 1.35 : .8); return [x + (b * 2 - 1) * ww * size, y + (yy + 6 * sin(TAU * t / beat + .5)) * size, .5] }
    const s = a / .43 - 1, m = abs(s), al = .34 * sin(TAU * t / beat - 1.15 * m) + .1, chord = (62 * pow(1 - m, .55) + 9) * (m < .1 ? .8 : 1)
    const X = sign(s) * W * (sin(1.25 * m) / sin(1.25)) * cos(al * .8), Y = -W * al * pow(m, 1.35) * .95 + 60 * m * m - 22 * m + (b - .42) * chord
    return [x + X * size, y + (Y + 5 * sin(TAU * t / beat + .5)) * size, .35 + sin(TAU * t / beat - 1.15 * m) * .5 * m] },
  // a small tight flock crossing the sky with a long thin tail
  comet: (o = {}) => (a, b, c, t) => { const { X = 215, Y = 135, w = .55, p = 0, lag = 1.55, head = 30, x = 0, y = 0 } = o
    const q = pow(a, 1.9), s = w * (t - q * lag * 2) + p, r = head * (1 - .7 * q), ph = TAU * b + 1.3 * t
    return [x + X * sin(s) + r * sqrt(c) * cos(ph), y + Y * sin(s * 2 + 1.2) * .55 + Y * .3 * cos(s) + r * .8 * sqrt(c) * sin(ph), .7 * cos(s) - q * .5] },
  // a curtain of birds hanging high, waves running along it
  curtain: (o = {}) => (a, b, c, t) => { const { X = 235, y = -62, H = 74, k = 1.6, w = .95, x = 0 } = o
    const u = a * 2 - 1, f = sin(TAU * k * a - w * t), g = cos(TAU * k * a - w * t); return [x + u * X + g * 20, y + 34 * sin(TAU * .8 * a - w * .7 * t + 1) + (b - .5) * H * (.55 + .45 * f), f * .85] },
  // a funnel, wide above and narrow below, winding
  funnel: (o = {}) => (a, b, c, t) => { const { H = 330, w = 1.15, x = 0, y = 0, turns = 2.6, lean = 46, up = 1 } = o
    const q = a, r = 9 + 138 * pow(q, 1.7), th = TAU * turns * a + w * t * (1.5 - .7 * q) + b * 1.1, yy = up * (H / 2 - H * q); return [x + r * cos(th) + lean * sin(q * 2.3 + t * .55), y + yy + r * .3 * sin(th), sin(th) * (.25 + .75 * q)] },
  // an endless eight on its side
  infinity: (o = {}) => (a, b, c, t) => { const { R = 212, w = .6, wide = 30, x = 0, y = 0, turn = 0 } = o
    const th = TAU * a + w * t, d = 1 + sin(th) * sin(th), px = R * cos(th) / d, py = R * 1.15 * sin(th) * cos(th) / d, e = (b * 2 - 1) * wide * (.55 + .45 * abs(cos(th))); const [X, Y] = rot(px + e * .35, py + e * .85, turn); return [x + X, y + Y, sin(th) * .85] },
  // a flying carpet: a wide sheet seen low, waves rolling through it towards us
  carpet: (o = {}) => (a, b, c, t) => { const { X = 225, D = 150, w = 1.1, tilt = 1.02, x = 0, y = 6, turn = -.16 } = o
    const u = a * 2 - 1, v = b * 2 - 1, z = 34 * sin(2.4 * u + 1.7 * v - w * t) + 16 * sin(4.1 * v + 1.3 * t * .7); const [X1, Y1, Z] = pose(u * X * (1 + .16 * v), v * D, z, tilt, turn, D * 1.2); return [x + X1, y + Y1, Z] },
  // a hollow ball
  globe: (o = {}) => (a, b, c, t) => { const { R = 138, w = .55, x = 0, y = 0, lean = .42, breath = .1 } = o
    const h = 1 - 2 * b, q = sqrt(max(0, 1 - h * h)), th = TAU * a + w * t, k = R * (1 + breath * sin(TAU * t / 5.33)); const X = q * cos(th), Z = q * sin(th), Y = h * cos(lean) - Z * sin(lean); return [x + k * X, y + k * Y, h * sin(lean) + Z * cos(lean)] },
  // geese: two long lines behind a leader
  geese: (o = {}) => (a, b, c, t) => { const { L = 235, x = 0, y = -70, open = .62, w = .5 } = o
    const s = a < .5 ? -1 : 1, q = (a * 2) % 1; return [x + s * q * L * sin(open + .06 * sin(t * .8)) * 1.45 + 14 * sin(t * w) + (b - .5) * 15, y + q * L * .86 + 9 * sin(t * 1.1 - q * 3) + (c - .5) * 14, .8 - q * 1.25] },
  // a heart, birds streaming along it
  heart: (o = {}) => (a, b, c, t) => { const { R = 8.6, w = .5, wide = 20, x = 0, y = -8 } = o
    const th = TAU * a + w * t, k = 1 - (b - .3) * wide / 130 * 1.6; return [x + R * 16 * pow(sin(th), 3) * k, y - R * (13 * cos(th) - 5 * cos(2 * th) - 2 * cos(3 * th) - cos(4 * th)) * k, .25 + .5 * sin(th)] },
  // a crescent moon
  moon: (o = {}) => (a, b, c, t) => { const { R = 128, x = 0, y = 0, w = .16, turn = -.5 } = o
    const u = a * 2 - 1, th = u * 1.95 + w * sin(t * .7), thick = 64 * pow(max(0, cos(u * Math.PI / 2)), .8) + 4, r = R - b * thick; const [X, Y] = rot(-r * cos(th), r * sin(th), turn); return [x + X, y + Y, .5 - b * .9 + .2 * sin(t * .9 + u * 3)] },
  // two strands winding round each other
  helix: (o = {}) => (a, b, c, t) => { const { X = 238, R = 74, w = 1.05, k = 1.35, x = 0, y = 0, turn = -.22 } = o
    const s = a < .5 ? 0 : 1, q = (a * 2) % 1, th = TAU * k * q + w * t + s * Math.PI; const [X1, Y1] = rot((q * 2 - 1) * X, R * sin(th) + (b - .5) * 30, turn); return [x + X1, y + Y1, cos(th) * .9] },
  // written: a line of loops running across, as from a pen
  script: (o = {}) => (a, b, c, t) => { const { X = 232, R = 52, w = 1.15, loops = 3.2, x = 0, y = 0 } = o
    const th = TAU * loops * a + w * t, u = a * 2 - 1; return [x + u * X + R * .95 * cos(th), y + R * sin(th) * (1 + .3 * sin(a * 5 + t * .4)) + 24 * sin(u * 2.4 + t * .45) + (b - .5) * 13, sin(th + .8) * .7] },
}
const ease = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10))

// ---- a smooth path as a few keyframes ----

const SINE = [.36, 0, .64, 1]
const bez = (x1, y1, x2, y2) => x => { // y at x
  let lo = 0, hi = 1, s = x
  for (let i = 0; i < 24; i++) { const X = 3 * s * (1 - s) * (1 - s) * x1 + 3 * s * s * (1 - s) * x2 + s * s * s; if (Math.abs(X - x) < 1e-6) break; if (X < x) lo = s; else hi = s; s = (lo + hi) / 2 }
  return 3 * s * (1 - s) * (1 - s) * y1 + 3 * s * s * (1 - s) * y2 + s * s * s
}
/** f sampled at n+1 even moments over T; slopes from the samples. Returns knots [i, value, x1,y1,x2,y2] (easing to the next). */
function fit(f, T, tol, loop = true) {
  const n = f.length - 1, h = T / n
  const slope = i => loop ? (f[(i + 1) % n === 0 && i + 1 === n ? n : (i + 1) % n] - f[(i - 1 + n) % n]) / (2 * h) : i === 0 ? (f[1] - f[0]) / h : i === n ? (f[n] - f[n - 1]) / h : (f[i + 1] - f[i - 1]) / (2 * h)
  const ends = [0]
  for (let i = 1; i < n; i++) if ((f[i] - f[i - 1]) * (f[i + 1] - f[i]) < 0 || (f[i] === f[i - 1] && f[i + 1] !== f[i])) ends.push(i)
  ends.push(n)
  // extrema a hair apart are one
  const range = Math.max(...f) - Math.min(...f)
  const knots = []
  const one = (a, b) => {
    const D = f[b] - f[a], H = (b - a) * h
    if (Math.abs(D) < 1e-6) return { err: Math.max(...f.slice(a, b + 1).map(v => Math.abs(v - f[a]))), e: null }
    const sa = slope(a), sb = slope(b); let best = { err: Infinity }
    const step = Math.max(1, Math.floor((b - a) / 14))
    const tryIt = (x1, x2) => {
      const y1 = sa * x1 * H / D, y2 = 1 - sb * (1 - x2) * H / D; if (Math.abs(y1) > 40 || Math.abs(y2) > 40) return
      const g = bez(x1, y1, x2, y2); let err = 0
      for (let i = a + step; i < b; i += step) { err = Math.max(err, Math.abs(f[a] + D * g((i - a) / (b - a)) - f[i])); if (err >= best.err) return }
      best = { err, e: [x1, y1, x2, y2] }
    }
    if (Math.abs(sa * H / D) < .12 && Math.abs(sb * H / D) < .12) { const g = bez(...SINE); let err = 0; for (let i = a + step; i < b; i += step) err = Math.max(err, Math.abs(f[a] + D * g((i - a) / (b - a)) - f[i])); if (err <= tol) return { err, e: SINE } }
    for (const x1 of [.2, .33, .45, .6]) for (const x2 of [.4, .55, .67, .8]) tryIt(x1, x2)
    for (let r = .08; r > .01 && best.e; r /= 2) { const [p, , q] = best.e; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (i || j) tryIt(Math.min(.98, Math.max(.02, p + i * r)), Math.min(.98, Math.max(.02, q + j * r))) }
    return best
  }
  const cover = (a, b, depth) => {
    const o = one(a, b)
    if (o.err <= tol || b - a < 6 || depth > 6) { knots.push([a, f[a], o.e]); return }
    const m = Math.round((a + b) / 2); cover(a, m, depth + 1); cover(m, b, depth + 1)
  }
  // drop wiggles smaller than the tolerance
  const keep = [ends[0]]
  for (let i = 1; i < ends.length; i++) { const last = keep[keep.length - 1]; if (i < ends.length - 1 && Math.abs(f[ends[i]] - f[last]) < tol && Math.abs(f[ends[i + 1]] - f[ends[i]]) < tol * 2) continue; keep.push(ends[i]) }
  for (let i = 1; i < keep.length; i++) cover(keep[i - 1], keep[i], 0)
  knots.push([n, f[n], null])
  return knots
}

// ---- a performance: scenes one after another, a closed loop ----

// 90 beats a minute, four to the bar: scenes change on the bar
const BEAT = 2 / 3, BAR = 4 * BEAT, HZ = 30
/** the cheapest way to give every row a column (Hungarian) */
function assign(C) { const n = C.length, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1)
  for (let i = 1; i <= n; i++) { p[0] = i; let j0 = 0; const minv = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1)
    do { used[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0; for (let j = 1; j <= n; j++) if (!used[j]) { const c = C[i0 - 1][j - 1] - u[i0] - v[j]; if (c < minv[j]) { minv[j] = c; way[j] = j0 } if (minv[j] < d) { d = minv[j]; j1 = j } }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d } else minv[j] -= d; j0 = j1 } while (p[j0]); do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1 } while (j0) }
  const r = new Int32Array(n); for (let j = 1; j <= n; j++) r[p[j] - 1] = j - 1; return r }
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }
function seats(n) { return Array.from({ length: n }, (_, i) => [(i + .5) / n, halton(i + 1, 2), halton(i + 1, 3)]) }
/** plan: [{ scene, bars, ...options }]; n leaders. Every leader's x, y, z at HZ a second, a closed loop. */
function tracks(plan, n, change = 2.3) {
  const parts = plan.map(p => ({ f: SCENES[p.scene](p), bars: p.bars })), starts = []; let t = 0; for (const p of parts) { starts.push(t); t += p.bars * BAR }
  const T = t, N = Math.round(T * HZ), S = seats(n), K = parts.length
  // who sits where in each scene: the nearest seat as the change passes through, so nobody crosses the flock for nothing
  const seat = [S.map((_, i) => i)]
  for (let k = 1; k < K; k++) { const at = starts[k], A = S.map((_, i) => parts[k - 1].f(...S[seat[k - 1][i]], at - change * .3)), B = S.map(s => parts[k].f(...s, at + change * .3)); seat.push([...assign(A.map(p => B.map(q => { const dx = p[0] - q[0], dy = p[1] - q[1], dz = (p[2] - q[2]) * 60; return Math.pow(dx * dx + dy * dy + dz * dz, .75) })))]) }
  const out = []
  for (let i = 0; i < n; i++) {
    const x = new Float64Array(N + 1), y = new Float64Array(N + 1), z = new Float64Array(N + 1), wave = (S[i][0] - .5) * .5 + (S[i][1] - .5) * .2
    for (let q = 0; q <= N; q++) { const t = q / HZ; let X = 0, Y = 0, Z = 0
      for (let k = 0; k < K; k++) { const a = starts[k], b = k + 1 < K ? starts[k + 1] : T
        for (const s of [t, t + T, t - T]) { const w = ease((s - a - wave) / change + .5) * (1 - ease((s - b - wave) / change + .5)); if (w <= 0) continue; const p = parts[k].f(...S[seat[k][i]], s); X += w * p[0]; Y += w * p[1]; Z += w * p[2] } }
      x[q] = X; y[q] = Y; z[q] = Z }
    out.push({ x, y, z }) }
  return { T, N, out, starts }
}

// ---- writing them down ----

const config = JSON.parse(readFileSync(join(root, 'flock/flock.json'), 'utf8'))
const { leaders: L, followers: each, birds, lag, within } = config
const round = (v, d) => Number(v.toFixed(d))
/** how near a bird is, as how big and how bright it is drawn (the same as in hooks/flock.ts) */
const W = 560, H = 462

/**
 * How birds are drawn: with a few strokes each, about their middle. [first point, then curves (a point
 * that pulls and a point to go to) or straight lines (one point), each from the last]. They are strokes
 * and not characters because birds change size all the time as they come near and go away: letters the
 * browser lays out and paints again at every size, strokes it just scales.
 */
const MARKS = {
  level: [[-3.6, .7], [[1.8, -2.4], [3.6, 0]], [[1.8, -2.4], [3.6, 0]]], // the bird everybody draws
  up: [[-3.3, -2], [[2.5, .3], [3.3, 3.3]], [[.8, -3], [3.3, -3.3]]],
  down: [[-3.1, 1.9], [[.5, -3], [3.1, -3.2]], [[2.6, .2], [3.1, 3.2]]],
  glide: [[-3.4, -.4], [[1.7, 1.2], [3.4, .6]], [[1.7, .5], [3.4, -.6]]],
  side: [[-2.4, .3], [[2.2, -1.1], [4.8, -.5]]],
  dash: [[-2, 0], [[4, 0]]],
  tick: [[.6, -1], [[-1.2, 2]]],
  dot: [[0, 0], [[.1, 0]]],
}
/** A bird's strokes as SVG path data: at x, y, so large, leaning so far over. */
function mark(name, x, y, size, lean) {
  const at = ([u, v]) => rot(u * size, v * size, lean).map(q => round(q, 1)), say = ([u, v]) => `${u}${v < 0 ? '' : ' '}${v}`.replace(/(^|[ -])0\./g, '$1.')
  const [first, ...rest] = MARKS[name], [u, v] = at(first)
  return `M${say([round(x + u, 1), round(y + v, 1)])}` + rest.map(points => (points.length > 1 ? `q${say(at(points[0]))}${at(points[1])[0] < 0 ? '' : ' '}${say(at(points[1]))}` : `l${say(at(points[0]))}`)).join('')
}

/** Each group's few birds as one path, and where they fly about their leader. */
function groups() {
  let seed = 11
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const near = ['level', 'up', 'down', 'level', 'glide'], mid = ['level', 'side', 'glide', 'dash', 'up'], far = ['dot', 'tick', 'dash', 'side', 'dot']
  const out = Array.from({ length: each }, () => [])
  for (let i = 0; i < L; i++) for (let g = 0; g < each; g++) {
    const ang = R() * TAU, off = g ? 10 + 17 * R() : 0, spots = []
    let d = ''
    for (let b = 0; b < birds; b++) {
      const th = ang + b * 2.4 + R(), r = b ? 7 + 15 * R() : 0, set = b % 4 === 0 ? near : b % 4 === 1 ? mid : far
      const x = off * Math.cos(ang) + r * Math.cos(th), y = off * Math.sin(ang) * 0.8 + r * 0.8 * Math.sin(th)
      d += mark(set[Math.floor(R() * set.length)], x, y, .85 + .45 * R(), (R() - .5) * .9)
      spots.push([x, y])
    }
    out[g].push({ ink: `<path d="${d}"/>`, spots })
  }
  return out
}

/** The flock at one moment in plain characters, for surfaces that can't play it. */
function still(leaders, T, t) {
  const cols = 62, rows = 28, ramp = ' .,-~:;=!*#$@', sum = new Float64Array(cols * rows)
  flockOf.forEach((row, g) => row.forEach((birds, i) => {
    const q = Math.round(((((t - g * lag) % T) + T) % T) * HZ), l = leaders[i], z = l.z[q]
    for (const [x, y] of birds.spots) {
      const c = Math.floor((W / 2 + l.x[q] * (1 + 0.1 * z) + x) / (W / cols)), r = Math.floor((H / 2 + l.y[q] * (1 + 0.1 * z) + y) / (H / rows))
      if (c >= 0 && r >= 0 && c < cols && r < rows) sum[r * cols + c] += 1.3 + 0.9 * z
    }
  }))
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => ramp[Math.min(12, Math.round(sum[r * cols + c] * 1.5))]).join('').replace(/\s+$/, '')).join('\n')
}

/** Keeps the flock in the pane, its birds and its swaying and all: near an edge a path eases off, and never comes closer. */
const inside = (v, free, most) => (abs(v) <= free ? v : sign(v) * (free + (most - free) * Math.tanh((abs(v) - free) / (most - free))))

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(config.performances)
const flockOf = groups()
const stills = {}
for (const name of names) {
  const plan = config.performances[name]
  const { T, N, out } = tracks(plan, L)
  const knots = (f, tol, d) => fit(f, T, tol).map(([i, v, e]) => [round((i / N) * T, 3), round(v, d), ...(e && e !== SINE ? e.map(q => round(q, 2)) : [])])
  let count = 0
  const leaders = out.map(l => {
    // a little perspective: what is near spreads out, what is far draws in
    const px = Array.from(l.x, (v, q) => W / 2 + inside(v * (1 + 0.1 * l.z[q]), 150, 212)), py = Array.from(l.y, (v, q) => H / 2 + inside(v * (1 + 0.1 * l.z[q]), 125, 176))
    const k = { x: knots(px, within, 0), y: knots(py, within, 0), z: knots([...l.z], 0.24, 2) }
    count += k.x.length + k.y.length + k.z.length
    return k
  })
  // moments when the flock is well spread about the middle: good ones to fly through on the way between shapes
  const moments = []
  for (let s = 0; s < T; s += 0.25) {
    const q = Math.round(s * HZ), xs = out.map(l => l.x[q]), ys = out.map(l => l.y[q])
    const mean = v => v.reduce((a, b) => a + b, 0) / v.length, sd = v => { const m = mean(v); return Math.sqrt(mean(v.map(u => (u - m) ** 2))) }
    if (sd(xs) > 62 && sd(xs) < 150 && sd(ys) > 38 && sd(ys) < 110 && Math.abs(mean(xs)) < 70 && Math.abs(mean(ys)) < 60) moments.push(s)
  }
  stills[name] = still(out, T, moments[Math.floor(moments.length / 3)] ?? T / 3)
  const file = { seconds: round(T, 4), bar: round(BAR, 4), lag, leaders, birds: flockOf.map(row => row.map(g => g.ink)), moments }
  writeFileSync(join(root, `flock/${name}.json`), JSON.stringify(file))
  console.log(`${name}: ${T.toFixed(1)} s, ${plan.map(p => p.scene).join(' > ')}; ${(count / L).toFixed(0)} keyframes a leader, ${moments.length} good moments to pass through`)
}

// ---- the Flock avatar: which performance each state flies, what it is called, and a still of it ----

const skinPath = join(root, 'flock/skin.json')
const before = existsSync(skinPath) ? JSON.parse(readFileSync(skinPath, 'utf8')) : null
const modes = {}
for (const [mode, { performance, label, color }] of Object.entries(config.avatar)) {
  modes[mode] = { color, label, flock: performance, frames: [stills[performance] ?? before?.modes?.[mode]?.frames?.[0] ?? ''] }
}
writeFileSync(skinPath, JSON.stringify({ background: '#04110b', modes }))
