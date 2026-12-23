#!/usr/bin/env node
/*
 * Bakes the octopus (`/avatar octopus`): node tools/bake-octopus.mjs [state ...]
 *
 * An octopus under water, not quite of this earth: a small calm eye on top of the head, the body
 * hanging behind it like a bag, eight long arms with a web between them, beaded with suckers. It is a model
 * in 3D, all of it worked out here (nothing but Node is needed), drawn as shaded characters like the other avatars.
 *
 * It swims a round, near and far, in slow strokes, and once a round it sinks and pushes itself up again with all its arms at
 * once (see `since`). Otherwise each arm moves by itself, and each part of it does what
 * the part before it did a moment ago, and stays a little behind where the body went, as things do in water.
 * Every wave fits the loop a whole number of times, so the loop has no seam.
 *
 * It thinks with its skin: it swims on just the same, and patterns of light run all over it (see `thoughts`).
 * It writes as a murmuration (see bake-flock.mjs), one of its own.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { murmuration } from './bake-flock.mjs'

const dir = join(resolve(dirname(new URL(import.meta.url).pathname), '..'), 'ascii/octopus')
const FPS = 30, COLS = 88, ROWS = 36, W = 560, H = 462
const RAMP = ' .,-~:;=!*#$@', TAU = Math.PI * 2, rad = d => (d * Math.PI) / 180
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const soft = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** How it swims. seconds: one loop; strokes: how many in it; roam: how far it wanders round the box (1: most of it); push: when it pushes itself up from the bottom, if it does. x is to the right, y down, z toward us, all in the box's pixels (560 by 462). */
const LONG_SWIM = { seconds: 20, strokes: 3, roam: 1, push: 0.64 }, SHORT_SWIM = { seconds: 6, strokes: 1, roam: 0.3 }
let SWIM = LONG_SWIM
/** How many times something goes round in a loop, which does so `n` times in the long one. */
const turns = n => Math.max(1, Math.round((n * SWIM.seconds) / LONG_SWIM.seconds))
const stroke = u => { const p = SWIM.strokes * u + 0.05 * Math.sin(TAU * u + 1); return p + 0.09 * Math.sin(TAU * p) }
/** How far open the arms are, 0 to 1. */
const open = u => 0.5 + 0.5 * Math.cos(TAU * stroke(u))
/**
 * Once a round it sinks to the bottom and pushes itself up from there with all its arms at once: they lift and spread, the web
 * wide open between them, sweep down together, and close behind it as it shoots up. In seconds from the moment they start down:
 */
const since = u => (SWIM.push ? ((((u - SWIM.push + 0.5) % 1) + 1) % 1 - 0.5) * SWIM.seconds : -99)
const sunk = u => { const t = since(u); return PUSH.deep * soft(t, -5, -0.9) * (1 - soft(t, 0.4, 3.3)) - 16 * bump(t, 3.7, 1) }
const PUSH = { deep: 165, down: 2.3 }
/** Where the body is: it swims a round, toward us and big, then off along the sides and small, and every stroke lifts it. */
const place = u => [44 + SWIM.roam * (66 * Math.sin(TAU * u) + 10 * Math.sin(2 * TAU * u + 1)), SWIM.roam * 14 * Math.sin(2 * TAU * u + 0.6) + 15 * Math.cos(TAU * (stroke(u) - 0.17)) - 122 + sunk(u), 0]
/** Which way its arms stream, and how strongly: away from where it is going. */
const stream = u => -0.28 - 0.2 * SWIM.roam * Math.cos(TAU * (u - 0.04))
const near = u => 1 + SWIM.roam * (0.1 * Math.cos(TAU * u) + 0.09 * Math.cos(2 * TAU * u))

/**
 * The arms, each with a mind of its own, as an octopus's have: how far it is raised, where it points, how it curls and rolls
 * all wander by themselves, at their own pace, and the body's strokes only nudge them.
 * They stand so that seen from the front no two are in line: by turns a front and a back one, evenly from left to right.
 */
export const ARMS = (() => {
  const R = rng(11)
  // something that wanders between -1 and 1: a few slow waves, each a whole number of times round the loop
  const wander = (...times) => { const w = times.map((n, i) => [n, R() * TAU, 1 / (1 + 0.45 * i)]), all = w.reduce((n, x) => n + x[2], 0) * 0.75; return u => w.reduce((n, [k, p, a]) => n + a * Math.sin(TAU * turns(k) * u + p), 0) / all }
  const pace = [[1, 3], [2, 3], [1, 2], [2, 3], [1, 2], [3, 1], [2, 1], [1, 2, 3]]
  return Array.from({ length: 8 }, (_, i) => {
    const x = -0.96 + (i * 1.92) / 7, P = pace[i], Q = pace[(i + 3) % 8]
    return { x, star: rad([36, 66, -56, 100, -76, 62, -46, 38][i]), at: (i % 2 ? -1 : 1) * Math.acos(x), long: 0.92 + 0.22 * R(), p: R() * TAU, room: 16 + 60 * R(), raise: wander(...P), point: wander(...Q), curl: wander(...pace[(i + 5) % 8]), roll: wander(...Q), k: [2, 2, 1, 3, 2, 2, 3, 1][i], len: 0.75 + 0.45 * R(), wave: wander(...P) }
  }).sort((a, b) => a.at - b.at)
})()
/** star: how far up each points when all are spread for a push, in radians. LONG, THICK: an arm, in pixels; FAN: how far they spread to the sides; WAVE: how much they bend as they flow. */
const LONG = 403, THICK = 15.5, STEPS = 84, FAN = 0.95, WAVE = 0.8

/** An arm's middle line at moment `u`, in the body's own frame, with how thick it is and which way its suckers face. */
export function arm(a, u) {
  const pts = [], ds = (LONG * a.long) / STEPS, here = place(u), side = Math.sign(Math.cos(a.at)) || 1
  const front = Math.sin(a.at) > 0 && Math.abs(a.x) < 0.9 // those would hide the face, if they rose as high as the others
  let p = [Math.cos(a.at) * 13, 0, Math.sin(a.at) * 13]
  for (let i = 0; i <= STEPS; i++) {
    const s = i / STEPS, then = u - (2.4 * s) / SWIM.seconds // what the root does, the tip does a moment later
    const up = clamp((front ? 0.36 : Math.abs(a.x) < 0.5 ? 0.3 : 0.56) + (front ? 0.3 : 0.36) * a.raise(then) + 0.14 * (2 * open(then) - 1), -0.1, 1)
    // the angle it runs at: 0 is straight out, a quarter turn straight down
    const low = mix(1.05, 1.5, soft(s, 0, 0.3)), high = mix(0.75, 0.3, soft(s, 0, 0.12)) + 1.3 * soft(s, 0.1, 0.62)
    const wave = (WAVE + 0.3 * WAVE * a.wave(then)) * s ** 0.7 * Math.sin(TAU * (turns(a.k) * u - a.len * s) + a.p)
    const t = mix(1.3, mix(low, high, up), soft(s, 0.03, 0.14)) + wave + 1.3 * a.curl(then) * s ** 3
    const f = a.at + 0.16 * a.point(then) * soft(s, 0, 0.3) + 0.12 * s * Math.sin(TAU * (turns(a.k) * u - 0.9 * s) + a.p + 2)
    const out = [Math.cos(f), 0, Math.sin(f)]
    // they fan out from left to right, so that they seldom cross, and hang down aslant, never flat
    const x = out[0] * Math.cos(t) + (FAN * (a.x + 0.3 * a.point(then)) + 1.2 * stream(then)) * soft(s, 0.05, 0.6), y = Math.sin(t)
    let along = unit([x, y + 0.9 * soft(0.75 - y, 0, 0.75) * soft(s, 0.2, 0.5), out[2] * Math.cos(t)]), tilt = t
    // as it pushes, they all do the same, each a little before or after the others, and the tips after the roots: open, each its own
    // way out like the points of a star, then down, and together in one stream that winds after the body
    const T = since(u) - 0.5 * s - 0.12 * a.roll(0), all = soft(T, -3.1, -0.9) * (1 - soft(T, 2.3, 4.3)), sweep = mix(soft(T, 0, PUSH.down), clamp(T / PUSH.down), 0.35)
    if (all > 0) {
      const out = Math.sign(a.x), flat = Math.hypot(along[0], along[1]), now = Math.atan2(along[1], along[0] * out)
      const wide = -a.star + (a.star > 0 ? 0.35 : 0) * (1 - soft(s, 0, 0.4)) + (a.star > 0 ? 1.1 + 0.4 * a.curl(0) : -0.25) * soft(s, 0.6, 1) + 0.3 * wave
      const shut = TAU / 4 - out * (0.5 * a.x * (1 - 1.8 * soft(s, 0.15, 0.7)) - 0.3 * soft(s, 0, 0.5) + 0.42 * soft(s, 0.1, 0.6) * Math.sin(TAU * (0.9 * s - 0.45 * T) + 0.25 * a.p)) + 0.2 * wave
      const to = mix(now, mix(wide, shut, sweep), all), long = mix(flat, 0.96, all)
      along = unit([out * Math.cos(to) * long, Math.sin(to) * long, mix(along[2], a.star > 0 ? mix(-0.42, -0.1, sweep) : 0.3, all)])
      tilt = mix(t, to, all)
    }
    const inn = [-out[0] * Math.sin(tilt), Math.cos(tilt), -out[2] * Math.sin(tilt)], inward = unit(add(inn, along, -dot(inn, along))), beside = unit(cross(along, inward))
    // it rolls over, so that its suckers come round to where they can be seen
    const roll = (Math.sin(a.at) > 0 ? side * 1.5 : side * 0.35) * soft(s, 0.04, 0.3) + 0.7 * s * a.roll(then)
    const under = add(inward.map(x => x * Math.cos(roll)), beside, Math.sin(roll))
    const late = place(u - (2 * s ** 1.3) / SWIM.seconds), drag = 0.8 * s
    pts.push({ s, p: [p[0] + (late[0] - here[0]) * drag, p[1] + (late[1] - here[1]) * drag * 0.6, p[2]], r: THICK * (1 - 0.8 * s ** 0.8) * mix(0.6, 1.1, soft(s, 0, 0.07)) + 0.9, under, along })
    p = add(p, along, ds)
  }
  // where the box has no room for all of it, it tilts toward us or away, and so looks shorter: it never lies down along the edge
  const size = LOOK.size * near(u), tall = H / 2 - a.room - here[1], wide = W / 2 - 24
  const over = pts.reduce((m, q) => { const x = q.p[0] * size; return m + Math.max(0, (q.p[1] * size) / tall) ** 12 + Math.max(0, x / (wide - here[0])) ** 12 + Math.max(0, -x / (wide + here[0])) ** 12 }, 0) ** (1 / 12) * 0.85
  const fits = 1 / (1 + over ** 10) ** 0.1
  if (fits < 1) for (const q of pts) { const f = mix(1, fits, soft(q.s, 0, 0.3)); q.p = [q.p[0] * f, q.p[1] * f, q.p[2] + Math.sign(Math.sin(a.at)) * Math.hypot(q.p[0], q.p[1]) * Math.sqrt(1 - f * f) * 0.35] }
  return pts
}
/** Soft noise over a plane, 0 to 1. */
const noise = (x, y, seed) => {
  const at = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
  const i = Math.floor(x), j = Math.floor(y), a = soft(x - i, 0, 1), b = soft(y - j, 0, 1)
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b)
}
/**
 * How its skin plays as it thinks. It is never without a pattern: all of the body wears one, lighter and darker, and that moves.
 * Every few seconds the next one, of another kind, comes in behind a bright front that sets out at the back of the head and runs
 * down the arms, each arm passing it on at its own pace; now and then it sets out at the tip of one arm instead, runs up to
 * the head, and from there down all the others. `q` is how far along its body a place is: the back of the head at -HEAD, the
 * arms' roots at 0, their tips at 1; `t` is the angle round it there; `x` how many seconds the pattern has been at it.
 */
const HEAD = 0.47
/** An arm is only four or five characters across in the pane: what tells the patterns apart there is their rhythm along it. So all are big. */
const crisp = v => soft(v, -0.3, 0.3), part = v => v - Math.floor(v)
const PATTERNS = [
  (q, t, e, x) => crisp(Math.cos(TAU * (q * e.fine - x * 0.55))), // bands that march down it
  (q, t, e, x) => { const f = part(q * e.fine * 0.62 - x * 0.42); return f > 0.9 ? soft(f, 0.9, 0.97) * 0 + (f - 0.9) * 10 : 1 - soft(f, 0.05, 0.75) * 0.95 }, // comets, one after another: a bright head, and a tail that fades
  (q, t, e, x) => crisp(3 * (noise(q * e.fine * 1.9 - x * 0.5, (t / TAU) * 3 + 9, e.seed) - 0.5 + 0.12 * Math.sin(x * 2.4 + 5 * q + e.seed))), // blots, that swell, shrink and drift
  (q, t, e, x) => crisp(Math.sin(TAU * q * e.fine * 0.75 + t - x * 3.2)), // a stripe that winds round and climbs
  (q, t, e, x) => { const a = Math.sin(TAU * q * e.fine * 0.7) * Math.sin(t + 0.6), b = Math.cos(TAU * q * e.fine * 0.7) * Math.cos(t + 0.6), w = 0.5 + 0.5 * Math.sin(x * 2.6 - 3 * q); return crisp(1.7 * mix(a, b, soft(w, 0.2, 0.8))) }, // chequers that turn into each other
  (q, t, e, x) => 1 - 1.05 * bump(part(q * 0.72 - x * 0.24) - 0.5, 0, 0.17), // dark clouds, broad and slow, passing over a bright skin
  (q, t, e, x) => soft(0.5 + 0.5 * Math.cos(TAU * (q * e.fine * 0.5 + x * 0.3)) * Math.cos(TAU * (q * e.fine * 0.95 - x * 0.45)), 0.3, 0.75), // two waves that go through each other
]
export function thoughts(seed, seconds) {
  const R = rng(seed), plays = [], n = Math.max(1, Math.round(seconds / 4.4)), kinds = []
  while (kinds.length < n) { const k = Math.floor(R() * PATTERNS.length); if (!kinds.slice(-4).includes(k) && !(kinds.length === n - 1 && k === kinds[0])) kinds.push(k) }
  for (let k = 0; k < n; k++) plays.push({ at: ((k + 0.35 * (R() - 0.5)) * seconds) / n, kind: kinds[k], up: k % 3 === 2 ? Math.floor(R() * 8) : -1, speed: 0.42 + 0.22 * R(), seed: 1 + Math.floor(R() * 1e6), fine: 2.7 + 1 * R(), arms: Array.from({ length: 8 }, () => ({ pace: 0.8 + 0.5 * R(), wait: 0.7 * R(), shift: 0.9 * (R() - 0.5), bright: 0.9 + 0.2 * R() })) })
  /** How bright the skin is at moment `u` on arm `i` (-1: the head), about 0.2 to 1.2. */
  return (u, i, q, t) => {
    // which has come by here last, and which was here before it
    let now = null, was = null, first = 1e9, second = 1e9
    for (const e of plays) {
      const own = i < 0 ? null : e.arms[i], down = e.speed * (own ? mix(1, own.pace, soft(q, 0, 0.3)) : 1), wait = own ? own.wait * soft(q, 0, 0.5) : 0
      const comes = e.up < 0 ? (q + HEAD) / down + wait : i === e.up ? (1 - q) / (e.speed * 1.5) : 1 / (e.speed * 1.5) + Math.abs(q) / down + wait
      const here = (((u * seconds - e.at - comes) % seconds) + seconds) % seconds
      if (here < first) { was = now; second = first; now = e; first = here } else if (here < second) { was = e; second = here }
    }
    const of = (e, x) => { const own = i < 0 ? null : e.arms[i], a = own ? soft(q, 0, 0.35) : 0, Q = (q < 0 ? q * 1.5 : q) + a * (own ? own.shift : 0); return PATTERNS[e.kind](Q, t, e, x) * (own ? mix(1, own.bright, a) : 1) }
    const there = first + (((u * seconds - now.at - first) % seconds) + seconds) % seconds // since it set out: its pattern moves as one
    const before = was ? second + (((u * seconds - was.at - second) % seconds) + seconds) % seconds : 0
    const p = mix(was ? of(was, before) : 0.5, of(now, there), soft(first, 0.05, 0.45))
    return mix(0.24, 1.0, clamp(p)) + 0.5 * bump(first, 0.16, 0.17) // the front itself
  }
}

/** Near the box's edge things bend away from it: nothing gets farther out than `most`, and it begins `from` before that. */
const wall = (v, most, from) => { const a = Math.abs(v) - most + from; return a <= 0 ? v : Math.sign(v) * (most - from + from * Math.tanh(a / from)) }
const bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2))

/** Everything there is to see at moment `u`, as triangles into a picture `w` by `h` that knows how far off each point is. */
export function draw(u, w, h, look) {
  const depth = new Float32Array(w * h).fill(-1e9), light = new Float32Array(w * h), whose = new Int8Array(w * h), sx = w / W, sy = h / H
  const size = look.size * near(u), here = place(u), ahead = place(u + 0.35 / SWIM.seconds), behind = place(u - 0.35 / SWIM.seconds)
  const lean = clamp((ahead[0] - behind[0]) / 90, -0.3, 0.3), yaw = look.yaw + 0.16 * SWIM.roam * Math.sin(TAU * u + 2.2), pitch = look.pitch + 0.08 * Math.sin(TAU * 2 * u)
  const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cl = Math.cos(lean), sl = Math.sin(lean)
  const turn = ([x, y, z]) => { [x, z] = [x * cy + z * syw, z * cy - x * syw]; [y, z] = [y * cp - z * sp, y * sp + z * cp]; return [x * cl - y * sl, x * sl + y * cl, z] }
  const see = p => { const [x, y, z] = turn(p), k = size / (1 - z / 1100); return [(W / 2 + wall(here[0] + x * k, W / 2 - 14, 80)) * sx, (H / 2 + wall(here[1] + y * k, H / 2 - 12, 40)) * sy, z] }
  const L = unit([-0.6, -0.62, 0.62])
  let who = 0 // 1 to 8: that arm; 9: the web; 10: the head
  const tri = (a, b, c, paint) => {
    const x0 = Math.max(0, Math.floor(Math.min(a.v[0], b.v[0], c.v[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(a.v[0], b.v[0], c.v[0]))), y0 = Math.max(0, Math.floor(Math.min(a.v[1], b.v[1], c.v[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(a.v[1], b.v[1], c.v[1])))
    const d = (b.v[0] - a.v[0]) * (c.v[1] - a.v[1]) - (c.v[0] - a.v[0]) * (b.v[1] - a.v[1]); if (Math.abs(d) < 1e-6) return
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5, Y = y + 0.5, m = ((b.v[0] - X) * (c.v[1] - Y) - (c.v[0] - X) * (b.v[1] - Y)) / d, n = ((c.v[0] - X) * (a.v[1] - Y) - (a.v[0] - X) * (c.v[1] - Y)) / d, o = 1 - m - n
      if (m < -1e-4 || n < -1e-4 || o < -1e-4) continue
      const z = m * a.v[2] + n * b.v[2] + o * c.v[2], i = y * w + x
      if (z <= depth[i]) continue
      const N = unit([m * a.n[0] + n * b.n[0] + o * c.n[0], m * a.n[1] + n * b.n[1] + o * c.n[1], m * a.n[2] + n * b.n[2] + o * c.n[2]])
      const lit = paint(N, m * a.a + n * b.a + o * c.a, m * a.b + n * b.b + o * c.b)
      depth[i] = z; light[i] = lit; whose[i] = who
    }
  }
  const sheet = (rowsOf, paint, round) => { for (let i = 0; i + 1 < rowsOf.length; i++) { const A = rowsOf[i], B = rowsOf[i + 1], n = A.length; for (let j = 0; j < (round ? n : n - 1); j++) { const k = (j + 1) % n, wrap = v => (round && k === 0 ? { ...v, b: v.b + TAU } : v); tri(A[j], wrap(A[k]), B[j], paint); tri(wrap(A[k]), wrap(B[k]), B[j], paint) } } }
  const shade = (N, amb, tone, rim) => { const d = Math.max(0, dot(N, L)), f = clamp(N[2]); return tone * (amb + (1 - amb) * d ** 1.5) * (0.3 + 0.7 * f ** 0.6) + rim * (1 - f) ** 3 * clamp(-N[1] + 0.3) }

  const arms = ARMS.map(a => arm(a, u)), dark = look.light ? 0.1 : 1, lit = look.light ? (i, q, t, N) => look.light(u, i, q, t) * (0.26 + 0.5 * clamp(N[2]) ** 1.2 + 0.4 * Math.max(0, dot(N, L))) : () => 0, glow = (s, a) => (look.light ? 0 : 1) * bump(((((s * 0.8 - SWIM.strokes * u * 1 + a.p / TAU) % 1) + 1) % 1), 0.5, 0.13)
  // the arms, and on their under sides two rows of suckers
  arms.forEach((pts, i) => {
    who = i + 1
    const rings = pts.map(q => { const side = unit(cross(q.along, q.under)); return Array.from({ length: 12 }, (_, j) => { const t = (j / 12) * TAU, n = add([0, 0, 0].map((_, k) => q.under[k] * Math.cos(t)), side, Math.sin(t)); return { v: see(add(q.p, n, q.r)), n: turn(n), a: q.s, b: t } }) })
    sheet(rings, (N, s, t) => dark * shade(N, 0.12 + 0.2 * s, 0.8 + 0.35 * glow(s, ARMS[i]), 0.15) + lit(i, s, t, N), true)
    let next = 0.1
    pts.forEach((q, j) => {
      while (j + 1 < pts.length && next < pts[j + 1].s && next < 0.58) {
        const f = (next - q.s) * STEPS, b = pts[j + 1], p = q.p.map((x, k) => mix(x, b.p[k], f)), r = mix(q.r, b.r, f), side = unit(cross(q.along, q.under)), big = r * 0.46 * (1 - 0.75 * soft(next, 0.4, 0.58)) // on the thin ends they would be smaller than a character, and only flicker
        for (const m of [-1, 1]) bead(add(add(p, q.under, r * 0.86), side, m * r * 0.62), big, look.light ? 0.08 + 1.0 * look.light(u, i, next, 0) : 1.05 - 0.25 * next + 0.25 * glow(next, ARMS[i]))
        next += Math.max(0.0105, (r * 1.35) / (LONG * ARMS[i].long))
      }
    })
  })
  function bead(p, r, tone) {
    const [x, y, z] = see(p), rx = r * sx * size, ry = r * sy * size
    for (let Y = Math.max(0, Math.floor(y - ry)); Y <= Math.min(h - 1, y + ry); Y++) for (let X = Math.max(0, Math.floor(x - rx)); X <= Math.min(w - 1, x + rx); X++) {
      const a = (X + 0.5 - x) / rx, b = (Y + 0.5 - y) / ry, q = a * a + b * b; if (q > 1) continue
      const c = Math.sqrt(1 - q), Z = z + r * c, i = Y * w + X; if (Z > depth[i]) { depth[i] = Z; whose[i] = who; light[i] = tone * (0.55 + 0.45 * Math.max(0, dot([a, b, c], L))) }
    }
  }
  // the web between them
  const n = 10, m = 16
  who = 9
  arms.forEach((A, i) => {
    const B = arms[(i + 1) % 8], P = []
    for (let r = 0; r <= m; r++) P.push(Array.from({ length: n + 1 }, (_, c) => {
      const v = c / n, sag = 4 * v * (1 - v), s = (r / m) * 0.36 * (1 - 0.4 * sag), f = s * STEPS, k = Math.floor(f), g = f - k, at = Q => Q[k].p.map((x, e) => mix(x, Q[k + 1].p[e], g)), a = at(A), b = at(B)
      const p = a.map((x, e) => mix(x, b[e], v)), belly = 1 + 0.13 * sag * soft(s, 0, 0.25) * (0.4 + 0.6 * Math.sin(TAU * (2 * u - s) + i * 2.1))
      return { p: [p[0] * belly, p[1] - 5 * sag * s, p[2] * belly], s: r / m, v }
    }))
    const g = P.map((row, r) => row.map((q, c) => { const d = (a, b) => add(P[a[0]][a[1]].p, P[b[0]][b[1]].p, -1), t = d([Math.min(m, r + 1), c], [Math.max(0, r - 1), c]), x = d([r, Math.min(n, c + 1)], [r, Math.max(0, c - 1)]); let N = turn(unit(cross(t, x))); if (N[2] < 0) N = N.map(e => -e); return { v: see(q.p), n: N, a: q.s, b: q.v } }))
    // thin skin: light comes through it, and folds run down it
    sheet(g, (N, s, v) => ((0.12 + 0.3 * Math.abs(dot(N, L)) ** 1.2) * look.web * (1 + 0.3 * Math.sin(v * TAU * 2.5 + 5 * s)) * (1 - 0.25 * s) + 0.35 * soft(s, 0.88, 1) * look.web) * (look.light ? 0.15 + 1.25 * look.light(u, v < 0.5 ? i : (i + 1) % 8, s * 0.36, 1) : 1), false)
  })
  // the head: rings round a line that goes up from between the arms to the eyes, and from there bends over backward: the
  // body hangs behind the head like a bag. It squeezes as the arms close.
  const squeeze = open(u - 0.25 / SWIM.seconds) - 1.2 * bump(since(u), 1.2, 0.8), rings = [], M = 66, K = 72, back = look.back + 0.12 * Math.sin(TAU * 2 * u + 1) - lean * 0.4 - 0.35 * bump(since(u), 2, 1.1)
  let p = [0, 52, 4]
  for (let i = 0; i <= M; i++) {
    const s = i / M, t = 0.12 + back * soft(s, 0.16, 0.62) // how far it leans back by here
    const dirn = unit([-Math.sin(t) * look.aside[0], -Math.cos(t), -Math.sin(t) * look.aside[1]]), X = unit(cross([0, 0, 1], dirn)), Z = cross(dirn, X)
    const r = Math.sqrt(clamp(1 - clamp((s - 0.72) / 0.28) ** 2.4)) * (mix(27, 26, soft(s, 0, 0.3)) + (15 + 3 * squeeze) * soft(s, 0.42, 0.74)) + 0.01
    rings.push({ p, X, Z, dirn, r, s }); p = add(p, dirn, look.head / M)
  }
  const off = (t, at) => ((((t - at + Math.PI) % TAU) + TAU) % TAU) - Math.PI
  // its eyes are two knobs that stand out from the sides of the head: how far a place is from the middle of one, in its widths
  const { at: EYE, wide, high } = look.knob, knob = (s, t, at) => Math.hypot((off(t, at) * 27) / wide, ((s - EYE) * look.head) / wide)
  const places = rings.map(q => Array.from({ length: K }, (_, j) => { const t = (j / K) * TAU, n = add(q.X.map(x => x * Math.cos(t)), q.Z, Math.sin(t)); return { t, n, p: add(q.p, n, q.r + high * look.eyes.reduce((m, at) => Math.max(m, Math.exp(-((knob(q.s, t, at) * 0.95) ** 4))), 0)) } }))
  const skin = rings.map((q, i) => {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(M, i + 1)], slope = (b.r - a.r) / (look.head * (b.s - a.s))
    return places[i].map(({ t, n, p }, j) => {
      let N = unit(add(n, q.dirn, -clamp(slope, -6, 6)))
      if (Math.abs(q.s - EYE) * look.head < 2.2 * wide) { // there, square to the skin as it really lies
        const x = unit(cross(add(places[i][(j + 1) % K].p, places[i][(j + K - 1) % K].p, -1), add(places[i + 1][j].p, places[i - 1][j].p, -1)))
        N = dot(x, n) < 0 ? x.map(e => -e) : x
      }
      return { v: see(p), n: turn(N), a: q.s, b: t }
    })
  })
  who = 10
  sheet(skin, (N, s, t) => {
    let c = lit(-1, -HEAD * s, t, N) + dark * shade(N, 0.13, 1.1, 0.2) * (0.88 + 0.12 * Math.sin(5 * t + 9 * s + 2 * Math.sin(3 * t)) * Math.sin(17 * s + 2 * Math.cos(2 * t)) * soft(s, 0.35, 0.5))
    // an eye on each side: a small smooth knob, much as bright as the head, in a dark socket. It is some seven characters by three in
    // the pane, too small for anything in it to be made out. As it thinks it is never quite dark, so that it can still be seen
    for (const at of look.eyes) {
      const d = knob(s, t, at)
      c = mix(c * (1 - 0.96 * bump(d, 1.65, 0.55)), 0.35 * c + (look.light ? 0.4 : 0.55), 1 - soft(d, 0.85, 1.1))
    }
    return c
  }, true)
  return { depth, light, whose, lines: arms.map(pts => pts.map(q => see(q.p))) }
}

/** The picture at moment `u`, in characters. */
export function octopus(u, cols, rows, look = LOOK) {
  const SX = 4, SY = 8, w = cols * SX, h = rows * SY, { depth, light } = draw(u, w, h, look), out = new Float32Array(cols * rows), there = new Float32Array(cols * rows)
  const reach = [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2], [-5, 0], [5, 0], [0, -5], [0, 5]]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, z = depth[i]; if (z < -1e8) continue
    // what lies behind something else is dark along its edge, and dimmer the farther off it is
    let hid = 0; reach.forEach(([a, b], k) => { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && depth[Y * w + X] > z + 11) hid = Math.max(hid, k < 8 ? 0.85 : 0.5) })
    there[Math.floor(y / SY) * cols + Math.floor(x / SX)] += (1 - hid) / (SX * SY)
    out[Math.floor(y / SY) * cols + Math.floor(x / SX)] += (light[i] * (1 - hid) * mix(0.62, 1.1, soft(z, -100, 60))) / (SX * SY)
  }
  return Array.from({ length: rows }, (_, r) => { let l = ''; for (let c = 0; c < cols; c++) { const b = 1 - Math.exp(-out[r * cols + c] * look.gain), v = look.light ? Math.max(12 * mix(b, soft(b, 0.05, 0.85), 0.35), there[r * cols + c] > 0.3 ? 1 : 0) : 12 * b; l += RAMP[v < 0.55 ? 0 : Math.min(12, Math.round(v))] } return l.trimEnd() }).join('\n')
}
export const LOOK = { size: 0.86, yaw: 0.1, pitch: 0.12, back: 1.95, aside: [0.92, 0.38], head: 190, eyes: [rad(93), rad(-80)], knob: { at: 0.38, wide: 13, high: 17 }, web: 0.75, gain: 3.4 }

const LABELS = { idle: 'Idle', thinking: 'Thinking', talking: 'Writing', tool: 'Running', done: 'Done' }
/** How it thinks: swimming on just as it does when idle, frame for frame, with patterns of light all over its skin. Each seed is a take of its own. */
const THINKING = [3, 8, 21]
/** How it writes: as a flock, which flies like no other avatar's (its seed is its own), broad and slow, as a shoal does. */
const WRITING = { seconds: 24, seed: 79, pace: 0.95, open: 1 }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(dir, { recursive: true })
  const range = n => Array.from({ length: n }, (_, f) => f)
  const swims = (cols, rows, swim, seed) => { SWIM = swim; const n = swim.seconds * FPS, look = seed ? { ...LOOK, light: thoughts(seed, swim.seconds) } : LOOK, all = range(n).map(f => octopus(f / n, cols, rows, look)); SWIM = LONG_SWIM; return all }
  const writes = (cols, rows, seconds, birds) => { const m = murmuration({ ...WRITING, seconds, birds, fps: FPS, cols, rows }); return range(m.N).map(f => m.frame(f)) }
  const bake = { idle: small => (small ? swims(48, 20, SHORT_SWIM) : swims(COLS, ROWS, LONG_SWIM)), thinking: (small, take = 0) => (small ? swims(48, 20, SHORT_SWIM, THINKING[0]) : swims(COLS, ROWS, LONG_SWIM, THINKING[take])), talking: small => (small ? writes(48, 20, 5, 1500) : writes(72, 30, WRITING.seconds, 3400)) }
  // the first frame to the full size of the grid, so that all states are placed alike
  const save = (file, frames, cols, rows) => writeFileSync(join(dir, file), [frames[0].split('\n').map((l, r) => (r === rows - 1 ? l.padEnd(cols) : l)).join('\n'), ...frames.slice(1)].join('\f'))
  for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(bake)) {
    const long = bake[name](false), small = bake[name](true)
    save(`${name}-${COLS}.txt`, long, ...(name === 'talking' ? [72, 30] : [COLS, ROWS]))
    if (name === 'thinking') for (let take = 1; take < THINKING.length; take++) save(`${name}-${COLS}-${take + 1}.txt`, bake[name](false, take), COLS, ROWS)
    save(`${name}-48.txt`, small, 48, 20) // where a whole loop has to fit in one drawing: smaller and shorter
    console.log(`${name}: ${long.length} frames, ${Math.round(long.reduce((n, f) => n + f.replace(/\s/g, '').length, 0) / long.length)} characters each; small ${Math.round(small.join('').length / 1000)}K`)
  }
  const still = { idle: octopus(0.05, 72, 30), thinking: octopus(0.05, 72, 30, { ...LOOK, light: thoughts(THINKING[0], LONG_SWIM.seconds) }), talking: murmuration({ ...WRITING, fps: FPS, cols: 62, rows: 26 }).frame(60) }
  const modes = Object.fromEntries(Object.entries(LABELS).map(([name, label]) => [name, {
    color: '#bdf7c8', label, ramp: RAMP.trim(), msPerFrame: 1000 / FPS, anywhere: true,
    ...(name in bake ? {} : { as: 'idle' }), // not drawn yet: until then it goes on swimming
    ...(name === 'idle' ? { near: ['thinking'], step: true } : name === 'thinking' ? { near: ['idle', 'thinking'], step: true, takes: THINKING.length } : {}),
    frames: [still[name] ?? still.idle],
    stream: { dir: 'ascii/octopus', sizes: [['48', 48]], count: (name === 'talking' ? 5 : 6) * FPS },
  }]))
  writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: '#04110b', draw: COLS, modes }))
}
