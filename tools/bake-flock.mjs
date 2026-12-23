#!/usr/bin/env node
/*
 * Bakes the Flock avatar: murmurations and nothing else, as frames of characters on a grid, shaded
 * by how thick the flock is there, from faint to heavy in Charlight's own characters. Needs
 * nothing but Node.
 *
 *   node tools/bake-flock.mjs [state ...]      (all of them if none is named)
 *
 * A flock is a few thousand birds that lie in a disk. The disk is stretched, thinned, bent, leaned,
 * opened, the tail always doing what the head did a moment before, and carried by
 * swirls and rolling waves. Each of these wanders by itself, a sum of slow waves that all fit the
 * loop a whole number of times: so nothing is ever a shape, and the loop has no seam. No two states
 * have the same seed. Each bird trails a little smoke.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = join(resolve(dirname(new URL(import.meta.url).pathname), '..'), 'ascii/flock')
const FPS = 30
// how long each state's loop is (s), how fast it flies, and how readily it opens up
const STATES = {
  idle: { label: 'Idle', seconds: 48, seed: 25, pace: .8, open: 1 },
  thinking: { label: 'Thinking', seconds: 24, seed: 55, pace: 1, open: 1.15 },
  talking: { label: 'Writing', seconds: 24, seed: 34, pace: 1.1, open: .9 },
  tool: { label: 'Running', seconds: 24, seed: 21, pace: 1.3, open: 1 },
  done: { label: 'Done', seconds: 20, seed: 12, pace: 1.1, open: 1.2 },
}
const RAMP = ' .,-~:;=!*#$@', TAU = Math.PI * 2
/** The smoke behind the birds: how many frames ago they were there, and how much of them is still seen. */
export const SMOKE = [[12, .06], [9, .09], [6, .13], [3, .2], [0, .52]]

const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
export function murmuration({ seed, seconds, fps, cols, rows, pace = 1, birds = 3400, open = 1, size = 1, W = 560, H = 462 }) {
  const R = rng(seed), N = Math.round(seconds * fps), cw = W / cols, ch = H / rows
  // a value that wanders: a few waves, each a whole number of times round the loop
  const wander = (lo, hi, slow, n = 4) => { const w = Array.from({ length: n }, (_, i) => [Math.max(1, Math.round(seconds * pace / slow * (.6 + i * .55 + R() * .3))), R() * TAU, 1 / (1 + i * .5)]), sum = w.reduce((s, x) => s + x[2], 0) * .62; const at = u => lo + (hi - lo) * (.5 + .5 * Math.tanh(1.25 * w.reduce((s, [k, p, a]) => s + a * Math.sin(TAU * k * u + p), 0) / sum)), M = N * 4, table = Float64Array.from({ length: M + 1 }, (_, i) => at(i / M)); return u => { const x = (u - Math.floor(u)) * M, i = Math.floor(x); return table[i] + (table[i + 1] - table[i]) * (x - i) } }
  const cx = wander(-46, 46, 11), cy = wander(-30, 30, 9), long = wander(150, 262, 8), thin = wander(84, 160, 7), bend = wander(-1, 1, 8), bend2 = wander(-1, 1, 5.5), lean = wander(-.75, .75, 12), hole = wander(-1.3, 1, 7.5), hx = wander(-.6, .6, 8), hy = wander(-.5, .5, 7), roll = wander(-.9, .9, 7), taper = wander(-.75, .75, 9), breath = wander(.93, 1.07, 3.2)
  // the current: swirls that drift, each about its own place
  const eddies = Array.from({ length: 9 }, () => ({ x: wander(-190, 190, 10, 3), y: wander(-130, 130, 9, 3), r: 50 + 60 * R(), a: wander(-33, 33, 6, 3) }))
  const B = Array.from({ length: birds }, () => { const a = R() * TAU, r = Math.pow(R(), .5); return { p: r * Math.cos(a), q: r * Math.sin(a), d: R() * 2 - 1, j: R() * 2 - 1, l: R() * 2 - 1, far: R() < .3 ? 1 + 3.2 * R() * R() : 1 } })
  const waves = [2, 3].map(k => ({ k: Math.max(1, Math.round(seconds * pace / (k * 1.6))), a: R() * TAU, len: 120 + 60 * R(), p: R() * TAU }))
  const at = (b, u) => { // a bird's place: the tail does what the head did a moment ago
    const v = u - (b.p + 1) * .55 / seconds * pace, L = long(v) * breath(u), w = thin(v), O = hole(v)
    let x = b.p * L, y = b.q * w * (1 + taper(v) * b.p) + bend(v) * 85 * Math.sin(b.p * 1.9 + roll(u) * 2) + bend2(v) * 30 * Math.sin(b.p * 4.2 + 1)
    const z = b.d * .6 + .5 * Math.sin(b.p * 2.4 + b.q + TAU * u * Math.round(seconds * pace / 6))
    const t = lean(v), c = Math.cos(t), s = Math.sin(t); [x, y] = [x * c - y * s, x * s + y * c]
    if (O > 0) { const ox = hx(u) * L, oy = hy(u) * w, dx = x - ox, dy = (y - oy) * 1.15, d = Math.hypot(dx, dy) + .01, r = Math.min(92 * O * open, w * .5), k = Math.sqrt(d * d + r * r) / d; x = ox + dx * k; y = oy + dy * k / 1.15 }
    x += cx(v); y += cy(v)
    let ex = 0, ey = 0; for (const e of eddies) { const dx = x - e.x(u), dy = y - e.y(u), g = e.a(u) * Math.exp(-(dx * dx + dy * dy) / (2 * e.r * e.r)) / e.r; ex -= dy * g; ey += dx * g }
    x += ex * 1.1; y += ey * 1.1
    for (const w of waves) { const m = 13 * Math.sin(TAU * ((x * Math.cos(w.a) + y * Math.sin(w.a)) / w.len - w.k * u) + w.p); x += Math.cos(w.a) * m; y += Math.sin(w.a) * m }
    x = x * size + b.j * 9 * b.far; y = y * size + b.l * 8 * b.far
    const wall = (v, most, soft) => { const a = Math.abs(v); return a < most - soft ? v : Math.sign(v) * (most - soft + soft * Math.tanh((a - most + soft) / soft)) }
    return [W / 2 + wall(x, 250, 80), H / 2 + wall(y, 196, 70), z]
  }
  const gauss = (s, n) => { const k = Array.from({ length: n * 2 + 1 }, (_, i) => Math.exp(-((i - n) ** 2) / 2 / s / s)), t = k.reduce((a, b) => a + b); return k.map(v => v / t) }, kx = gauss(1.15, 3), ky = gauss(.6, 2)
  // where every bird is in a frame; kept for the smoke behind it
  const places = new Map(), all = f => { const n = ((f % N) + N) % N; let p = places.get(n); if (!p) { places.set(n, (p = B.map(b => at(b, n / N)))); if (places.size > 16) places.delete(places.keys().next().value) } return p }
  // a picture of some places, each [x, y, how heavy], as how bright each character is (0 to 12)
  const shades = lists => { let g = new Float32Array(cols * rows); const put = (x, y, w) => { const X = x / cw - .5, Y = y / ch - .5, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j; for (const [di, dj, m] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) { const c = i + di, r = j + dj; if (c >= 0 && r >= 0 && c < cols && r < rows) g[r * cols + c] += w * m } }
    for (const list of lists) for (const [x, y, w] of list) put(x, y, w)
    const m = new Float32Array(g.length), o = new Float32Array(g.length); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let s = 0; for (let i = -3; i <= 3; i++) if (c + i >= 0 && c + i < cols) s += g[r * cols + c + i] * kx[i + 3]; m[r * cols + c] = s } for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let s = 0; for (let i = -2; i <= 2; i++) if (r + i >= 0 && r + i < rows) s += m[(r + i) * cols + c] * ky[i + 2]; o[r * cols + c] = s }
    const gain = cols * rows / birds * .44; return o.map(d => 12 * (1 - Math.exp(-d * gain * .95))) }
  // how much of each bird is seen, `back` frames ago as the smoke behind it
  const heavy = f => { const u0 = f / N; return (z, i) => { const b = B[i]; return Math.max(.12, .62 + .62 * z + .3 * Math.sin(b.p * 5 + b.q * 3 + TAU * u0 * Math.round(seconds * pace / 5))) } }
  const frame = f => { const w = heavy(f), v = shades(SMOKE.map(([back, m]) => all(f - back).map(([x, y, z], i) => [x, y, m * w(z, i)]))); return Array.from({ length: rows }, (_, r) => { let l = ''; for (let c = 0; c < cols; c++) { const x = v[r * cols + c]; l += RAMP[x < .55 ? 0 : Math.min(12, Math.round(x * 1.08))] } return l.trimEnd() }).join('\n') }
  return { N, frame, places: all, heavy, shades }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(STATES)
  mkdirSync(dir, { recursive: true })
  const bake = (o, cols, rows, seconds) => { const m = murmuration({ ...o, fps: FPS, cols, rows, seconds }); return Array.from({ length: m.N }, (_, f) => m.frame(f)) }
  // every frame to the full size of the grid, so that all states are placed alike
  const full = (frames, cols, rows) => frames.map((f, i) => (i ? f : f.split('\n').map((l, r) => (r === rows - 1 ? l.padEnd(cols) : l)).join('\n')))
  const stills = {}
  for (const name of names) {
    const long = bake(STATES[name], 64, 26, STATES[name].seconds)
    writeFileSync(join(dir, `${name}-64.txt`), full(long, 64, 26).join('\f'))
    // where a whole loop has to fit in one drawing: smaller and shorter
    writeFileSync(join(dir, `${name}-48.txt`), full(bake({ ...STATES[name], birds: 1500 }, 48, 20, 5), 48, 20).join('\f'))
    console.log(`${name}: ${long.length} frames, ${Math.round(long.reduce((n, f) => n + f.replace(/ /g, '').length, 0) / long.length)} characters each`)
  }
  const modes = Object.fromEntries(Object.entries(STATES).map(([name, { label, seconds, seed, pace, open }]) => [name, {
    color: '#bdf7c8', label, ramp: RAMP.trim(), msPerFrame: 1000 / FPS, anywhere: true,
    frames: [murmuration({ seed, pace, open, fps: FPS, cols: 62, rows: 26, seconds }).frame(60)],
    stream: { dir: 'ascii/flock', sizes: [['48', 48]], count: 5 * FPS },
  }]))
  writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: '#04110b', draw: 64, modes }))
}
