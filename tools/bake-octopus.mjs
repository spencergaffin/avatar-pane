#!/usr/bin/env node
/*
 * Bakes the octopus (`/avatar octopus`): node tools/bake-octopus.mjs [state ...]
 *
 * An octopus under water, not quite of this earth: a long swept-back head with big slanted eyes, eight arms
 * with a web between them, beaded with suckers. It is a model in 3D, all of it worked out here (nothing but
 * Node is needed), drawn as shaded characters like the other avatars.
 *
 * It swims in strokes: the arms open like an umbrella, close, and it glides. Each part of an arm does what
 * the part before it did a moment ago, and stays a little behind where the body went, as things do in water.
 * Every wave fits the loop a whole number of times, so the loop has no seam.
 *
 * It writes as a murmuration (see bake-flock.mjs), one of its own.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { murmuration } from './bake-flock.mjs'

const dir = join(resolve(dirname(new URL(import.meta.url).pathname), '..'), 'ascii/octopus')
const FPS = 30, COLS = 92, ROWS = 38, W = 560, H = 462
const RAMP = ' .,-~:;=!*#$@', TAU = Math.PI * 2, rad = d => (d * Math.PI) / 180
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const soft = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** How it swims. seconds: one loop; strokes: how many in it; roam: how far it wanders round the box (1: most of it). x is to the right, y down, z toward us, all in the box's pixels (560 by 462). */
const LONG_SWIM = { seconds: 20, strokes: 3, roam: 1 }, SHORT_SWIM = { seconds: 6, strokes: 1, roam: 0.3 }
let SWIM = LONG_SWIM
/** How many times something goes round in a loop, which does so `n` times in the long one. */
const turns = n => Math.max(1, Math.round((n * SWIM.seconds) / LONG_SWIM.seconds))
const stroke = u => { const p = SWIM.strokes * u + 0.05 * Math.sin(TAU * u + 1); return p + 0.09 * Math.sin(TAU * p) }
/** How far open the arms are, 0 to 1. */
const open = u => 0.5 + 0.5 * Math.cos(TAU * stroke(u))
/** Where the body is: it wanders round the box, and every stroke lifts it. */
const place = u => [26 + SWIM.roam * (74 * Math.sin(TAU * u) + 16 * Math.sin(2 * TAU * u + 1)), SWIM.roam * 13 * Math.sin(2 * TAU * u + 0.6) + 20 * Math.cos(TAU * (stroke(u) - 0.17)) - 36, 0]

const ARMS = (() => {
  const R = rng(8)
  return Array.from({ length: 8 }, (_, i) => ({
    at: ((i + 0.5) / 8) * TAU + 0.16 * (R() - 0.5), long: 0.9 + 0.28 * R(), p: R() * TAU, q: R() * TAU, curl: (R() < 0.5 ? -1 : 1) * (0.7 + 0.6 * R()), lift: (R() - 0.5) * 0.35, k: 1 + (i % 2),
  }))
})()
const LONG = 228, THICK = 17, STEPS = 54

/** An arm's middle line at moment `u`, in the body's own frame, with how thick it is and which way its suckers face. */
function arm(a, u, look) {
  const pts = [], ds = (LONG * a.long) / STEPS
  let p = [Math.cos(a.at) * 17, 26, Math.sin(a.at) * 17]
  const here = place(u)
  for (let i = 0; i <= STEPS; i++) {
    const s = i / STEPS, then = u - (0.95 * s) / SWIM.seconds, o = 0.3 + 0.7 * open(then)
    // the angle it runs at: 0 is straight out, a quarter turn straight down
    const shut = mix(0.2, 1.6, soft(s, -0.05, 0.4)), wide = mix(-0.5, 1.95, soft(s, 0.05, 0.84))
    const wave = 0.62 * s * Math.sin(TAU * (turns(a.k * 2) * u - 1.15 * s) + a.p) + 0.26 * s * Math.sin(TAU * (turns(5) * u - 1.9 * s) + a.q)
    const tip = a.curl * 2.3 * s ** 4 * (0.75 + 0.45 * Math.sin(TAU * 2 * u + a.q))
    const t = mix(shut, wide, o) + a.lift * (1 - s) + wave + tip
    const f = a.at + 0.75 * s * Math.sin(TAU * (turns(a.k) * u - 0.7 * s) + a.q) + 0.25 * s * Math.sin(TAU * (turns(3) * u - 1.3 * s) + a.p)
    const out = [Math.cos(f), 0, Math.sin(f)], along = [out[0] * Math.cos(t), Math.sin(t), out[2] * Math.cos(t)]
    const under = unit([-out[0] * Math.sin(t), Math.cos(t), -out[2] * Math.sin(t)]) // the side that faces in
    const late = place(u - (1.1 * s ** 1.3) / SWIM.seconds), drag = 0.8 * s
    pts.push({ s, p: [p[0] + (late[0] - here[0]) * drag, p[1] + (late[1] - here[1]) * drag * 0.6, p[2]], r: THICK * (1 - 0.9 * s ** 0.8) * (1 + 0.25 * bump(s, 0.0, 0.12)) + 0.9, under, along })
    p = add(p, along, ds)
  }
  return pts
}
const bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2))

/** Everything there is to see at moment `u`, as triangles into a picture `w` by `h` that knows how far off each point is. */
function draw(u, w, h, look) {
  const depth = new Float32Array(w * h).fill(-1e9), light = new Float32Array(w * h), sx = w / W, sy = h / H
  const here = place(u), ahead = place(u + 0.35 / SWIM.seconds), behind = place(u - 0.35 / SWIM.seconds)
  const lean = clamp((ahead[0] - behind[0]) / 90, -0.3, 0.3), yaw = look.yaw + 0.42 * SWIM.roam * Math.sin(TAU * u + 2.2), pitch = look.pitch + 0.08 * Math.sin(TAU * 2 * u)
  const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cl = Math.cos(lean), sl = Math.sin(lean)
  const turn = ([x, y, z]) => { [x, z] = [x * cy + z * syw, z * cy - x * syw]; [y, z] = [y * cp - z * sp, y * sp + z * cp]; return [x * cl - y * sl, x * sl + y * cl, z] }
  const see = p => { const [x, y, z] = turn(p), k = look.size / (1 - z / 1100); return [(W / 2 + here[0] + x * k) * sx, (H / 2 + here[1] + y * k) * sy, z] }
  const L = unit([-0.6, -0.62, 0.62])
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
      depth[i] = z; light[i] = lit
    }
  }
  const sheet = (rowsOf, paint, round) => { for (let i = 0; i + 1 < rowsOf.length; i++) { const A = rowsOf[i], B = rowsOf[i + 1], n = A.length; for (let j = 0; j < (round ? n : n - 1); j++) { const k = (j + 1) % n, wrap = v => (round && k === 0 ? { ...v, b: v.b + TAU } : v); tri(A[j], wrap(A[k]), B[j], paint); tri(wrap(A[k]), wrap(B[k]), B[j], paint) } } }
  const shade = (N, amb, tone, rim) => { const d = Math.max(0, dot(N, L)), f = clamp(N[2]); return tone * (amb + (1 - amb) * d ** 1.5) * (0.3 + 0.7 * f ** 0.6) + rim * (1 - f) ** 3 * clamp(-N[1] + 0.3) }

  const arms = ARMS.map(a => arm(a, u, look)), glow = (s, a) => bump(((((s * 0.8 - SWIM.strokes * u * 1 + a.p / TAU) % 1) + 1) % 1), 0.5, 0.13)
  // the arms, and on their under sides two rows of suckers
  arms.forEach((pts, i) => {
    const rings = pts.map(q => { const side = unit(cross(q.along, q.under)); return Array.from({ length: 12 }, (_, j) => { const t = (j / 12) * TAU, n = add([0, 0, 0].map((_, k) => q.under[k] * Math.cos(t)), side, Math.sin(t)); return { v: see(add(q.p, n, q.r)), n: turn(n), a: q.s, b: t } }) })
    sheet(rings, (N, s, t) => shade(N, 0.12, 0.8 + 0.35 * glow(s, ARMS[i]) - 0.1 * s, 0.15), true)
    let next = 0.09
    pts.forEach((q, j) => {
      while (j + 1 < pts.length && next < pts[j + 1].s && next < 0.93) {
        const f = (next - q.s) * STEPS, b = pts[j + 1], p = q.p.map((x, k) => mix(x, b.p[k], f)), r = mix(q.r, b.r, f), side = unit(cross(q.along, q.under)), big = Math.max(1.7, r * 0.42)
        for (const m of [-1, 1]) bead(add(add(p, q.under, r * 0.86), side, m * r * 0.62), big, 1.05 - 0.25 * next + 0.25 * glow(next, ARMS[i]))
        next += Math.max(0.021, (r * 1.35) / (LONG * ARMS[i].long))
      }
    })
  })
  function bead(p, r, tone) {
    const [x, y, z] = see(p), rx = r * sx * look.size, ry = r * sy * look.size
    for (let Y = Math.max(0, Math.floor(y - ry)); Y <= Math.min(h - 1, y + ry); Y++) for (let X = Math.max(0, Math.floor(x - rx)); X <= Math.min(w - 1, x + rx); X++) {
      const a = (X + 0.5 - x) / rx, b = (Y + 0.5 - y) / ry, q = a * a + b * b; if (q > 1) continue
      const c = Math.sqrt(1 - q), Z = z + r * c, i = Y * w + X; if (Z > depth[i]) { depth[i] = Z; light[i] = tone * (0.55 + 0.45 * Math.max(0, dot([a, b, c], L))) }
    }
  }
  // the web between them
  const n = 10, m = 16
  arms.forEach((A, i) => {
    const B = arms[(i + 1) % 8], P = []
    for (let r = 0; r <= m; r++) P.push(Array.from({ length: n + 1 }, (_, c) => {
      const v = c / n, sag = 4 * v * (1 - v), s = (r / m) * 0.62 * (1 - 0.45 * sag), f = s * STEPS, k = Math.floor(f), g = f - k, at = Q => Q[k].p.map((x, e) => mix(x, Q[k + 1].p[e], g)), a = at(A), b = at(B)
      const p = a.map((x, e) => mix(x, b[e], v)), belly = 1 + 0.13 * sag * soft(s, 0, 0.25) * (2 * open(u - (0.9 * s) / SWIM.seconds) - 0.7)
      return { p: [p[0] * belly, p[1] - 5 * sag * s, p[2] * belly], s: r / m, v }
    }))
    const g = P.map((row, r) => row.map((q, c) => { const d = (a, b) => add(P[a[0]][a[1]].p, P[b[0]][b[1]].p, -1), t = d([Math.min(m, r + 1), c], [Math.max(0, r - 1), c]), x = d([r, Math.min(n, c + 1)], [r, Math.max(0, c - 1)]); let N = turn(unit(cross(t, x))); if (N[2] < 0) N = N.map(e => -e); return { v: see(q.p), n: N, a: q.s, b: q.v } }))
    // thin skin: light comes through it, and folds run down it
    sheet(g, (N, s, v) => (0.12 + 0.3 * Math.abs(dot(N, L)) ** 1.2) * look.web * (1 + 0.3 * Math.sin(v * TAU * 2.5 + 5 * s)) * (1 - 0.25 * s) + 0.35 * soft(s, 0.88, 1) * look.web, false)
  })
  // the head: rings round a line that sweeps up and back, wide in the middle; it squeezes as the arms close
  const squeeze = open(u - 0.25 / SWIM.seconds), rings = [], M = 34, K = 40, back = look.back + 0.1 * Math.sin(TAU * 2 * u + 1) - lean * 0.5
  let p = [0, 30, 6], up = 0
  for (let i = 0; i <= M; i++) {
    const s = i / M, t = back * soft(s, 0, 0.62) // how far it leans back by here
    const dirn = [-Math.sin(t) * look.aside[0], -Math.cos(t), -Math.sin(t) * look.aside[1]], X = unit(cross([0, 0, 1], dirn)), Z = cross(dirn, X)
    const r = Math.sqrt(clamp(1 - clamp((s - 0.6) / 0.4) ** 2.2)) * (28 + 25 * bump(s, 0.32, 0.16) + (40 + 5 * squeeze) * soft(s, 0.36, 0.7)) + 0.01
    rings.push({ p, X, Z, dirn, r, s }); p = add(p, dirn, look.head / M)
  }
  const skin = rings.map((q, i) => { const a = rings[Math.max(0, i - 1)], b = rings[Math.min(M, i + 1)], slope = (b.r - a.r) / (look.head * (b.s - a.s)); return Array.from({ length: K }, (_, j) => { const t = (j / K) * TAU, n = add(q.X.map(x => x * Math.cos(t)), q.Z, Math.sin(t)); return { v: see(add(q.p, n, q.r)), n: turn(unit(add(n, q.dirn, -clamp(slope, -6, 6)))), a: q.s, b: t } }) })
  const winks = 1 - 0.94 * bump(u, 0.42, 0.006)
  sheet(skin, (N, s, t) => {
    let c = shade(N, 0.13, 1.1, 0.2) * (0.88 + 0.12 * Math.sin(5 * t + 9 * s + 2 * Math.sin(3 * t)) * Math.sin(17 * s + 2 * Math.cos(2 * t)) * soft(s, 0.35, 0.5))
    for (const [k, at] of [[1, look.eyes[0]], [-1, look.eyes[1]]]) {
      let a = ((t - at + Math.PI * 3) % TAU) - Math.PI; a *= 52; const b = (s - 0.35) * look.head
      const x = a * Math.cos(0.42 * k) + b * Math.sin(0.42 * k), y = (b * Math.cos(0.42 * k) - a * Math.sin(0.42 * k)) / winks, d = Math.hypot(x / 30, y / (20 * (1 - 0.35 * Math.min(1, Math.abs(x) / 31) ** 2)))
      if (d < 1) c = Math.hypot(x / 10.5, y / 11) < 1 ? 0 : 1.7
      else if (d < 2) c *= mix(0.12, 1, soft(d, 1.3, 2))
    }
    return c
  }, true)
  return { depth, light }
}

/** The picture at moment `u`, in characters. */
export function octopus(u, cols, rows, look = LOOK) {
  const SX = 4, SY = 8, w = cols * SX, h = rows * SY, { depth, light } = draw(u, w, h, look), out = new Float32Array(cols * rows)
  const reach = [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2], [-5, 0], [5, 0], [0, -5], [0, 5]]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, z = depth[i]; if (z < -1e8) continue
    // what lies behind something else is dark along its edge, and dimmer the farther off it is
    let hid = 0; reach.forEach(([a, b], k) => { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && depth[Y * w + X] > z + 11) hid = Math.max(hid, k < 8 ? 0.85 : 0.5) })
    out[Math.floor(y / SY) * cols + Math.floor(x / SX)] += (light[i] * (1 - hid) * mix(0.22, 1.1, soft(z, -90, 60))) / (SX * SY)
  }
  return Array.from({ length: rows }, (_, r) => { let l = ''; for (let c = 0; c < cols; c++) { const v = 12 * (1 - Math.exp(-out[r * cols + c] * look.gain)); l += RAMP[v < 0.55 ? 0 : Math.min(12, Math.round(v))] } return l.trimEnd() }).join('\n')
}
const LOOK = { size: 1.05, yaw: 0.3, pitch: 0.16, back: 1.0, aside: [0.95, 0.4], head: 176, eyes: [rad(52), rad(150)], web: 0.5, gain: 3.4 }

const LABELS = { idle: 'Idle', thinking: 'Thinking', talking: 'Writing', tool: 'Running', done: 'Done' }
/** How it writes: as a flock, which flies like no other avatar's (its seed is its own), broad and slow, as a shoal does. */
const WRITING = { seconds: 24, seed: 79, pace: 0.95, open: 1 }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(dir, { recursive: true })
  const range = n => Array.from({ length: n }, (_, f) => f)
  const swims = (cols, rows, swim) => { SWIM = swim; const n = swim.seconds * FPS, all = range(n).map(f => octopus(f / n, cols, rows)); SWIM = LONG_SWIM; return all }
  const writes = (cols, rows, seconds, birds) => { const m = murmuration({ ...WRITING, seconds, birds, fps: FPS, cols, rows }); return range(m.N).map(f => m.frame(f)) }
  const bake = { idle: small => (small ? swims(48, 20, SHORT_SWIM) : swims(COLS, ROWS, LONG_SWIM)), talking: small => (small ? writes(48, 20, 5, 1500) : writes(72, 30, WRITING.seconds, 3400)) }
  // the first frame to the full size of the grid, so that all states are placed alike
  const save = (file, frames, cols, rows) => writeFileSync(join(dir, file), [frames[0].split('\n').map((l, r) => (r === rows - 1 ? l.padEnd(cols) : l)).join('\n'), ...frames.slice(1)].join('\f'))
  for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(bake)) {
    const long = bake[name](false), small = bake[name](true)
    save(`${name}-${COLS}.txt`, long, ...(name === 'idle' ? [COLS, ROWS] : [72, 30]))
    save(`${name}-48.txt`, small, 48, 20) // where a whole loop has to fit in one drawing: smaller and shorter
    console.log(`${name}: ${long.length} frames, ${Math.round(long.reduce((n, f) => n + f.replace(/\s/g, '').length, 0) / long.length)} characters each; small ${Math.round(small.join('').length / 1000)}K`)
  }
  const still = { idle: octopus(0.05, 72, 30), talking: murmuration({ ...WRITING, fps: FPS, cols: 62, rows: 26 }).frame(60) }
  const modes = Object.fromEntries(Object.entries(LABELS).map(([name, label]) => [name, {
    color: '#bdf7c8', label, ramp: RAMP.trim(), msPerFrame: 1000 / FPS, anywhere: true,
    ...(name in bake ? {} : { as: 'idle' }), // not drawn yet: until then it goes on swimming
    frames: [still[name] ?? still.idle],
    stream: { dir: 'ascii/octopus', sizes: [['48', 48]], count: (name === 'talking' ? 5 : 6) * FPS },
  }]))
  writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: '#04110b', draw: COLS, modes }))
}
