// Flights: how the pane goes from anything it shows to anything else, as a flock.
//
// The avatar on screen comes apart into its own characters, a few at a time, and each little run
// of them flies: off with the motion the avatar has there, along a curve into a flock (a
// performance from flock.ts, joined in mid-air), and out of the flock into its place in what
// comes next, arriving with the motion that has there. Between two avatars the flock itself flies
// for a while in between.
//
// Every run moves along its own smooth curve, played by the browser at the screen's own rate:
// there are no pictures in between that could be skipped. A curve is one cubic from a place and a
// speed to a place and a speed, which a CSS animation plays exactly.
//
// Any frame of anything will do to take off from. A loop goes on playing until the moment it is
// taken: an edge crosses the pane, and behind it are the same characters, about to fly. Birds
// already in the air (the Flock avatar, or a flight on its way somewhere else) just turn. And a
// loop is already playing where a flight comes down: an edge crosses the characters that have
// arrived, and behind it are the same characters in the loop. On both sides of the edge the
// picture is the same, its glow too, so there is nothing to see of it.

import { CHAR_W, FAINT, FRAME, HALVES, LETTERS, LINE_H, SVG_LIMIT, apart, backdrop, blend, esc, faint, fx, glowOf, later, lettering, root, shows } from './svg'
import type { Drawing, Placed, SvgLook } from './svg'
import { groupAt, groupsIn, passing, strokes } from './flock'
import type { Performance, Place } from './flock'
import { chance } from './dance'

/** Characters shaded faint to heavy. */
export const DENSITY = ' .,-~:;=!*#$@'

/** Something that flies: where it is, and what is drawn there, about its middle at size 1. */
export type Sprite = Place & { ink: string }

/**
 * What a flight leaves or comes to: a loop, by the frame it shows, or what is in the air. What it leaves, by
 * the ms from the takeoff; the loop it comes to, by the ms since that began, which is as the first of it lands.
 */
export type End = { frame: (ms: number) => Placed } | { air: (ms: number) => Sprite[]; /** They fly on by themselves under the flight that takes them (the Flock avatar). */ alive?: boolean }

export type Flight = {
  /** From the takeoff until it is all down, in ms. */
  length: number
  /** Its drawings, from the bottom up. */
  drawings: Drawing[]
  /** By when it covers all that was there before. */
  covers: number
  /** When it has come to the flock and begins to give way to what is under it: a Flock avatar it ends in must be there by then. */
  joins: number
  /** When the first of it is down: a loop it ends in begins then. */
  lands: number
  /** Everything in the air at a moment, and between which moments all of it is. */
  at: (ms: number) => Sprite[]
  air: [number, number]
}

const STRIPS = 12
const RIPPLE = 210 // how much later the last of a strip's characters leaves than the first, so that a strip never peels off as one
const RIPPLES = 4
const SWEEP = 520 // how long the edge takes from one side of the avatar to the other
const HALO = 50 // how far the glow reaches past the characters (px), and how long the edge takes over that (ms), as again to the end of the box
const EARLY = 90 // how long before the edge comes to it a run is in its place
const JOIN = 980 // from there until everything is in the flock
const BLEND = 400 // one set of characters giving way to another, or to the birds, in the flock
const LAND = 1000 // from the middle of the flock until the first strip is down
const TURN = 1250 // for what is in the air already to join another flock
const GONE = 2500 // once all of it is down, how long until its drawings are surely taken away

type Leg = { p0: number; v0: number; p1: number; v1: number }
/** One run of characters on its way: when (ms), and along what curves. */
type Run = { ink: string; from: number; to: number; x: Leg; y: Leg; size: number; light: [number, number]; strip: number; ripple: number }

const between = (a: number, b: number, u: number) => a + (b - a) * u
const soft = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/** Where along a leg of `ms` it is, and how fast (pixels a second), at share `u` of its time. */
function onLeg({ p0, v0, p1, v1 }: Leg, ms: number, u: number): [number, number] {
  const h = ms / 1000
  const a = p0 + (v0 * h) / 3
  const b = p1 - (v1 * h) / 3
  const w = 1 - u
  return [w * w * w * p0 + 3 * w * w * u * a + 3 * w * u * u * b + u * u * u * p1, (3 * (w * w * (a - p0) + 2 * w * u * (b - a) + u * u * (p1 - b))) / h]
}

/** Where a run is at a moment; `turns`, between which moments all of them change brightness. */
function spriteOf(r: Run, ms: number, turns: [number, number]): Sprite {
  const u = Math.min(1, Math.max(0, (ms - r.from) / (r.to - r.from)))
  const [x, vx] = onLeg(r.x, r.to - r.from, u)
  const [y, vy] = onLeg(r.y, r.to - r.from, u)
  const k = soft((ms - turns[0]) / (turns[1] - turns[0]))
  return { x, y, vx, vy, size: r.size, light: between(r.light[0], r.light[1], k), ink: r.ink }
}

// ---- how a loop is moving ----

const shade = (ch: string) => Math.max(1, DENSITY.indexOf(ch) < 0 ? 6 : DENSITY.indexOf(ch))

/** `n` points of a frame, more where it is heavier. */
function points(p: Placed, n: number): { x: Float64Array; y: Float64Array } | null {
  const xs: number[] = []
  const ys: number[] = []
  const sums: number[] = []
  let sum = 0
  p.lines.forEach((l, r) => {
    for (let c = 0; c < l.length; c++) {
      if (l[c] === ' ') continue
      sum += shade(l[c]!)
      xs.push(p.ox + (c + 0.5) * CHAR_W * p.s)
      ys.push(p.oy + (r + 0.5) * LINE_H * p.s)
      sums.push(sum)
    }
  })
  if (!sum) return null
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  let k = 0
  for (let i = 0; i < n; i++) {
    const want = ((i + 0.5) / n) * sum
    while (sums[k]! < want) k++
    x[i] = xs[k]!
    y[i] = ys[k]!
  }
  return { x, y }
}

const IDX = 4096 // points are numbered below this in a sort key

/**
 * Moves the points (x, y) until they have the shape of the points (tx, ty), so that neighbours end
 * up as neighbours (sliced optimal transport): in one direction after another, the first along
 * it goes to where the first of the others is, the second to the second, and so on.
 */
function shape(x: Float64Array, y: Float64Array, tx: ArrayLike<number>, ty: ArrayLike<number>, rounds: number, pull = 1) {
  const n = x.length
  const m = tx.length
  const keys = new Float64Array(n)
  const at = new Float64Array(m)
  for (let it = 0; it < rounds; it++) {
    const th = it * 2.399963 // the golden angle: every direction, evenly
    const dx = Math.cos(th)
    const dy = Math.sin(th)
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < n; i++) {
      const p = x[i]! * dx + y[i]! * dy
      keys[i] = p
      if (p < lo) lo = p
      if (p > hi) hi = p
    }
    const k = (2 ** 24 - 1) / Math.max(1e-9, hi - lo)
    for (let i = 0; i < n; i++) keys[i] = Math.floor((keys[i]! - lo) * k) * IDX + i
    keys.sort()
    for (let j = 0; j < m; j++) at[j] = tx[j]! * dx + ty[j]! * dy
    at.sort()
    for (let r = 0; r < n; r++) {
      const i = keys[r]! % IDX
      const d = (at[Math.min(m - 1, Math.floor(((r + 0.5) * m) / n))]! - (x[i]! * dx + y[i]! * dy)) * pull
      x[i] = x[i]! + dx * d
      y[i] = y[i]! + dy * d
    }
  }
}

/** How a loop moves between two of its frames `ms` apart: pixels a second at any place, the motion of the whole shape rather than of single characters. */
function motion(a: Placed, b: Placed, ms: number): (x: number, y: number) => [number, number] {
  const n = 420
  const from = points(a, n)
  const to = points(b, n)
  if (!from || !to) return () => [0, 0]
  const x = Float64Array.from(from.x)
  const y = Float64Array.from(from.y)
  shape(x, y, to.x, to.y, 24)
  const step = 34
  const gw = Math.ceil(FRAME.width / step) + 3
  const gh = Math.ceil(FRAME.height / step) + 3
  const sx = new Float64Array(gw * gh)
  const sy = new Float64Array(gw * gh)
  const sn = new Float64Array(gw * gh)
  for (let i = 0; i < n; i++) {
    const c = Math.min(gw - 2, Math.max(1, Math.round(from.x[i]! / step) + 1))
    const r = Math.min(gh - 2, Math.max(1, Math.round(from.y[i]! / step) + 1))
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const w = (dr ? 0.5 : 1) * (dc ? 0.5 : 1)
        const q = (r + dr) * gw + c + dc
        sx[q] = sx[q]! + (x[i]! - from.x[i]!) * w
        sy[q] = sy[q]! + (y[i]! - from.y[i]!) * w
        sn[q] = sn[q]! + w
      }
    }
  }
  return (px, py) => {
    const gx = Math.min(gw - 1.001, Math.max(0, px / step + 1))
    const gy = Math.min(gh - 1.001, Math.max(0, py / step + 1))
    const c = Math.floor(gx)
    const r = Math.floor(gy)
    let vx = 0
    let vy = 0
    let w = 0
    for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
      const q = (r + dr) * gw + c + dc
      const k = (dc ? gx - c : 1 - gx + c) * (dr ? gy - r : 1 - gy + r)
      if (sn[q]! > 0) {
        vx += (sx[q]! / sn[q]!) * k
        vy += (sy[q]! / sn[q]!) * k
        w += k
      }
    }
    if (!w) return [0, 0]
    vx = (vx / w / ms) * 1000
    vy = (vy / w / ms) * 1000
    const v = Math.hypot(vx, vy)
    const most = 170 // a loop's motion, not a mismatch
    return v > most ? [(vx * most) / v, (vy * most) / v] : [vx, vy]
  }
}

// ---- who flies where ----

/** For each place in `a`, one in `b`, near it once both are drawn over one another; none in `b` taken more often than need be. */
function pair(a: { x: number; y: number }[], b: { x: number; y: number }[]): number[] {
  const n = a.length
  const m = b.length
  const x = Float64Array.from(a, p => p.x)
  const y = Float64Array.from(a, p => p.y)
  const bx = Float64Array.from(b, p => p.x)
  const by = Float64Array.from(b, p => p.y)
  shape(x, y, bx, by, 48, 0.85)
  const left = new Int32Array(m).fill(Math.ceil(n / m))
  const out = new Array<number>(n)
  for (let k = 0; k < n; k++) {
    const i = (k * 7919) % n // each once (7919 is a prime), in no order that shows
    let best = -1
    let near = Infinity
    for (let j = 0; j < m; j++) {
      if (!left[j]) continue
      const dx = x[i]! - bx[j]!
      const dy = y[i]! - by[j]!
      const d = dx * dx + dy * dy
      if (d < near) {
        near = d
        best = j
      }
    }
    out[i] = best
    left[best]!--
  }
  return out
}

// ---- strips: which part of a loop goes, or comes, when ----

/** An edge that crosses the box, in pixels across it or down it: where it is when (ms), going evenly from each moment to the next. */
type Edge = { across: boolean; back: boolean; /** Where the first half of the strips it comes to ends. */ middle: number; marks: [number, number][] }
/** A loop's cells cut into strips along its columns or rows, and from when until when the edge passes each. */
type Strips = { edges: number[]; across: boolean; when: [number, number][]; edge: Edge }

/** The way the edge goes: 0 from the left and 1 from the right, 2 from the top and 3 from the bottom. It comes to the avatar at `start`. */
function strips(p: Placed, way: number, start: number): Strips {
  let lo = Infinity
  let hi = -Infinity
  const across = way < 2
  const back = way % 2 === 1
  p.lines.forEach((l, r) => {
    const s = l.search(/\S/)
    if (s < 0) return
    lo = Math.min(lo, across ? s : r)
    hi = Math.max(hi, across ? l.trimEnd().length : r + 1)
  })
  if (hi < lo) [lo, hi] = [0, 1]
  const edges = Array.from({ length: STRIPS + 1 }, (_, i) => Math.round(between(lo, hi, i / STRIPS)))
  const at = (cell: number) => start + (back ? hi - cell : cell - lo) / (hi - lo) * SWEEP
  const px = (cell: number) => (across ? p.ox + cell * CHAR_W * p.s : p.oy + cell * LINE_H * p.s)
  const [from, to, on] = back ? [px(hi), px(lo), -1] : [px(lo), px(hi), 1]
  const far = 2.5 * FRAME.width
  return {
    edges, across,
    when: Array.from({ length: STRIPS }, (_, i) => (back ? [at(edges[i + 1]!), at(edges[i]!)] : [at(edges[i]!), at(edges[i + 1]!)])),
    edge: { across, back, middle: px(edges[STRIPS / 2]!), marks: [[start - HALO * 2, from - far * on], [start - HALO, from - HALO * on], [start, from], [start + SWEEP, to], [start + SWEEP + HALO, to + HALO * on], [start + SWEEP + HALO * 2, to + far * on]] },
  }
}

/** The characters of one strip of a frame, as short runs of at most `most`. */
function runsIn(p: Placed, s: Strips, i: number, most: number): { x: number; y: number; ink: string }[] {
  const out: { x: number; y: number; ink: string }[] = []
  const lo = i ? s.edges[i]! : -Infinity
  const hi = i < STRIPS - 1 ? s.edges[i + 1]! : Infinity
  p.lines.forEach((l, r) => {
    if (!s.across && (r < lo || r >= hi)) return
    let c = s.across ? Math.max(0, lo) : 0
    const end = s.across ? Math.min(l.length, hi) : l.length
    while (c < end) {
      if (l[c] === ' ') {
        c++
        continue
      }
      let e = c + 1
      while (e < end && l[e] !== ' ' && e - c < most) e++
      out.push({ x: p.ox + ((c + e) / 2) * CHAR_W * p.s, y: p.oy + (r + 0.5) * LINE_H * p.s, ink: `<text y="3">${esc(l.slice(c, e))}</text>` })
      c = e
    }
  })
  return out
}

/** Which of a strip's few waves each run goes in: along the strip, one end first, and a little by chance. */
function ripples(runs: { x: number; y: number }[], across: boolean, random: () => number): number[] {
  const along = runs.map(r => (across ? r.y : r.x))
  const lo = Math.min(...along)
  const wide = Math.max(1, Math.max(...along) - lo)
  const back = random() < 0.5
  return along.map(v => {
    const u = (v - lo) / wide
    return Math.min(RIPPLES - 1, Math.max(0, Math.floor(((back ? 1 - u : u) * 0.72 + random() * 0.28) * RIPPLES)))
  })
}

// ---- drawing them ----

const short = (v: number, d = 2) => fx(v, d).replace(/^(-?)0\./, '$1.')

/** One axis of a run's curve, for the two animations all of them share: exactly the cubic of `onLeg`. A leg that goes nowhere is given two pixels to go, at the end that is in the flock. */
function legCss(leg: Leg, ms: number, home: boolean): string {
  let { p0, p1 } = leg
  if (Math.abs(p1 - p0) < 2) {
    if (home) p0 = p1 - (p1 < p0 ? -2 : 2)
    else p1 = p0 + (p1 < p0 ? -2 : 2)
  }
  const d = p1 - p0
  const h = ms / 3000
  return `--a:${fx(p0, 1)}px;--b:${fx(p1, 1)}px;animation-timing-function:cubic-bezier(.333,${short((leg.v0 * h) / d, 3)},.667,${short(1 - (leg.v1 * h) / d, 3)})`
}

type Sheet = {
  runs: Run[]
  /**
   * Between which moments they change brightness, all together: how near they are shows by that
   * alone. They keep the size they have in the loop. When the page redraws what changes size, it
   * lays out and paints every letter again; and that had the browser ask for the next redraw.
   */
  turns: [number, number]
  home: boolean
  /** Whether it has a background, to cover what is under it (one of several drawings of the same birds has). */
  covers: boolean
  /** What uncovers it as it takes off, or takes it away as it lands; without, all of it shows all the time. */
  edge?: Edge
  /** In which order the edge comes to the strips: 0 for the first of them. */
  order?: number[]
  /** When it turns up: at once, or, over birds that fly on under it, in so many ms; without, as the edge uncovers it. */
  on?: [number, number]
  /** When its background goes again (what it leads to has one of its own). */
  off?: number
  /** How long after it starts its characters are laid out (see `later`): all, or those of the first strips and those of the last. */
  letters: [number] | [number, number]
  /** When it is out of sight for good, and until when nothing in it ends (it has been taken away by then). */
  gone: number
  until: number
  /** When what flies in it fades in, and out: only that ever fades, so that the background is one color at every moment. */
  comes?: number
  goes?: number
}

/**
 * One drawing of a flight.
 *
 * Every animation in it starts with it and goes on until it has been taken away, and says inside
 * itself when it is the element's turn. An animation that starts or ends makes the page work
 * through the whole drawing again: with one start for each few runs the page had no rest, and what
 * was still to come came late; and with a thousand ending together, in the middle of a change, it
 * was busy for a quarter of a second.
 *
 * All of it is laid out at once (see `later`), and all its animations start then: if the page is
 * late with that, the drawing is late as a whole, and still fits together.
 */
function draw(s: Sheet, look: SvgLook): Drawing {
  /** Which half of its characters a strip's belong to, if they are laid out in two. */
  const half = (strip: number) => (s.letters.length > 1 && s.order && s.order[strip]! >= STRIPS / 2 ? 1 : 0)
  const kinds = new Map<string, { name: string; size: number; from: number; to: number; half: number }>()
  const kind = (r: Run) => {
    // in the flock a few shades of brightness will do, and what is nearly as bright as it can be is left alone;
    // as part of the loop, exactly the loop's own
    const few = (v: number) => (v > 0.86 ? 1 : Math.round(v * 8) / 8)
    const [from, to] = s.home ? [few(r.light[0]), r.light[1]] : [r.light[0], few(r.light[1])]
    const id = `${r.size.toFixed(4)},${from},${to},${half(r.strip)}`
    let k = kinds.get(id)
    if (!k) kinds.set(id, (k = { name: `s${kinds.size.toString(36)}`, size: r.size, from, to, half: half(r.strip) }))
    return k.name
  }
  const waves = new Map<string, { ink: string; from: number; to: number; half: number }>() // all of a strip's ripple leave together and arrive together
  // each run's own curve is in the style sheet, not on the element: an app that cleans a drawing may drop styles from elements
  let curves = ''
  s.runs.forEach((r, i) => {
    const n = i.toString(36)
    const ms = r.to - r.from
    const key = `${r.strip}-${r.ripple}`
    let wave = waves.get(key)
    if (!wave) waves.set(key, (wave = { ink: '', from: r.from, to: r.to, half: half(r.strip) }))
    wave.ink += `<g class="x a${n}"><g class="y b${n}"><g class="${kind(r)}">${r.ink}</g></g></g>`
    curves += `.a${n}{${legCss(r.x, ms, s.home)}}.b${n}{${legCss(r.y, ms, s.home)}}`
  })
  const glow = glowOf(look.glow, 8)
  let still = lettering(look.ink) + strokes(look.ink) + apart('z') + curves
  for (const { name, size, from, to } of kinds.values()) {
    // what doesn't change must not be an animation: one that does nothing is left to the page, and the page then has to draw everything
    still += `.${name}{transform:scale(${short(size, 4)});${from === to ? `opacity:${short(from, 3)}` : `animation-name:${name};animation-timing-function:ease-in-out`}}`
  }
  // nothing is covered before what flies there is there to be seen: the background comes in with the characters
  const { edge } = s
  // the side of the edge that shows: behind it as it uncovers this, before it as it takes this away
  const wide = FRAME.width * 5
  const low = edge ? edge.back === s.home : false // what shows is at the lower numbers
  const clip = edge ? `<clipPath id="c"><rect ${edge.across ? 'x' : 'y'}="${low ? -wide : 0}" ${edge.across ? 'y' : 'x'}="${-wide}" width="${edge.across ? wide : wide * 2}" height="${edge.across ? wide * 2 : wide}"/></clipPath>` : ''
  const birds = (h: number) => [...waves].map(([key, w]) => (w.half === h ? `<g class="w${key}">${w.ink}</g>` : '')).join('')
  // Nothing is covered before what flies there is there to be seen: each half of the background comes with its characters.
  // (They reach a hair over each other, so that no seam shows between them.)
  const sheet = (from: number, to: number) => `<rect ${edge?.across === false ? 'y' : 'x'}="${fx(from, 2)}" ${edge?.across === false ? 'x' : 'y'}="${-wide}" ${edge?.across === false ? 'height' : 'width'}="${fx(to - from, 2)}" ${edge?.across === false ? 'width' : 'height'}="${wide * 2}" fill="${look.background}"/>`
  const two = s.letters.length > 1 && edge
  const below = two ? sheet(-wide, two.middle + 0.5) : ''
  const above = two ? sheet(two.middle - 0.5, wide) : ''
  const covers = !s.covers ? '' : `<g id="k">${two ? `${two.back ? above : below}<g class="I">${two.back ? below : above}</g>` : backdrop(look.background)}</g>`
  const picture = `${covers}<g id="v"><g${glow ? ' filter="url(#g)"' : ''}><g id="q">${birds(0)}${two ? `<g class="I">${birds(1)}</g>` : ''}</g></g></g>`
  // the window moves with the edge, and what is seen through it as much the other way: so it stays where it is
  const inside = `<g id="z"><g class="H"><g id="p">${edge ? `<g id="o" clip-path="url(#c)"><g id="n">${picture}</g></g>` : picture}</g></g></g>`
  return zero => {
    // how long after each half is laid out the change begins, and how long its animations go on
    const begins = s.letters.map(ms => zero - ms)
    const lasts = begins.map(ms => ms + s.until)
    const at = (ms: number, h: number) => `${fx((Math.max(0, begins[h]! + ms) / lasts[h]!) * 100, 3)}%`
    let times = lasts.map((ms, h) => `.${'HI'[h]} g{animation-duration:${fx(ms, 1)}ms;animation-fill-mode:both}`).join('')
    for (const [k, { from, to, half: h }] of waves) {
      for (const axis of ['x', 'y']) {
        times += `.w${k} .${axis}{animation-name:${axis}${k}}@keyframes ${axis}${k}{0%,${at(from, h)}{transform:translate${axis.toUpperCase()}(var(--a))}${at(to, h)},to{transform:translate${axis.toUpperCase()}(var(--b))}}`
      }
    }
    for (const { name, from, to, half: h } of kinds.values()) {
      if (from !== to) times += `@keyframes ${name}{0%,${at(s.turns[0], h)}{opacity:${short(from, 3)}}${at(s.turns[1], h)},to{opacity:${short(to, 3)}}}`
    }
    times += later(s.letters[0], s.letters[1], zero + s.gone)
    const [from, until] = [begins[0]!, lasts[0]!]
    // Until it turns up it is there, too faint to be seen, and all of it: an edge that is to uncover it only comes in then.
    const first = edge && !s.home ? edge.marks[0]![0] - 10 : 0
    if (edge) times += slides('o', edge, 1, from, until, first) + slides('n', edge, -1, from, until, first)
    times += s.on?.[1] ? shows('#p', 'p', [[from + s.on[0], FAINT], [from + s.on[0] + s.on[1], 1]], until) : faint('p', from + (s.on?.[0] ?? first), until)
    if (s.off !== undefined) times += shows('#k', 'k', [[from + s.off, 1], [from + s.off + 1, 0]], until)
    if (s.comes !== undefined) times += shows('#q', 'q', blend(from + s.comes, true, BLEND), until)
    if (s.goes !== undefined) times += shows('#v', 'v', blend(from + s.goes, false, BLEND), until)
    return root(`<style>${still}</style><style>${times}</style>`, glow + clip, inside)
  }
}

/**
 * The animation that has something move with an edge, or as much the other way: from the drawing's
 * start `until` (see `shows`). If it `comes` in only at some moment, it is where it ends until just before.
 */
function slides(id: string, { across, marks }: Edge, sign: 1 | -1, zero: number, until: number, comes: number): string {
  const whole = until
  const all = comes ? [[comes - 2, marks[marks.length - 1]![1]] as [number, number], [comes - 1, marks[0]![1]] as [number, number], ...marks] : marks
  const keys = all.map(([t, px], i) => `${i ? '' : '0%,'}${fx((Math.max(0, zero + t) / whole) * 100, 4)}%${i === all.length - 1 ? ',to' : ''}{transform:translate${across ? 'X' : 'Y'}(${fx(px * sign, 2)}px)}`)
  return `#${id}{animation:${id} ${fx(whole, 1)}ms linear both}@keyframes ${id}{${keys.join('')}}`
}

// ---- a flight ----

export type Way = {
  /** The flock it joins: a performance, and how far into it (s) the flight takes off. */
  through: { performance: Performance; start: number }
  /** How long (ms) the flock itself flies in between; 0 for straight from one shape to the other. */
  stay: number
  seed: number
  look: SvgLook
}

/**
 * Works out a flight from one end to the other. A generator: it yields between steps, so that
 * other work can go on. `to` is null for one that ends in the flock: the Flock avatar flies
 * `through` from there on by itself, so the last of this fades away over it.
 *
 * All times are in ms from the takeoff.
 */
export function* flight(from: End, to: End | null, way: Way): Generator<void, Flight, void> {
  const random = chance(way.seed)
  const { performance, start } = way.through
  const flock = (group: number, ms: number) => groupAt(performance, group, start + ms / 1000, to ? undefined : ms / 1000)
  const swirl = (random() < 0.5 ? -1 : 1) * (0.32 + 0.3 * random())
  const drawings: Drawing[] = []
  // from shape straight to shape they stay brighter than the flock's own birds, or the pane would go dim halfway
  const light = (p: Place) => (to && !way.stay ? 0.5 + 0.5 * p.light : p.light)

  /** A run's place in the flock: beside the group it flies with, when others do too. */
  const beside = (p: Place, k: number) => (k ? { ...p, x: p.x + (k % 2 ? 9 : -9), y: p.y + (k % 2 ? 8 : -8) } : p)
  const seats = (list: number[]) => {
    const used = new Map<number, number>()
    return list.map(g => {
      const k = used.get(g) ?? 0
      used.set(g, k + 1)
      return k
    })
  }

  // ---- off, into the flock ----
  let out: Run[] = []
  // out of the Flock avatar and into a shape: they are in a flock already
  const straight = 'air' in from && !!from.alive && to !== null
  /** When all are in the flock; when it has covered all that was there before; when it leaves the flock again; when the first of it is down, and the last. */
  const mid = 'frame' in from ? SWEEP + JOIN : straight ? 0 : TURN
  const covered = 'frame' in from ? SWEEP + HALO * 2 : straight ? 0 : 260
  const leave = mid + way.stay
  const lands = (straight ? BLEND / 2 : leave) + LAND
  const last = to ? lands + SWEEP + HALO * 2 : mid + BLEND / 2
  const until = last + GONE
  let turns: [number, number] = [0, 1]
  if ('frame' in from) {
    turns = [covered, mid - BLEND / 2]
    const first = from.frame(0)
    const cut = strips(first, Math.floor(random() * 4), 0)
    const flow = motion(from.frame(SWEEP / 2), from.frame(SWEEP / 2 + 100), 100)
    yield
    const end = mid + BLEND / 2
    const there = Array.from({ length: groupsIn(performance) }, (_, g) => flock(g, end))
    yield
    let sheet: Drawing | null = null
    for (let most = 5; most <= 10; most++) {
      const runs = cut.when.flatMap(([a, b], strip) => {
        // the frame that is on as the edge is over the strip; its runs leave once that is past
        const frame = from.frame((a + b) / 2)
        return runsIn(frame, cut, strip, most).map(r => ({ ...r, strip, t: b, s: frame.s }))
      })
      const goes = pair(runs, there)
      const seat = seats(goes)
      const ripple = ripples(runs, cut.across, random)
      yield
      out = runs.map((r, i) => {
        const p = beside(there[goes[i]!]!, seat[i]!)
        const flown = flow(r.x, r.y)
        const fx0 = flown[0] + (random() - 0.5) * 46
        const fy0 = flown[1] + (random() - 0.5) * 34
        const dx = p.x - r.x
        const dy = p.y - r.y
        return {
          ink: r.ink, from: r.t + (ripple[i]! * RIPPLE) / (RIPPLES - 1), to: end, strip: r.strip, ripple: ripple[i]!,
          x: { p0: r.x, v0: fx0 - dy * swirl, p1: p.x, v1: p.vx },
          y: { p0: r.y, v0: fy0 + dx * swirl, p1: p.y, v1: p.vy },
          size: r.s, light: [1, light(p)],
        }
      })
      sheet = draw({ runs: out, turns, home: false, covers: true, edge: cut.edge, order: cut.when.map(w => cut.when.filter(v => v[0] < w[0]).length), letters: [LETTERS.takeoff, LETTERS.takeoff + HALVES], gone: mid + BLEND / 2 + 30, until, off: mid - BLEND / 2, goes: mid - BLEND / 2 }, way.look)
      yield
      if (sheet(1000).length <= SVG_LIMIT) break
    }
    drawings.push(sheet!)
  } else if (!straight) {
    // in the air already: each turns, from where it is, toward its place in the other flock
    turns = [0, mid - BLEND / 2]
    const end = mid + BLEND / 2
    const now = from.air(0)
    const there = Array.from({ length: groupsIn(performance) }, (_, g) => flock(g, end))
    const goes = pair(now, there)
    const seat = seats(goes)
    yield
    out = now.map((s, i) => {
      const p = beside(there[goes[i]!]!, seat[i]!)
      return { ink: s.ink, from: 0, to: end, strip: 0, ripple: 0, x: { p0: s.x, v0: s.vx, p1: p.x, v1: p.vx }, y: { p0: s.y, v0: s.vy, p1: p.y, v1: p.vy }, size: s.size, light: [s.light, light(p)] }
    })
    // as many drawings as it takes to hold them, the lowest with the background
    for (let n = 1; n <= 6; n++) {
      const share = Math.ceil(out.length / n)
      const sheets = Array.from({ length: n }, (_, k) =>
        draw({ runs: out.slice(k * share, (k + 1) * share), turns, home: false, covers: !k, on: [0, covered], letters: [LETTERS.takeoff], gone: mid + BLEND / 2 + 30, until, off: mid - BLEND / 2, goes: mid - BLEND / 2 }, way.look))
      yield
      if (n < 6 && sheets.some(d => d(1000).length > SVG_LIMIT)) continue
      drawings.push(...sheets)
      break
    }
  }

  if (!to) {
    return { length: last, drawings, covers: covered, joins: mid - BLEND / 2, lands: mid - BLEND / 2, at: ms => out.map(r => spriteOf(r, ms, turns)), air: [covered + 40, mid] }
  }

  // ---- the flock itself, between two avatars ----
  if (way.stay) {
    drawings.unshift(passing(performance, start + (mid - BLEND) / 1000, way.stay + BLEND * 2, way.look, { begin: mid - BLEND, on: mid - BLEND / 2 - 40, comes: mid - BLEND / 2, goes: leave - BLEND / 2, fade: BLEND, until }))
    yield
  }

  // ---- and down ----
  if (!('frame' in to)) throw new Error('a flight comes down in a loop, or stays in the flock')
  const begin = straight ? 0 : leave - BLEND / 2
  const cut = strips(to.frame(SWEEP / 2), Math.floor(random() * 4), lands)
  const flow = motion(to.frame(SWEEP / 2), to.frame(SWEEP / 2 + 100), 100)
  yield
  const here: Place[] = straight && 'air' in from ? from.air(0) : Array.from({ length: groupsIn(performance) }, (_, g) => flock(g, begin))
  yield
  const brighten: [number, number] = [begin + 100, lands - EARLY]
  let down: Run[] = []
  let sheet: Drawing | null = null
  for (let most = 5; most <= 10; most++) {
    const runs = cut.when.flatMap(([a, b], strip) => {
      const frame = to.frame((a + b) / 2 - lands)
      return runsIn(frame, cut, strip, most).map(r => ({ ...r, strip, t: a, s: frame.s }))
    })
    const comes = pair(runs, here)
    const seat = seats(comes)
    const ripple = ripples(runs, cut.across, random)
    yield
    down = runs.map((r, i) => {
      const p = beside(here[comes[i]!]!, seat[i]!)
      const [vx, vy] = flow(r.x, r.y)
      return { ink: r.ink, from: begin, to: r.t - EARLY - (ripple[i]! * RIPPLE * 0.5) / (RIPPLES - 1), strip: r.strip, ripple: ripple[i]!, x: { p0: p.x, v0: p.vx, p1: r.x, v1: vx }, y: { p0: p.y, v0: p.vy, p1: r.y, v1: vy }, size: r.s, light: [straight ? p.light : light(p), 1] }
    })
    sheet = draw(
      { runs: down, turns: brighten, home: true, covers: true, edge: cut.edge, gone: last + 30, until, ...(straight ? { on: [0, BLEND] as [number, number], letters: [LETTERS.takeoff] as [number] } : { on: [leave - BLEND / 2 - 40, 0] as [number, number], letters: [LETTERS.landing] as [number], comes: leave - BLEND / 2 }) },
      way.look,
    )
    yield
    if (sheet(1000).length <= SVG_LIMIT) break
  }
  drawings.unshift(sheet!)
  const birds = (ms: number) => performance.birds.flatMap((row, g) => row.map((ink, i) => ({ ...flock(g * row.length + i, ms), ink })))
  return {
    length: last,
    drawings,
    covers: straight ? BLEND : covered,
    joins: straight ? 0 : mid - BLEND / 2,
    lands,
    at: ms => (ms < mid && out.length ? out.map(r => spriteOf(r, ms, turns)) : way.stay && ms < leave ? birds(ms) : down.map(r => spriteOf(r, ms, brighten))),
    air: [(straight ? BLEND : covered) + 40, lands - 40],
  }
}
