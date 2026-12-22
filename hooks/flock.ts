// The flock: murmurations any avatar can fly through, and the Flock avatar itself.
//
// flock/<performance>.json holds a performance: where every bird of a flock is, all the way
// through a closed loop of half a minute or so, worked out beforehand by tools/bake-flock.mjs.
// Leaders fly paths of their own, each a few keyframes whose stretches meet at the same speed;
// a few groups of birds follow each leader, a moment apart. Here a performance becomes drawings
// (every group an element the browser moves along its path by itself, at the screen's own rate:
// there are no pictures to flip through, so there is nothing to skip), and here is worked out
// where each group is at any moment, so that anything on the pane can fly into the flock and
// out of it.

import { FRAME, LETTERS, SVG_LIMIT, apart, backdrop, blend, faint, fx, glowOf, later, root, shows } from './svg'
import type { Drawing, SvgLook } from './svg'

/** A moment (s) and a value, and the easing of the way to the next (absent: SINE). */
export type Knot = number[]
export type Performance = {
  seconds: number
  /** One bar of music, in seconds: the flock breathes with it, ever so slightly. */
  bar: number
  /** How far apart the groups behind one leader fly, in seconds. */
  lag: number
  /** Where each leader is: across and down in the pane's pixels, and how near (-1 to 1). */
  leaders: { x: Knot[]; y: Knot[]; z: Knot[] }[]
  /** The birds of each group, as one SVG path: for each place behind a leader, for each leader. */
  birds: string[][]
  /** Moments (s) when the flock is well spread about the middle. */
  moments: number[]
}

/** Something on the pane that flies: where it is, how fast it goes (pixels a second), how large and how bright. */
export type Place = { x: number; y: number; vx: number; vy: number; size: number; light: number }

const SINE = [0.36, 0, 0.64, 1]
const EASE = 'cubic-bezier(.36,0,.64,1)'
const CX = FRAME.width / 2
const CY = FRAME.height / 2

/** How large and how bright a bird is drawn, by how near it is. */
export const sizeOf = (z: number) => 0.82 * (1 + 0.42 * Math.max(-1, Math.min(1, z)))
export const lightOf = (z: number) => Math.max(0.2, Math.min(1, 0.66 + 0.42 * z))

/** Where a cubic-bezier easing is at `x`, and how fast it is going there. */
function eased([x1, y1, x2, y2]: number[], x: number): [number, number] {
  let u = x
  const X = (s: number) => 3 * s * (1 - s) * (1 - s) * x1! + 3 * s * s * (1 - s) * x2! + s * s * s
  const slope = (s: number, a: number, b: number) => 3 * (1 - s) * (1 - s) * a + 6 * s * (1 - s) * (b - a) + 3 * s * s * (1 - b)
  let lo = 0
  let hi = 1
  for (let i = 0; i < 12; i++) {
    const e = X(u) - x
    if (Math.abs(e) < 1e-5) break
    if (e < 0) lo = u
    else hi = u
    const d = slope(u, x1!, x2!)
    const next = d > 1e-4 ? u - e / d : (lo + hi) / 2
    u = next > lo && next < hi ? next : (lo + hi) / 2
  }
  const y = 3 * u * (1 - u) * (1 - u) * y1! + 3 * u * u * (1 - u) * y2! + u * u * u
  return [y, slope(u, y1!, y2!) / Math.max(1e-3, slope(u, x1!, x2!))]
}

/** A path's value and speed at a moment of the loop. */
export function along(knots: Knot[], t: number): [number, number] {
  let lo = 0
  let hi = knots.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (knots[mid]![0]! <= t) lo = mid
    else hi = mid
  }
  const a = knots[lo]!
  const b = knots[hi]!
  const d = b[0]! - a[0]!
  const [y, v] = eased(a.length > 2 ? a.slice(2) : SINE, d > 0 ? Math.min(1, Math.max(0, (t - a[0]!) / d)) : 0)
  return [a[1]! + (b[1]! - a[1]!) * y, d > 0 ? ((b[1]! - a[1]!) * v) / d : 0]
}

// The whole flock also sways, slowly, on rhythms that never fall in with the performance's own or
// with each other, so when a performance comes round again it never looks the same.
const SWAY = [
  { id: 'q', seconds: 47, from: -7, to: 7, css: (v: string) => `rotate(${v}deg)` },
  { id: 'j', seconds: 37, from: -13, to: 13, css: (v: string) => `translateX(${v}px)` },
  { id: 'k', seconds: 29, from: 8, to: -8, css: (v: string) => `translateY(${v}px)` },
] as const

/** How far a sway has gone, and how fast it goes, `t` seconds in: there and back, over and over. */
function swayAt({ seconds, from, to }: { seconds: number; from: number; to: number }, t: number): [number, number] {
  const n = Math.floor(t / seconds)
  const [y, v] = eased(SINE, t / seconds - n)
  return n % 2 ? [to + (from - to) * y, ((from - to) * v) / seconds] : [from + (to - from) * y, ((to - from) * v) / seconds]
}

export const groupsIn = (p: Performance) => p.birds.length * p.leaders.length

/**
 * Where a group of the flock is `t` seconds into a performance; `on`, how long the Flock avatar
 * has been flying it, for its sway (absent for a flock an avatar passes through: that has none).
 */
export function groupAt(p: Performance, group: number, t: number, on?: number): Place {
  const n = p.leaders.length
  const l = p.leaders[group % n]!
  const s = (((t - Math.floor(group / n) * p.lag) % p.seconds) + p.seconds) % p.seconds
  let [x, vx] = along(l.x, s)
  let [y, vy] = along(l.y, s)
  const [z] = along(l.z, s)
  if (on !== undefined) {
    const [q, vq] = swayAt(SWAY[0], on)
    const a = (q * Math.PI) / 180
    const w = (vq * Math.PI) / 180
    const [j, vj] = swayAt(SWAY[1], on)
    const [k, vk] = swayAt(SWAY[2], on)
    const rx = x - CX
    const ry = y - CY
    const c = Math.cos(a)
    const sn = Math.sin(a)
    x = CX + rx * c - ry * sn + j
    y = CY + rx * sn + ry * c + k
    ;[vx, vy] = [vx * c - vy * sn - w * (rx * sn + ry * c) + vj, vx * sn + vy * c + w * (rx * c - ry * sn) + vk]
  }
  return { x, y, vx, vy, size: sizeOf(z), light: lightOf(z) }
}

/** Keyframes for a path over `length` seconds, from the knots of that stretch. */
function keyframes(name: string, knots: Knot[], from: number, length: number, write: (v: number) => string): string {
  // what stays where it is must not be an animation: one that moves nothing is left to the page, and the page then has to draw everything
  if (new Set(knots.map(k => write(k[1]!))).size === 1) return `.${name}{${write(knots[0]![1]!)}}`
  let css = `@keyframes ${name}{`
  knots.forEach((k, i) => {
    const at = ((k[0]! - from) / length) * 100
    css += `${i === knots.length - 1 ? 'to' : `${fx(at, 2)}%`}{${write(k[1]!)}`
    if (k.length > 2 && i < knots.length - 1) css += `;animation-timing-function:cubic-bezier(${short(k[2]!)},${short(k[3]!)},${short(k[4]!)},${short(k[5]!)})`
    css += '}'
  })
  return css + '}'
}
const short = (v: number) => fx(v, 2).replace(/^(-?)0\./, '$1.')
const near = (z: number) => `transform:scale(${short(sizeOf(z))});opacity:${short(lightOf(z))}`

/** The beat: a breath on every beat of a bar, the first the deepest, so slight that it is felt more than seen. */
const BEAT = [[0, 1], [4, 1.03], [22, 1], [25, 1], [29, 1.012], [47, 1], [50, 1], [54, 1.02], [72, 1], [75, 1], [79, 1.012], [97, 1], [100, 1]]
const beat = `@keyframes p{${BEAT.map(([at, v]) => `${at}%{transform:scale(${v})}`).join('')}}`

/** What holds the birds, swaying and breathing about the middle of the pane. */
const hold = (inside: string, sways: boolean) =>
  `<g transform="translate(${CX} ${CY})">${sways ? '<g id="j"><g id="k"><g id="q">' : ''}<g id="p"><g transform="translate(-${CX} -${CY})">${inside}</g></g>${sways ? '</g></g></g>' : ''}</g>`

const paths = new WeakMap<Performance, string[]>()

/** Each leader's keyframes, as CSS; worked out once. */
function pathsOf(p: Performance): string[] {
  let css = paths.get(p)
  if (!css) {
    css = p.leaders.map(
      (l, i) =>
        keyframes(`x${i}`, l.x, 0, p.seconds, v => `transform:translateX(${v}px)`) +
        keyframes(`y${i}`, l.y, 0, p.seconds, v => `transform:translateY(${v}px)`) +
        keyframes(`z${i}`, l.z, 0, p.seconds, near) +
        named(i),
    )
    paths.set(p, css)
  }
  return css
}
const named = (i: number) => `.x${i}{animation-name:x${i}}.y${i}{animation-name:y${i}}.z${i}{animation-name:z${i}}`

const flockOf = (p: Performance, from: number, to: number) =>
  p.birds.map((row, g) => `<g class="l${g}">${row.slice(from, to).map((birds, k) => `<g class="x${from + k}"><g class="y${from + k}"><g class="z${from + k}">${birds}</g></g></g>`).join('')}</g>`).join('')

/**
 * How birds are drawn: in strokes. They change size all the time, as they come near and go away, and
 * letters the page would have to lay out and paint again at every size.
 */
export const strokes = (ink: string) => `path{fill:none;stroke:${ink};stroke-width:1.25;stroke-linecap:round;stroke-linejoin:round}`

/**
 * The Flock avatar as drawings that share a clock: `start` seconds into the performance `begin` ms
 * into the change, on its background from `on`, the birds coming in over `fade` ms from `comes`
 * (without these, it fades in as it loads). `share` draws only that
 * part of the flock, in one drawing, where drawings can't be laid over one another.
 */
export function flockDrawings(p: Performance, start: number, look: SvgLook, when: { begin: number; on?: number; comes?: number; fade?: number }, share = 1, limit = SVG_LIMIT): Drawing[] {
  const css = pathsOf(p)
  const n = Math.round(p.leaders.length * share)
  const letters = when.on === undefined ? 0 : LETTERS.flock
  for (let parts = 1; parts <= n; parts++) {
    const made = Array.from({ length: parts }, (_, k) => {
      const from = Math.round((n * k) / parts)
      const to = Math.round((n * (k + 1)) / parts)
      const glow = glowOf(look.glow, 8)
      const still =
        strokes(look.ink) + apart('z') + (letters ? later(letters) : '') +
        `.l0 g,${p.birds.slice(1).map((_, g) => `.l${g + 1} g`).join(',')}{animation-duration:${p.seconds}s;animation-timing-function:${EASE};animation-iteration-count:infinite}` +
        css.slice(from, to).join('') + beat + SWAY.map(s => `@keyframes ${s.id}{from{transform:${s.css(String(s.from))}}to{transform:${s.css(String(s.to))}}}`).join('')
      const inside =
        `<g id="z"><g id="f">${k ? '' : backdrop(look.background)}<g id="v"><g${glow ? ' filter="url(#g)"' : ''}>${hold(`<g class="H">${flockOf(p, from, to)}</g>`, true)}</g></g></g></g>`
      return (zero: number) => {
        const at = zero + when.begin
        const times =
          (when.on === undefined ? `#f{animation:f ${look.fade ?? 300}ms ease-out both}@keyframes f{from{opacity:0}to{opacity:1}}` : faint('f', zero + when.on)) +
          (when.comes === undefined ? '' : shows('#v', 'v', blend(zero + when.comes, true, when.fade ?? 400))) +
          p.birds.map((_, g) => `.l${g} g{animation-delay:${fx(at - letters - ((((start - g * p.lag) % p.seconds) + p.seconds) % p.seconds) * 1000, 1)}ms}`).join('') +
          `#p{animation:p ${fx(p.bar * 1000, 1)}ms ease-in-out ${fx(at - (start % p.bar) * 1000, 1)}ms infinite}` +
          SWAY.map(s => `#${s.id}{animation:${s.id} ${s.seconds}s ${EASE} ${fx(at, 1)}ms infinite alternate both}`).join('')
        return root(`<style>${times}</style><style>${still}</style>`, glow, inside)
      }
    })
    if (made.every(d => d(1000).length <= limit)) return made
  }
  return []
}

/** The stretch of a path between two moments, cut exactly where they fall. */
export function cut(knots: Knot[], from: number, to: number): Knot[] {
  const out: Knot[] = []
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i]!
    const b = knots[i + 1]!
    if (b[0]! <= from || a[0]! >= to) continue
    const e = a.length > 2 ? a.slice(2) : SINE
    const d = b[0]! - a[0]!
    const [k, e2] = part(e, a[1]!, b[1]!, Math.max(0, (from - a[0]!) / d), Math.min(1, (to - a[0]!) / d))
    out.push([Math.max(from, a[0]!), k[0]!, ...e2])
    if (b[0]! >= to) out.push([to, k[1]!])
  }
  return out
}

/** The part of an eased stretch from v0 to v1 between two shares of its time: its ends, and its own easing. */
function part(e: number[], v0: number, v1: number, u0: number, u1: number): [number[], number[]] {
  if (u0 <= 0 && u1 >= 1) return [[v0, v1], e]
  const solve = (x: number) => {
    let lo = 0
    let hi = 1
    for (let i = 0; i < 30; i++) {
      const s = (lo + hi) / 2
      if (3 * s * (1 - s) * (1 - s) * e[0]! + 3 * s * s * (1 - s) * e[2]! + s * s * s < x) lo = s
      else hi = s
    }
    return (lo + hi) / 2
  }
  const s0 = u0 <= 0 ? 0 : solve(u0)
  const s1 = u1 >= 1 ? 1 : solve(u1)
  // the curve's points between s0 and s1 (each axis on its own)
  const seg = (p: number[]) => {
    const at = (a: number, b: number, c: number) => {
      const l = (p: number, q: number, s: number) => p + (q - p) * s
      const [p01, p12, p23] = [l(p[0]!, p[1]!, a), l(p[1]!, p[2]!, a), l(p[2]!, p[3]!, a)]
      return l(l(p01, p12, b), l(p12, p23, b), c)
    }
    return [at(s0, s0, s0), at(s0, s0, s1), at(s0, s1, s1), at(s1, s1, s1)]
  }
  const X = seg([0, e[0]!, e[2]!, 1])
  const Y = seg([0, e[1]!, e[3]!, 1])
  const ends = [v0 + (v1 - v0) * Y[0]!, v0 + (v1 - v0) * Y[3]!]
  const dx = X[3]! - X[0]! || 1
  let dy = Y[3]! - Y[0]!
  if (Math.abs((v1 - v0) * dy) < 0.5) {
    // it comes back to where it was: give it half a pixel to ease over
    ends[1] = ends[0]! + 0.5
    dy = 0.5 / (v1 - v0 || 1)
  }
  return [ends, [(X[1]! - X[0]!) / dx, (Y[1]! - Y[0]!) / dy, (X[2]! - X[0]!) / dx, (Y[2]! - Y[0]!) / dy]]
}

/**
 * The flock itself for a while in the middle of a change, between one avatar and another:
 * `length` ms of a performance from `start` s, beginning `begin` ms into the change. Its background
 * is there from `on` until `goes`; the birds fade in from `comes` and out from `goes`, in `fade` ms.
 * Nothing in it ends before `until` (see `shows`): once out of sight, the birds fly the stretch again.
 */
export function passing(p: Performance, start: number, length: number, look: SvgLook, when: { begin: number; on: number; comes: number; goes: number; fade: number; until: number }): Drawing {
  const behind = (p.birds.length - 1) * p.lag
  const from = start - behind
  const whole = behind + length / 1000
  const glow = glowOf(look.glow, 8)
  // a stretch that runs past the loop's end goes on from its beginning
  const round = (knots: Knot[]) => {
    const wrapped = (by: number) => knots.map(k => [k[0]! + by, ...k.slice(1)])
    const all = from < 0 ? [...wrapped(-p.seconds).slice(0, -1), ...knots] : from + whole > p.seconds ? [...knots.slice(0, -1), ...wrapped(p.seconds)] : knots
    return cut(all, from, from + whole)
  }
  const css = p.leaders
    .map(
      (l, i) =>
        keyframes(`x${i}`, round(l.x), from, whole, v => `transform:translateX(${fx(v, 1)}px)`) +
        keyframes(`y${i}`, round(l.y), from, whole, v => `transform:translateY(${fx(v, 1)}px)`) +
        keyframes(`z${i}`, round(l.z), from, whole, near) +
        named(i),
    )
    .join('')
  const still = strokes(look.ink) + apart('z') + `.b g{animation-duration:${fx(whole * 1000, 1)}ms;animation-timing-function:${EASE};animation-fill-mode:both;animation-iteration-count:${Math.ceil((when.until - when.begin) / whole / 1000) + 1}}` + css
  const inside = `<g id="z"><g class="H"><g id="f"><g id="k">${backdrop(look.background)}</g><g id="v"><g id="q"><g${glow ? ' filter="url(#g)"' : ''}><g class="b">${flockOf(p, 0, p.leaders.length)}</g></g></g></g></g></g></g>`
  return zero => {
    // all of it is laid out at once, and its animations start then (see `draw` in flight.ts)
    const from = zero - LETTERS.between
    const until = from + when.until
    return root(
      `<style>${faint('f', from + when.on, until)}${shows('#q', 'q', blend(from + when.comes, true, when.fade), until)}${shows('#v', 'v', blend(from + when.goes, false, when.fade), until)}${shows('#k', 'k', [[from + when.goes, 1], [from + when.goes + 1, 0]], until)}` +
        p.birds.map((_, g) => `.l${g} g{animation-delay:${fx(from + when.begin - (p.birds.length - 1 - g) * p.lag * 1000, 1)}ms}`).join('') +
        `${later(LETTERS.between, undefined, zero + when.goes + when.fade + 30)}</style><style>${still}</style>`,
      glow,
      inside,
    )
  }
}
