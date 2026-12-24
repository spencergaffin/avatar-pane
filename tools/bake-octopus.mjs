#!/usr/bin/env node
/*
 * Bakes the octopus (`/avatar octopus`): node tools/bake-octopus.mjs [state ...] [share, such as 2/4]
 *
 * An octopus under water: a calm eye on the side of its head, the body hanging behind it like a bag, eight long arms with a
 * web between them, beaded with suckers. It is a model in 3D, all of it worked out here (nothing but Node is needed), drawn as
 * shaded characters like the other avatars.
 *
 * How it swims (SWIMS): a few rounds of 20 s, each unlike the others, near and far, in slow strokes; in one of them it faces us (FRONT). Each arm moves by itself, and
 * each part of it does what the part before it did a moment ago, and stays a little behind where the body went, as things do in
 * water. Every wave fits a round a whole number of times, so that each can go round and round without a seam.
 *
 * What it does now and then (CLIPS): it goes over from one round to another, turns to swim the other way or to face us, feels the side of
 * the tank with an arm, works its arms a little (a slight push, or treading water), or hides (see `hiding`). Each is a short film that sets out from one frame of a round and ends in one of a round again. The mod
 * picks what comes next, and when (see course.ts): so it is never the same twice. Swimming to the left is the same in a mirror.
 *
 * It thinks with its skin: it swims on just the same, and patterns of light run all over it (see `thoughts`).
 * While something runs it forages (FORAGES): it sits low over the floor of the tank, one or two of its legs out to feel about there, and now and
 * then it hides, waits for a fish or a crab to come by, and has it (HUNTS are its clips).
 * It writes as a murmuration (see bake-flock.mjs), one of its own. When it is done it lets out a burst of ink and
 * dashes off into that, and the ink becomes a murmuration (see `leaves`).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { murmuration, SMOKE } from './bake-flock.mjs'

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

/** From one direction to another, evenly round; from one straight opposite, by way of down. */
const swing = (a, b, w) => { if (w <= 0) return a; const c = clamp(dot(a, b), -1, 1); if (c > 0.999) return b; const q = unit(add(add(b, a, -c), [0, 1, 0], 0.3 * soft(-c, 0.6, 1))), p = unit(add(q, a, -dot(q, a))), g = Math.acos(c) * w; return a.map((x, k) => x * Math.cos(g) + p[k] * Math.sin(g)) }
/** A direction with as much as `w` of its way to the angle `to` in the upright plane through `h` (0: out along that, a quarter turn: down, half a turn: back in). It goes round, never across: straight opposite ways it would flip over all at once. */
const rolled = (v, h, to, w) => { const p = [-h[2], 0, h[0]], c = dot(v, p) * (1 - w), a = Math.atan2(v[1], dot(v, h)), g = mix(a < -TAU / 4 ? a + TAU : a, to, w), l = Math.sqrt(Math.max(0, 1 - c * c)); return [h[0] * Math.cos(g) * l + p[0] * c, Math.sin(g) * l, h[2] * Math.cos(g) * l + p[2] * c] }
const bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2))
/** From 0 to 1 between `a` and `b`, setting off and coming to rest more gently than `soft`. */
const ease = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (6 * t - 15) + 10) }

/**
 * LONG, THICK: an arm, in pixels; TAPER: how much thinner its end is than it would be, tapering evenly; WEB: how far down the arms the web between them reaches (0 to 1); FAN: how far they spread to the sides; WAVE: how much they bend as they flow. BAG: which way the
 * body hangs behind the head as it swims to the right, seen from above: to the left, and a little away from us.
 */
const LONG = 342, THICK = 17, TAPER = 0.3, STEPS = 84, WEB = 0.5, FAN = 0.95, WAVE = 0.8, BAG = Math.atan2(-0.38, -0.92)

/**
 * They weigh nothing in the water, and now and then one of them shows it: it bends round toward the body, its tip first, hangs there
 * for a while, and comes loose again, its root first. Only ever one of INNER, the two in the middle of the back row, does, the others being in front of
 * it: rolled up at the sides, or over the top, it was all one looked at. CURLS: how many times in 20 s.
 */
const CURLS = 1, INNER = [3, 5]
function curling(seconds, seed) {
  const R = rng(seed * 7 + 3), n = Math.max(1, Math.round((CURLS * seconds) / 20)), from = Math.floor(R() * 2), by = Array.from({ length: 8 }, () => [])
  for (let k = 0; k < n; k++) by[INNER[(k + from) % 2]].push({ at: ((k + 0.5 * R()) * seconds) / n, own: Math.min(mix(5.4, 7, R()), seconds * 0.8), full: mix(3.5, 4.2, R()), high: mix(0.7, 0.95, R()), from: mix(0.4, 0.5, R()) })
  const w = (e, s, t) => { const x = (((t - e.at) % seconds) + seconds) % seconds; return ease(x - 0.9 * (1 - s), 0, 2.6) * (1 - ease(x + 0.9 * (1 - s), e.own - 1.7, e.own + 0.9)) }
  /** How an arm lies at the place `s` as it does: how much of it, and at what angle there. */
  return (i, s, t) => { for (const e of by[i]) { const much = w(e, s, t); if (much > 0) return { much, angle: mix(e.high, 1.25, soft(s, 0, e.from + 0.1)) + (e.full - 1.25) * clamp((s - e.from + 0.08) / (1.08 - e.from)) ** 1.9 } } return null }
}

/**
 * A round of swimming, `seconds` long: everything about it by the moment `t`, in seconds. x is to the right, y down, z toward us, all in
 * the box's pixels (560 by 462). strokes: how many in it; path: where the body goes (u from 0 to 1); far: how near it is to us.
 *
 * The arms have each a mind of their own, as an octopus's have: how far one is raised, where it points, how it curls and rolls
 * all wander by themselves, at their own pace, and the body's strokes only nudge them.
 * They stand so that seen from the front no two are in line: by turns a front and a back one, evenly from left to right.
 */
function round({ seconds, strokes, roam, seed, path, far, lift = 15 }) {
  const curls = curling(seconds, seed)
  // how many times something goes round in it, which does so `n` times in a long one
  const turns = n => Math.max(1, Math.round((n * seconds) / 20))
  const R = rng(seed), shape = rng(11)
  // something that wanders between -1 and 1: a few slow waves, each a whole number of times round the loop
  const wander = (...times) => { const w = times.map((n, i) => [n, R() * TAU, 1 / (1 + 0.45 * i)]), all = w.reduce((n, x) => n + x[2], 0) * 0.75; return u => w.reduce((n, [k, p, a]) => n + a * Math.sin(TAU * turns(k) * u + p), 0) / all }
  const pace = [[1, 3], [2, 3], [1, 2], [2, 3], [1, 2], [3, 1], [2, 1], [1, 2, 3]]
  const arms = Array.from({ length: 8 }, (_, i) => {
    const x = -0.96 + (i * 1.92) / 7, of = k => pace[(i + seed - 11 + k) % 8], P = of(0), Q = of(3)
    // how it is built is the same in every round, how it moves is not
    const [long, , room] = [shape(), shape(), shape()], [, p] = [R(), R(), R()]
    for (let n = 2 * pace[i].length + 2 * pace[(i + 3) % 8].length + pace[(i + 5) % 8].length + 1; n > 0; n--) shape()
    return { i, x, at: (i % 2 ? -1 : 1) * Math.acos(x), long: 0.92 + 0.22 * long, p: p * TAU, room: 16 + 60 * room, raise: wander(...P), point: wander(...Q), curl: wander(...of(5)), roll: wander(...Q), k: [2, 2, 1, 3, 2, 2, 3, 1][(i + seed - 11) % 8], len: 0.75 + 0.45 * R(), wave: wander(...P) }
  }).sort((a, b) => a.at - b.at)
  const stroke = u => { const p = strokes * u + 0.05 * Math.sin(TAU * u + 1); return p + 0.09 * Math.sin(TAU * p) }
  const open = u => 0.5 + 0.5 * Math.cos(TAU * stroke(u)) // how far open the arms are, 0 to 1
  const place = u => { const [x, y] = path(u); return [x, y + lift * Math.cos(TAU * (stroke(u) - 0.17)) - 102, 0] } // every stroke lifts it
  // which way its arms stream, and how strongly: away from where it is going
  const stream = u => -0.28 - 0.0097 * clamp(((path(u - 0.04 + 0.01)[0] - path(u - 0.04 - 0.01)[0]) / 0.02 / seconds), -26, 26)
  return {
    seconds, bag: () => BAG, dim: () => 1, broad: () => 1, sun: () => -0.6, lean: t => leans({ place: v => place(v / seconds) }, t),
    place: t => place(t / seconds), near: t => far(t / seconds), open: t => open(t / seconds),
    yaw: t => 0.1 + 0.16 * roam * Math.sin((TAU * t) / seconds + 2.2), pitch: t => 0.12 + 0.08 * Math.sin((TAU * 2 * t) / seconds), nod: t => 0.12 * Math.sin((TAU * 2 * t) / seconds + 1),
    /** An arm: how long it is, how much room it leaves below it, where it is rooted, and a soft light that runs down it. */
    build: i => { const a = arms[i]; return { long: a.long, room: a.room, front: Math.sign(Math.sin(a.at)), root: [Math.cos(a.at) * 13, 0, Math.sin(a.at) * 13] } },
    glow: (i, s, t) => bump((((s * 0.8 - (strokes * t) / seconds + arms[i].p / TAU) % 1) + 1) % 1, 0.5, 0.13),
    /** How the web between one arm and the next bellies out. */
    fold: (i, s, t) => Math.sin(TAU * ((turns(2) * t) / seconds - s) + i * 2.1),
    /** Which way it runs at the place `s` along it (0: its root, 1: its tip), and which way its suckers face there. */
    bend(i, s, t) {
      const a = arms[i], u = t / seconds, side = Math.sign(Math.cos(a.at)) || 1, then = u - (2.4 * s) / seconds // what the root does, the tip does a moment later
      const front = Math.sin(a.at) > 0 && Math.abs(a.x) < 0.9 // those would hide the face, if they rose as high as the others
      const up = clamp((front ? 0.36 : Math.abs(a.x) < 0.5 ? 0.3 : 0.56) + (front ? 0.3 : 0.36) * a.raise(then) + 0.14 * (2 * open(then) - 1), -0.1, 1)
      // the angle it runs at: 0 is straight out, a quarter turn straight down
      const low = mix(0.95, 1.32, soft(s, 0, 0.3)), high = mix(0.75, 0.3, soft(s, 0, 0.12)) + 1.3 * soft(s, 0.1, 0.62)
      const wave = (WAVE + 0.3 * WAVE * a.wave(then)) * s ** 0.7 * Math.sin(TAU * (turns(a.k) * u - a.len * s) + a.p)
      const tilt = mix(1.3, mix(low, high, up), soft(s, 0.03, 0.14)) + wave + 1.3 * a.curl(then) * s ** 3
      const f = a.at + 0.16 * a.point(then) * soft(s, 0, 0.3) + 0.12 * s * Math.sin(TAU * (turns(a.k) * u - 0.9 * s) + a.p + 2)
      const out = [Math.cos(f), 0, Math.sin(f)]
      // they fan out from left to right, so that they seldom cross, and hang down aslant, never flat
      const x = out[0] * Math.cos(tilt) + (FAN * (a.x + 0.3 * a.point(then)) + 1.2 * stream(then)) * soft(s, 0.05, 0.6) + 0.6 * (1 - Math.abs(a.x)) * s ** 0.7 * Math.sin(TAU * (turns(a.k) * u - 0.85 * a.len * s) + a.p + 1), y = Math.sin(tilt)
      let along = unit([x, y + 0.9 * soft(0.75 - y, 0, 0.75) * soft(s, 0.2, 0.5), out[2] * Math.cos(tilt)])
      const curl = curls(a.i, s, t)
      if (curl) { const h = unit([0.7 * a.x + 0.6 * side, 0, 0.35 * Math.sin(a.at)]), g = curl.angle + 0.3 * wave; along = rolled(along, h, g, curl.much) }
      const inn = [-out[0] * Math.sin(tilt), Math.cos(tilt), -out[2] * Math.sin(tilt)], inward = unit(add(inn, along, -dot(inn, along))), beside = unit(cross(along, inward))
      // it rolls over, so that its suckers come round to where they can be seen
      const roll = (Math.sin(a.at) > 0 ? side * 1.5 : side * 0.35) * soft(s, 0.04, 0.3) + 0.7 * s * a.roll(then)
      return { along, under: add(inward.map(x => x * Math.cos(roll)), beside, Math.sin(roll)) }
    },
  }
}

/** The rounds it swims, about the box, toward us and big, then off along the sides and small. No two go the same way. */
const waves = (...list) => u => list.reduce((n, [k, a, p]) => n + a * Math.sin(TAU * (k * u) + p), 0)
const track = (x, y) => u => [44 + x(u), y(u)]
const SWIMS = [
  { seconds: 20, strokes: 3, roam: 1, seed: 11, path: track(waves([1, 66, 0], [2, 10, 1]), waves([2, 14, 0.6])), far: u => 1 + waves([1, 0.1, TAU / 4], [2, 0.09, TAU / 4])(u) },
  { seconds: 20, strokes: 2, roam: 1, seed: 29, path: track(waves([1, 48, 2.4], [2, 26, 0.4]), waves([1, 20, 1.2], [3, 6, 0])), far: u => 1.01 + waves([1, 0.12, 4.4], [3, 0.04, 1])(u) },
  { seconds: 20, strokes: 3, roam: 1, seed: 46, path: track(waves([1, 40, 4.2], [3, 20, 2]), waves([1, 13, 4], [2, 13, 2.2])), far: u => 0.97 + waves([1, 0.07, 0.3], [2, 0.1, 3.4])(u) },
].map(round)
/** One more round, facing us: it hangs there and looks about a little, its body behind it and a bit higher, so that it shows over the head. */
const FRONT = SWIMS.push(front(round({ seconds: 20, strokes: 2, roam: 0.5, seed: 29, path: u => [waves([1, 26, 0.7], [2, 9, 2])(u), 8 + waves([1, 7, 1.2], [2, 5, 0])(u)], far: u => 1.04 + waves([1, 0.06, 4.4], [2, 0.03, 1])(u) }))) - 1
function front(S) { return { ...S, bag: t => -TAU / 4 + 0.2 * Math.sin((TAU * t) / S.seconds + 0.4) + 0.12 * Math.sin((TAU * 2 * t) / S.seconds + 2), nod: t => 0.5 * S.nod(t) - 0.3, broad: () => 1.5 } }
const SHORT_SWIM = round({ seconds: 6, strokes: 1, roam: 0.3, seed: 11, path: u => [44 + 0.3 * waves([1, 66, 0], [2, 10, 1])(u), 0.3 * waves([2, 14, 0.6])(u)], far: u => 1 + 0.3 * waves([1, 0.1, TAU / 4], [2, 0.09, TAU / 4])(u) })

/**
 * How it forages, while something runs: it swims just as it does at rest, only lower and with less of a way to go, all its legs flowing. One of
 * them, or two, are out: each goes off on its own to do one of ERRANDS, draws in, and falls back in with the others. Which way it runs meanwhile
 * is told by three angles, near its root, in its middle and at its end (0: straight out, a quarter turn: straight down, more: back under it).
 */
const ERRANDS = {
  reach: { lies: [0.22, 0.45, 0.72], out: 1.5 }, // stretches far out
  feel: { lies: [0.25, 0.68, 0.95], out: 1.35 }, // goes to and fro over the floor
  look: { lies: [-0.6, 0.2, 0.85], out: 1.35 }, // rises, and hangs in the water ahead
  probe: { lies: [-0.4, 0.6, 1.25], out: 1.4 }, // stands high, its end feeling about at one spot
}
/** One sets out every so many seconds, and how long it is out, from and to: so there are nearly always one or two, never more than three. */
const EVERY = 4, OUT = [5.4, 7]
function foraging({ seconds, seed, ...rest }) {
  const R = rng(seed), S = round({ seconds, seed, strokes: Math.max(1, Math.round((3 * seconds) / 20)), roam: 0.6, lift: 11, ...rest }), names = Object.keys(ERRANDS), n = Math.max(1, Math.round(seconds / EVERY))
  const legs = Array.from({ length: 8 }, (_, i) => { const { root } = S.build(i); return { x: root[0] / 13, z: root[2] / 13, turn: 0.24 * (R() - 0.5), p: R(), errand: null } })
  // the ones to the sides go, as they can be seen; by turns one on the left and one on the right, each once in a round
  const sides = [-1, 1].map(m => legs.filter(a => a.x * m > 0.3).sort((a, b) => a.p - b.p)), first = Math.floor(R() * 4)
  for (let k = 0; k < Math.min(n, 6); k++) { const leg = sides[(k + seed) % 2][Math.floor(k / 2) % 3]; if (leg && !leg.errand) leg.errand = { does: names[(k + first) % 4], at: ((k + 0.4 * R()) * seconds) / n, own: Math.min(mix(...OUT, R()), seconds * 0.8), beat: 0.3 + 0.1 * R(), way: R() < 0.5 ? -1 : 1, big: 0.8 + 0.4 * R() } }
  /** How much a leg is out on its errand, and how much it has drawn in at the end of that, at a place along it: it sets out root first. */
  const away = (e, s, t) => { const x = (((t - e.at) % seconds) + seconds) % seconds, y = x - 0.9 * s; return { x, out: ease(y, 0, 2.7) * (1 - ease(y, e.own - 2.2, e.own + 0.9)), back: ease(x + 0.5 * s, e.own - 3, e.own - 0.2) } }
  return {
    ...S, nod: t => S.nod(t) - 0.3, // it looks down at what they do
    /** Which one of those ahead of it is out at the moment, if any is: the one it feels its way with. */
    feels: t => legs.reduce((best, a, i) => { const o = a.errand && a.x > 0.3 ? away(a.errand, 0.5, t).out : 0; return o > best[1] ? [i, o] : best }, [null, 0.3])[0],
    build: i => { const b = S.build(i); return { ...b, room: 12 + 0.7 * b.room } },
    // each thinks for itself, and that shows: what the end of one that is out feels runs up it as a light, and once it has found something it is all lit
    glow(i, s, t) { const e = legs[i].errand; if (!e) return -0.2; const { x, out, back } = away(e, s, t); return -0.2 + out * mix(1.3 * bump((((s * 0.7 + 0.42 * x) % 1) + 1) % 1, 0.5, 0.16), 0.8 * soft(s, 0.1, 0.6), back) },
    bend(i, s, t) {
      const a = legs[i], e = a.errand, { x, out, back } = e ? away(e, s, t) : { out: 0 }, b = S.bend(i, s, t)
      if (!out) return b
      const three = l => mix(mix(l[0], l[1], soft(s, 0.04, 0.42)), l[2], soft(s, 0.4, 0.95)), { lies, out: far } = ERRANDS[e.does]
      // a wave runs down it all the while, as down the others
      const wave = Math.sin(TAU * (e.beat * x - 0.75 * s)) * e.big, tilt = mix(three(lies) + (e.does === 'probe' ? 0.42 : 0.32) * wave * s ** 0.7, three([0.35, 0.95, 1.35]) + 0.25 * wave * s, back) + 0.6 * soft(a.z, 0.2, 0.7) * (1 - soft(s, 0.04, 0.42)) // (those in front of its face stay lower at their roots)
      const aside = 0.12 * s * wave + (1 - back) * (e.does === 'feel' ? 0.5 : 0.2) * e.way * Math.sin(TAU * (e.beat * x - 0.55 * s)) * soft(s, 0.1, 0.8)
      // out from the middle, each on its own way, so that they seldom cross
      const h = unit([1.25 * a.x * far + a.turn + aside * 0.7, 0, 0.7 * a.z + 0.25 * aside * a.x]), along = swing(b.along, unit([h[0] * Math.cos(tilt), Math.sin(tilt), h[2] * Math.cos(tilt)]), out)
      return { along, under: unit(add(b.under, along, -dot(b.under, along))) }
    },
  }
}
const FORAGES = [
  { seconds: 20, seed: 13, path: u => [30 + waves([1, 30, 0.4], [2, 9, 2])(u), 2 + waves([1, 5, 1], [2, 8, 0.6])(u)], far: u => 1.02 + waves([1, 0.05, 2], [2, 0.03, 0])(u) },
  { seconds: 20, seed: 38, path: u => [22 + waves([1, 24, 2.8], [2, 14, 0.7])(u), 3 + waves([1, 9, 3], [3, 4, 1])(u)], far: u => 1.04 + waves([1, 0.05, 0.5], [3, 0.02, 2])(u) },
  { seconds: 20, seed: 57, path: u => [32 + waves([1, 26, 4.6], [3, 9, 1])(u), 1 + waves([1, 7, 5], [2, 7, 2.4])(u)], far: u => 1 + waves([1, 0.05, 4], [2, 0.04, 1])(u) },
].map(foraging)
const SHORT_FORAGE = foraging({ seconds: 6, seed: 13, path: u => [22 + 10 * Math.sin(TAU * u), 2], far: () => 1 })

// ---- what can be done with a round: each gives something that is told by the moment as a round is ----

/** The same, `by` seconds further on. */
const later = (S, by) => ({ ...S, ...Object.fromEntries(['bag', 'dim', 'place', 'near', 'open', 'yaw', 'pitch', 'nod', 'lean', 'broad', 'sun'].map(k => [k, t => S[k](t + by)])), build: (i, t = 0) => S.build(i, t + by), glow: (i, s, t) => S.glow(i, s, t + by), fold: (i, s, t) => S.fold(i, s, t + by), bend: (i, s, t) => S.bend(i, s, t + by), ...(S.holds ? { holds: t => S.holds(t + by) } : {}), ...(S.hood ? { hood: t => S.hood(t + by) } : {}), ...(S.keeps ? { keeps: (i, t) => S.keeps(i, t + by) } : {}), ...(S.light ? { light: (t, ...at) => S.light(t + by, ...at) } : {}), ...(S.seen ? { seen: (t, ...at) => S.seen(t + by, ...at) } : {}) })
/** The same in a mirror. The arms are counted round it from the one that is nearest to where it was, on the side to which it turns. */
const MIRROR = (() => { const at = SWIMS[0].build, a = Array.from({ length: 8 }, (_, i) => { const [x, , z] = at(i).root; return { i, a: Math.atan2(z, -x) } }).sort((p, q) => p.a - q.a); return Array.from({ length: 8 }, (_, i) => a[(i + 1) % 8].i) })()
const flip = ([x, y, z]) => [-x, y, z] // (the web between the arms has its light from one place round them, 1, whichever way it faces)
const mirrored = S => ({ ...S, sun: t => -S.sun(t), place: t => flip(S.place(t)), yaw: t => -S.yaw(t), lean: t => -S.lean(t), bag: t => -Math.PI - S.bag(t), build: (i, t) => { const b = S.build(MIRROR[i], t); return { ...b, root: flip(b.root) } }, glow: (i, s, t) => S.glow(MIRROR[i], s, t), fold: (i, s, t) => S.fold(MIRROR[(i + 1) % 8], s, t), bend: (i, s, t) => { const b = S.bend(MIRROR[i], s, t); return { along: flip(b.along), under: flip(b.under) } }, ...(S.light ? { light: (t, i, q, a) => S.light(t, i < 0 ? i : MIRROR[i], q, a === 1 ? 1 : (TAU - a) % TAU) } : {}) })
/** Going over from one to another between the moments `from` and `to`: the body first, the arms' tips last, each arm in its own time. */
const LAG = 1.1
function between(A, B, from, to) {
  const e = (t, wait = 0) => ease(t - wait, from, to), own = i => 0.45 * ((i * 0.618) % 1), one = k => t => mix(A[k](t), B[k](t), e(t))
  const both = (a, b, w) => a.map((x, k) => mix(x, b[k], w))
  return {
    seconds: A.seconds, drag: A.drag, place: t => both(A.place(t), B.place(t), e(t)), ...Object.fromEntries(['bag', 'dim', 'near', 'open', 'yaw', 'pitch', 'nod', 'lean', 'broad', 'sun'].map(k => [k, one(k)])),
    build: (i, t) => { const a = A.build(i, t), b = B.build(i, t), w = e(t); return { long: mix(a.long, b.long, w), room: mix(a.room, b.room, w), front: mix(a.front, b.front, w), root: both(a.root, b.root, w) } },
    glow: (i, s, t) => mix(A.glow(i, s, t), B.glow(i, s, t), e(t)), fold: (i, s, t) => mix(A.fold(i, s, t), B.fold(i, s, t), e(t)),
    bend(i, s, t) {
      const w = e(t, own(i) + LAG * s); if (w <= 0) return A.bend(i, s, t); if (w >= 1) return B.bend(i, s, t)
      const a = A.bend(i, s, t), b = B.bend(i, s, t), along = swing(a.along, b.along, w), under = both(a.under, b.under, w)
      return { along, under: unit(add(under, along, -dot(under, along))) }
    },
    ...(A.light ? { light: (t, i, q, a) => mix(A.light(t, i, q, a), B.light(t, i, q, a), e(t, i < 0 ? 0 : own(i) + LAG * q)) } : {}),
  }
}
const settled = LAG + 0.45

/**
 * It feels the side of the tank: from the moment `at` on, for TOUCH seconds. The arm on that side reaches out and unrolls up the glass, root
 * first and tip last, strokes along it, leans on it a little, so that the body gives, and comes away again. On its way it swings
 * toward us: straight out, it would be longer than there is room, and had to be squeezed in all at once.
 */
const TOUCH = 11.6
/** When the arm sets out, is up, sets out back and is down again, in seconds: at its root, and how much later at its tip. SWING: how far it comes toward us meanwhile. */
const UP = { on: [0.1, 1.6], up: [4, 2.4], off: [5.9, 2.2], down: [9.3, 2.2] }, SWING = 0.4
function touching(S, at, nth = 1) {
  const arm = Array.from({ length: 8 }, (_, i) => i).sort((a, b) => S.build(b).root[0] - S.build(a).root[0])[nth]
  const far = clamp(100 - S.place(at + 5)[0], 20, 48) // how far it has to come over to be close enough to the glass
  const leans = t => far * ease(t - at, 0.4, 4) * (1 - ease(t - at, 5.6, 9)) - 15 * bump(t - at, 7, 1.1) * ease(t - at, 0, 3) * (1 - ease(t - at, 7.6, 9.2))
  const place = t => { const [x, y, z] = S.place(t); return [x + leans(t), y, z] }
  // the way it lies along the glass: out from the body, up to the side, and up along that
  const lies = new Map()
  const way = t => {
    const key = t.toFixed(4); if (lies.has(key)) return lies.get(key)
    const size = LOOK.size * S.near(t), [x0, y0] = place(t), room = (W / 2 - 17 - x0) / size, high = (H / 2 - 34 + y0) / size, step = (LONG * S.build(arm).long) / STEPS, T = t - at
    const angle = (s, down, by) => mix(down, -TAU / 4, soft(s, 0.02, by)) + 0.22 * soft(s, by, by + 0.3), feels = s => 0.24 * Math.sin(TAU * (0.28 * T - 0.9 * s)) * soft(s, 0.35, 0.9)
    // how far along it has come up to the glass, and how far down it sets out, so that its tip stays under the top
    const lie = (down, by) => { let x = 13, y = 0, far = 0, top = 0; for (let i = 0; i < STEPS; i++) { const a = angle(i / STEPS, down, by); x += Math.cos(a) * step; y += Math.sin(a) * step; far = Math.max(far, x); top = Math.max(top, -y) } return { far, top } }
    const half = (lo, hi, low) => { for (let n = 0; n < 18; n++) { const m = (lo + hi) / 2; if (low(m)) lo = m; else hi = m } return (lo + hi) / 2 }
    const reach = down => half(0.12, 1.7, by => lie(down, by).far < room), down = half(0.6, 1.75, d => lie(d, reach(d)).top > high), by = reach(down)
    const found = s => angle(s, down, by) + feels(s); if (lies.size > 400) lies.clear(); lies.set(key, found); return found
  }
  return {
    ...S, place,
    bend(i, s, t) {
      const b = S.bend(i, s, t); if (i !== arm) return b
      const R = k => UP[k][0] + UP[k][1] * s, w = ease(t - at, R('on'), R('up')) * (1 - ease(t - at, R('off'), R('down'))); if (w <= 0) return b
      const turn = Math.atan2(b.along[1], b.along[0]), now = turn < -TAU / 4 ? turn + TAU : turn, to = mix(now, way(t)(s), w), flat = mix(Math.hypot(b.along[0], b.along[1]), 0.985, w) * (1 - SWING * 4 * w * (1 - w))
      const along = unit([Math.cos(to) * flat, Math.sin(to) * flat, mix(b.along[2], Math.sqrt(1 - flat * flat), soft(w, 0, 0.5))]), glass = [-Math.sin(to), Math.cos(to), 0.75], under = b.under.map((x, k) => mix(x, glass[k], w))
      return { along, under: unit(add(under, along, -dot(under, along))) }
    },
  }
}

/**
 * It works a little to stay where it is, from the moment `at` on. A push: the arms open a bit, sweep down one after another, and that lifts
 * it. Treading water: each arm paddles a few times, at its own beat. Both are slight, and no two arms do them at once or equally much.
 */
const PUSH = 7.2, TREAD = 7.4
function working(S, at, kind) {
  const own = i => (i * 0.618) % 1, much = i => 0.7 + 0.5 * ((i * 0.38 + 0.2) % 1)
  const lifts = kind === 'push' ? T => 5 * ease(T, 0, 1.4) * (1 - ease(T, 1.3, 2.6)) - 23 * ease(T, 1.4, 3.2) * (1 - ease(T, 2.8, PUSH - 2)) : T => -8 * ease(T, 0.2, 2.4) * (1 - ease(T, 2.8, TREAD - 2))
  // (the arms are where the body was up to two seconds before, so it has to be done with that long before the end)
  // how far an arm is turned at a place along it: less than nothing up and out, more than that down
  const turns = kind === 'push'
    ? (T, i, s) => { const x = T - 0.7 * own(i) - 0.7 * s; return -0.42 * ease(x, 0, 1.7) * (1 - ease(x, 1.2, 2.9)) + 0.4 * ease(x, 1.2, 2.9) * (1 - ease(x, 2.7, 5.2)) }
    : (T, i, s) => 0.27 * Math.sin(TAU * (T / (2 + 0.5 * own(i + 3)) - own(i) - 0.4 * s)) * ease(T, 0, 2) * (1 - ease(T, TREAD - 2.4, TREAD))
  return {
    ...S, place: t => { const [x, y, z] = S.place(t); return [x, y + lifts(t - at), z] },
    bend(i, s, t) {
      const b = S.bend(i, s, t), by = turns(t - at, i, s) * much(i) * soft(s, 0, 0.25); if (!by) return b
      // out, to the side it is rooted on, but never so far that it comes to lie flat; or down
      const out = S.build(i, t).root.map(x => x / 13), along = unit(by < 0 ? add(b.along, out, -by * soft(b.along[1], 0.3, 1)) : add(b.along, [0, 1, 0], 1.3 * by))
      return { along, under: unit(add(b.under, along, -dot(b.under, along))) }
    },
  }
}

/** Where what it has caught goes, in the body's own frame: in under the legs, never up to the face; and how much farther from us than the end of the arm a thing is that it has hold of: that lies round it, and all the legs are before it as it comes in. */
const UNDER = [44, 66, -12]
/** The place in the body's own frame that is seen at `[x, y]` in the box (from its middle), `z` nearer to us than the body. */
function unseen(S, t, [x, y], z = 0) {
  const here = S.place(t), k = (LOOK.size * S.near(t)) / (1 - z / 1100), yaw = S.yaw(t), pitch = S.pitch(t), lean = S.lean(t)
  let a = (x - here[0]) / k, b = (y - here[1]) / k, c = z
  ;[a, b] = [a * Math.cos(lean) + b * Math.sin(lean), b * Math.cos(lean) - a * Math.sin(lean)]
  ;[b, c] = [b * Math.cos(pitch) + c * Math.sin(pitch), c * Math.cos(pitch) - b * Math.sin(pitch)]
  return [a * Math.cos(yaw) - c * Math.sin(yaw), b, c * Math.cos(yaw) + a * Math.sin(yaw)]
}
/**
 * How an arm lies so that it has hold of a place: which way it runs at every place along it, with the place GRIP of it right there, whatever the body does.
 * `how` tells by the moment where that is (`to`, in the body's own frame), which way it bows out (`bows`: 0: up, a quarter turn: toward us, less than
 * nothing: away from us), and how much it is folded as at an elbow rather than bent evenly (`folds`, 0 to 1); folded, it sets out at the angle LEADS, a little
 * down, whatever is needed for that: its elbow is never to come up beside the head. A small wave runs down it all the while.
 */
const GRIP = 0.88, LEADS = 0.62
function holding(S, i, how, grip = GRIP) {
  const known = new Map(), long = LONG * S.build(i, 0).long, N = Math.round(grip * STEPS)
  const lie = t => {
    const key = t.toFixed(4); let f = known.get(key); if (f) return f
    const { to, bows, folds, wave = 0.3 } = how(t), root = S.build(i, t).root, here = S.place(t), late = S.place(t - 2 * grip ** 1.3), drag = trails(S, i, t) * grip
    const want = [to[0] - (late[0] - here[0]) * drag - root[0], to[1] - (late[1] - here[1]) * drag * 0.6 - root[1], to[2] - root[2]]
    // it lies in a plane: `e` is ahead in that, `u` the side away from where it bows; `n` is square to it
    const e = unit([1, 0, 0.12 * Math.sign(root[2])]), u = unit(add([0, Math.cos(bows), -Math.sin(bows)], e, -dot([0, Math.cos(bows), -Math.sin(bows)], e))), n = cross(e, u)
    const turn = (s, [g, B, , c]) => g + B * (mix(s / grip, soft(s, c - 0.18, c + 0.18), folds) - 0.5) + wave * Math.sin(TAU * (0.34 * t - 0.8 * s) + 1.7 * i) * Math.sin((Math.PI * Math.min(s, grip)) / grip) + 1.5 * soft(s, grip - 0.02, grip + 0.18)
    const end = v => { let x = 0, y = 0; for (let j = 0; j < N; j++) { const a = turn(j / STEPS, v); x += Math.cos(a); y += Math.sin(a) } const h = long / STEPS / Math.sqrt(1 + v[2] * v[2]); return [x * h, y * h, N * v[2] * h] }
    const aim = [dot(want, e), dot(want, u), dot(want, n)], far = Math.hypot(aim[0], aim[1]), share = Math.min(0.95, far / (grip * long)), most = Math.min(1, (0.95 * grip * long) / (far || 1)); aim[0] *= most; aim[1] *= most
    // from about how it would lie, nearer and nearer, until it is there; each time by as little as will do, and rather by where its elbow is, the more it is folded
    let bend = 3; for (let q = 0; q < 20; q++) bend = clamp(bend - (Math.sin(bend) / bend - share) / ((Math.cos(bend) - Math.sin(bend) / bend) / bend), 0.05, 3.1)
    const B0 = mix(2 * bend, 2 * Math.acos(share), folds), w = [mix(1, 0.03, folds), mix(1, 0.4, folds), 1, 0.12 * folds]
    let v = [mix(Math.atan2(aim[1], aim[0]), LEADS + B0 / 2, folds), B0, 0, 0.44]
    for (let q = 0; q < 40; q++) {
      const at = end(v), miss = at.map((x, k) => aim[k] - x); if (Math.hypot(...miss) < 0.05) break
      const J = v.map((_, k) => { const x = [...v]; x[k] += 1e-4; return end(x).map((y, m) => (y - at[m]) / 1e-4) })
      const M = [0, 1, 2].map(a => [0, 1, 2].map(b => J.reduce((sum, c, k) => sum + w[k] * c[a] * c[b], a === b ? 1 : 0))), D = dot(M[0], cross(M[1], M[2]))
      const l = [dot(miss, cross(M[1], M[2])) / D, dot(M[0], cross(miss, M[2])) / D, dot(M[0], cross(M[1], miss)) / D], step = J.map((c, k) => w[k] * dot(c, l)), much = Math.min(1, 0.35 / Math.max(...step.map(Math.abs)))
      v = v.map((x, k) => x + step[k] * much)
    }
    f = s => { const a = turn(s, v); return unit(add(add(e.map(x => x * Math.cos(a)), u, Math.sin(a)), n, v[2])) }
    if (known.size > 40) known.clear(); known.set(key, f); return f
  }
  return (s, t) => lie(t)(s)
}
/**
 * How an arm lies with its end wound round a thing, as we see it: `how` tells as for `holding`, `to` being the middle of the thing; `round` how far the end has
 * closed on it (0 to 1). WINDS: from where on it does. `r`: how wide that small loop is; `way`: 1: over it and down, -1: under it and up.
 */
const WINDS = 0.78
function winding(S, i, how, r, way) {
  const known = new Map(), long = LONG * S.build(i, 0).long
  const lie = t => {
    const key = t.toFixed(4); let f = known.get(key); if (f) return f
    const h = how(t), beside = way * r * (1 - h.folds)
    // beside the thing, as it would run there on its way to the middle of it (once it folds, that no longer matters)
    // (an arm that points at us runs nowhere in the picture, so it always runs a little to where the feeding side is)
    const runs = a => Math.atan2(a[1] + LEANS * Math.sin(0.5), a[0] + LEANS * Math.cos(0.5))
    const put = g => holding(S, i, () => ({ ...h, to: [h.to[0] + beside * Math.sin(g), h.to[1] - beside * Math.cos(g), h.to[2]] }), WINDS)
    const laid = put(runs(holding(S, i, () => h, WINDS)(WINDS - 1e-6, t))), g = runs(laid(WINDS - 1e-6, t))
    // from there on it turns on round it, more and more as we see it from the side (`flat`), by as much as it has closed
    const last = laid(WINDS - 1e-6, t), side = [-Math.sin(g) * way, Math.cos(g) * way, 0]
    f = s => {
      if (s < WINDS) return laid(s, t)
      const q = s - WINDS, a = h.round * (long / r) * (q - 0.03 * (1 - Math.exp(-q / 0.03))), flat = 1 - h.round * (1 - Math.exp(-q / 0.05)), on = unit([last[0], last[1], last[2] * flat])
      return add(on.map(x => x * Math.cos(a)), side, Math.sin(a))
    }
    if (known.size > 40) known.clear(); known.set(key, f); return f
  }
  // every moment is worked out by itself, and they differ by a hair: so each is taken together with those just before and after it
  return (s, t) => unit([1, 4, 7, 8, 7, 4, 1].reduce((sum, w, k) => add(sum, lie(t + (k - 3) / 30)(s), w), [0, 0, 0]))
}
/** Where the place an arm has hold of goes once that is eaten: away from the mouth, ahead and down, as the arm unrolls. */
const comesLoose = (p, w) => [mix(p[0], 175, w), mix(p[1], 175, w), mix(p[2], 40, w)]
/**
 * What it eats: a fish or a crab, as an outline just large enough to tell which. It comes in from the side while the octopus lies hidden, the fish swimming, the crab
 * in little runs over the floor, and stays about `spot` (in the box, from its middle) until it is caught at `at`. `where`: at a moment, in the box, with how it is turned.
 */
const COMES_IN = 3.9
const PREY = {
  fish: { size: 1, where: (T, [x, y]) => { const e = ease(T, -COMES_IN - 0.6, 0.2), on = 1 - ease(T, 0.9, 1.5); return { x: x + 125 * (1 - e) + 5 * on * Math.sin(1.7 * T), y: y - 30 * (1 - e), tilt: 0, beat: 9 } } },
  crab: { size: 1, where: (T, [x, y]) => { const u = clamp((T + COMES_IN + 0.3) / COMES_IN), e = soft(u + 0.06 * Math.sin(TAU * 2 * u), -0.1, 1); return { x: x + 125 * (1 - e), y, tilt: 0, beat: 13 } } },
}
/** Whether a place in it, by how far that is to the side and down from its middle in pixels, belongs to it, and how bright it is there; `x`: how far its fins or legs are in their beat. The fish swims to the left. */
const LOOKS = {
  fish(a, b, x) { // a drop of a body, a thin waist, and a tail that beats
    const body = Math.max(0, 1 - Math.abs((a + 6) / 14) ** 2) ** 0.8 * 10, tail = (a - 5) / 12, v = b - 2.5 * tail * Math.sin(x - 1)
    return Math.abs(b) < body ? 1.3 : tail > 0 && tail < 1 && Math.abs(v) < 2.5 + 13 * tail && Math.abs(v) > (tail - 0.35) * 11 ? 1.3 : 0
  },
  crab(a, b, x) { // a broad low shell, two claws held up, and legs that run
    const A = Math.abs(a), s = Math.sign(a) || 1
    if ((A / 12) ** 2 + (b / 6.2) ** 2 < 1) return 1.3
    if (Math.hypot((A - 16) / 4.4, (b + 11.5) / 5.2) < 1) return 1.3
    if (A > 12 && A < 17.5 && b > -8 && b < 2.5) return 0.55
    for (let k = 0; k < 2; k++) { const f = (b - 2) / (10.5 - 2.5 * Math.max(0, Math.sin(x + 2.5 * k + (s > 0 ? 0 : 1.6)))); if (f > 0 && f < 1 && Math.abs(A - [6, 12.5][k] - 3 * f) < 1.6) return 1 }
    return 0
  },
}
/** The arms from the foremost one back, those toward us first of two alike. */
const foremost = (S, at) => Array.from({ length: 8 }, (_, i) => i).sort((a, b) => S.build(b, at).root[0] - S.build(a, at).root[0])
const lying = (b, to, w) => { const along = swing(b.along, to, w); return { along, under: unit(add(b.under, along, -dot(b.under, along))) } }

/**
 * A quick little lunge as it forages, from the moment `at` on, and then it eats: it darts a short way ahead, the legs in front thrown out over
 * what it has seen and those behind pushing off. The arm that is to get it winds its end round it, and with one pull brings it in under the legs, where it is
 * gone (`holds`: what it has caught); then they float loose, and are back at their search. LUNGE: in seconds, all of it.
 */
const LUNGE = 7.4
function lunging(S, at, hand, prey) {
  const own = i => (i * 0.618) % 1, goes = t => ease(t, 0.85, 2.25), x = t => -6 * ease(t, 0, 1.1) * (1 - goes(t)) + 38 * goes(t) * (1 - ease(t, 2.1, LUNGE - 2.1)), y = t => 9 * goes(t) * (1 - ease(t, 2, 4.6))
  const eats = t => bump(t, 3.15, 0.5) // the head goes down to meet it
  const pulls = t => ease(t - at, 1.7, 3.2), off = t => ease(t - at, 3.2, 5.6), round = t => ease(t - at, 0.7, 1.6) * (1 - ease(t - at, 2.3, 3.1))
  const own1 = {
    ...S, keeps: (i, t) => (i === hand ? ease(t - at, 0.8, 1.7) * (1 - off(t)) : 0), place: t => { const [a, b, z] = S.place(t); return [a + x(t - at), b + y(t - at) + 5 * eats(t - at), z] },
    lean: t => S.lean(t) + 0.11 * goes(t - at) * (1 - ease(t - at, 2, 4.6)), nod: t => S.nod(t) + 0.08 * bump(t - at, 1.7, 0.7) + 0.12 * eats(t - at),
  }
  const is = t => PREY[prey.kind].where(t - at, prey.spot), thing = t => { const e = pulls(t), q = is(t), [x, y, z] = unseen(own1, t, [q.x, q.y], 22); return [mix(x, UNDER[0], e), mix(y, UNDER[1], e) + 10 * Math.sin(Math.PI * e), mix(z, UNDER[2], e)] }
  // (it is there for its arm only from when it has come close: that never reaches out of the box for it)
  const holds = winding(own1, hand, t => { const e = pulls(t); return { round: round(t), to: comesLoose(thing(Math.max(t, at + 0.2)), off(t)), bows: mix(1, 0.45, e) + 0.35 * Math.sin(Math.PI * e), folds: e * (1 - off(t)) } }, 15, 1)
  return {
    ...own1, holds: t => ({ p: thing(t), ...is(t), kind: prey.kind, big: PREY[prey.kind].size * (t > at - COMES_IN - 0.6 ? 1 : 0) * (t - at < 2.75 ? 1 : 0), over: mix(300, -70, ease(t - at, 2.0, 2.35)) }),
    // what it has caught is felt all the way up
    glow: (i, s, t) => S.glow(i, s, t) + 0.8 * bump(t - at - 0.5 * s, 1.6, 0.5) + 0.6 * soft(S.build(i, t).root[0] / 13, 0.45, 0.65) * bump(t - at + 0.5 * s, 3.3, 0.5),
    bend(i, s, t) {
      const b = S.bend(i, s, t), root = S.build(i, t).root, X = root[0] / 13, Z = root[2] / 13, T = t - at - 0.14 * own(i), ahead = soft(X, 0.45, 0.65), behind = soft(-X, 0.1, 0.6) // (those in the middle go on with what they are at)
      if (i === hand) { const w = ease(T - 0.2 * s, -0.5, 0.95) * (1 - ease(T - 0.5 * (1 - s), 3.6, 6.2)); return w > 0 ? lying(b, holds(s, t), w) : b }
      const has = ease(T - 0.4 * s, 0.7, 2.1) * (1 - ease(T - 0.7 * (1 - s), 3.3, 6.2)) * ahead, push = 0.65 * ease(T - 0.4 * s, 0.7, 2) * (1 - ease(T - 0.6 * s, 1.5, 4)) * behind
      if (has + push <= 0) return b
      const lies = (h, g, w) => lying(b, unit([h[0] * Math.cos(g), Math.sin(g), h[2] * Math.cos(g)]), w)
      const h = unit(X || Z ? [X, 0, Z] : [1, 0, 0])
      if (has <= 0) return lies(h, 0.8 + 0.3 * own(i) + 0.25 * s * Math.sin(TAU * (0.4 * T - 0.6 * s)), push)
      // thrown out; closed over it; and loose again
      const thrown = mix(0.35 + 0.35 * own(i + 2), 0.75, s), shut = mix(0.3 + 0.3 * own(i + 2), 1.5, soft(s, 0.12, 0.95)), loose = mix(0.4, 1.4, soft(s, 0, 0.8))
      return lies(unit([1, 0, 0.55 * Z]), mix(mix(thrown, shut, ease(T - 0.3 * s, 1.6, 2.9)), loose, ease(T - 0.6 * (1 - s), 2.6, 4.4)), has)
    },
  }
}

/**
 * Something that won't come loose, from the moment `at` on: its two foremost arms float out to it, one over it and one from below, and close on it. It tugs, the
 * whole body going back with that and giving again, no two tugs alike; at the last one it comes free, and both arms sweep it in
 * under the web, where it is gone behind them. GRAB: in seconds.
 */
const GRAB = 11.6
/** When each tug is at its strongest, how long it lasts, and how far back it takes the body; FREE: when it comes loose. */
const TUGS = [[4.0, 0.55, 13], [5.35, 0.42, 9], [6.75, 0.62, 25]], FREE = 6.7
/** How wide the ends of the two arms wind round it: small, and one just inside the other. */
const LEANS = 0.6, LOOPS = [15, 18]
/** How long it takes to sweep it in, once it is loose. */
const SWEEP = 1.2
function grabbing(S, at, hands, prey) {
  const pull = T => TUGS.reduce((n, [m, w, far]) => n + far * bump(T, m, w), 0), eats = T => bump(T, FREE + SWEEP, 0.5)
  const brings = t => ease(t - at, FREE - 0.2, FREE + SWEEP + 0.5), off = t => ease(t - at, FREE + SWEEP - 0.1, FREE + SWEEP + 2.9)
  // their ends wind round it as they come to it, a little closer yet with every tug, and open as they sweep it in
  const closed = t => ease(t - at, 1.2, 3.4) * (1 - off(t)), round = t => closed(t) * (0.9 + 0.006 * pull(t - at)) * (1 - ease(t - at, FREE + 0.05, FREE + 0.85))
  const out = {
    ...S, keeps: (i, t) => (hands.includes(i) ? closed(t) : 0), place: t => { const [a, b, z] = S.place(t), T = t - at; return [a + 10 * ease(T, 0.4, 2.8) * (1 - ease(T, 3.2, 5)) - pull(T) * ease(T, 0, 3) - 12 * ease(T, 5.9, 7.2) * (1 - ease(T, 7, GRAB - 2.1)), b - 0.28 * pull(T) * ease(T, 0, 3) + 5 * eats(T), z] },
    lean: t => S.lean(t) - 0.006 * pull(t - at) * ease(t - at, 0, 3), nod: t => S.nod(t) + 0.1 * ease(t - at, 1, 3) * (1 - ease(t - at, 6, 8)) + 0.12 * eats(t - at),
  }
  // it holds on where it is, ahead, in the box; it gives a little with every tug (they have it later than one arm in a lunge would, so it comes in later, too)
  const is = t => PREY[prey.kind].where(t - at - 1.2, prey.spot)
  const thing = t => { const T = t - at, G = is(t), e = ease(T, FREE, FREE + SWEEP + 0.1), [x, y, z] = unseen(out, t, [G.x - 0.3 * pull(T) * (1 - e), G.y - 0.12 * pull(T) * (1 - e)], 22); return [mix(x, UNDER[0], e), mix(y, UNDER[1], e) + 8 * Math.sin(Math.PI * e), mix(z, UNDER[2], e)] }
  const holds = hands.map((i, k) => winding(out, i, t => ({ round: round(t), to: comesLoose(thing(Math.max(t, at + 1.4)), off(t)), bows: k ? mix(-1.75, -0.7, brings(t)) - 0.3 * Math.sin(Math.PI * brings(t)) : mix(0.8, 0.35, brings(t)) + 0.35 * Math.sin(Math.PI * brings(t)), folds: brings(t) * (1 - off(t)), wave: 0.34 }), LOOPS[k], k ? -1 : 1))
  return {
    ...out, holds: t => { const T = t - at, q = is(t); return { p: thing(t), ...q, tilt: q.tilt + 0.012 * pull(T) * Math.sin(9 * T) - 0.35 * ease(T, FREE, FREE + SWEEP), kind: prey.kind, big: PREY[prey.kind].size * (T > 0.6 - COMES_IN ? 1 : 0) * (T < FREE + SWEEP - 0.1 ? 1 : 0), over: mix(300, -70, ease(T, FREE + 0.1, FREE + 0.5)) } },
    glow: (i, s, t) => S.glow(i, s, t) + (hands.includes(i) ? 0.7 * closed(t) * soft(s, WINDS - 0.08, WINDS + 0.06) + 0.6 * bump(t - at + 0.6 * s, 3.4, 0.5) + 0.04 * pull(t - at - 0.3 * (1 - s)) : 0),
    bend(i, s, t) {
      const b = S.bend(i, s, t), T = t - at, k = hands.indexOf(i)
      if (k >= 0) { const w = ease(T - 0.7 * s - 0.35 * k, 0.1, 2.2) * (1 - ease(T - 0.6 * (1 - s) - 0.3 * k, FREE + SWEEP + 0.7, GRAB - 1)); return w > 0 ? lying(b, holds[k](s, t), w) : b }
      // the others brace themselves a little against it, each a moment after the one before
      const by = 0.012 * pull(T - 0.25 * ((i * 0.618) % 1) - 0.4 * s) * soft(s, 0, 0.3) * ease(T, 0, 3)
      return by > 1e-4 ? lying(b, unit(add(b.along, [0.7, 0.35, 0], by)), 1) : b
    },
  }
}

/**
 * The moment before it feeds: it hangs over what is there like a threat, a little nearer and lower, tipped forward, the web between its legs spread like a hood. All
 * its legs but those it hunts with lift off and open out, tips first, each at its own time and in its own way, and go on moving as they stand there; one goes on feeling
 * about ahead. That lasts till it strikes, when they come loose again. They stay out at its sides, in open bends: never over its head, and nowhere rolled up. SHAPES: how such a leg lies: the angle it sets out at (0: straight out, a quarter turn: down),
 * how far it winds round from there to its tip, upward, and how much of that is near its tip. POSES: which leg does which, from the hindmost to the foremost, by turns one on this
 * side of it and one on the far side; so it never stands there twice alike. (Those on this side, near its middle, stay low: they would be before its face.)
 */
const SHAPES = { rears: [1, -1.95, 1.5], lifts: [0.85, -1.6, 1.7], sweeps: [1.2, -1.8, 2.8], bows: [1, -0.45, 1.6], hangs: [1.35, -0.6, 2.2] }
const POSES = [
  ['bows', 'sweeps', 'hangs', 'lifts', 'sweeps', 'rears', 'lifts', 'rears'],
  ['sweeps', 'bows', 'sweeps', 'hangs', 'hangs', 'lifts', 'rears', 'sweeps'],
  ['hangs', 'bows', 'sweeps', 'hangs', 'bows', 'rears', 'sweeps', 'lifts'],
  ['bows', 'hangs', 'bows', 'sweeps', 'hangs', 'sweeps', 'rears', 'lifts'],
]
/** `strikes`: how long after `at` it does. First the body, and the leg it feels with; then, over whatever the hunt itself does with the others, `poised`. */
function looming(S, at, strikes, feeler) {
  const much = t => ease(t - at, 0.1, 3) * (1 - ease(t - at, strikes + 0.3, strikes + 3.2))
  return {
    ...S, place: t => { const [x, y, z] = S.place(t), m = much(t); return [x - 14 * m, y + 50 * m, z] }, near: t => S.near(t) * (1 + 0.06 * much(t)), lean: t => S.lean(t) + 0.13 * much(t), hood: t => 1 + 0.25 * much(t),
    bend(i, s, t) {
      const b = S.bend(i, s, t); if (i !== feeler) return b
      const w = ease(t - at - 0.5 * s, 0, 2) * (1 - ease(t - at, strikes + 2, strikes + 3.2)); if (w <= 0) return b
      const [x, , z] = S.build(i, t).root, wave = Math.sin(TAU * (0.42 * t - 0.75 * s)), tilt = mix(0.12, 1.15, soft(s, 0, 0.95)) + 0.34 * s ** 0.7 * wave
      const h = unit([1.3 * Math.max(x, 5) / 13, 0, 0.6 * z / 13 + 0.3 * s * Math.sin(TAU * (0.31 * t - 0.5 * s))])
      return lying(b, unit([h[0] * Math.cos(tilt), Math.sin(tilt), h[2] * Math.cos(tilt)]), w)
    },
  }
}
function poised(S, at, strikes, hands, pose) {
  const roots = Array.from({ length: 8 }, (_, i) => S.build(i, at).root), rank = roots.map(([x]) => roots.filter(o => o[0] < x).length), R = rng(31 * pose + 7)
  const legs = roots.map(([x, , z], i) => { const [from, winds, late] = SHAPES[POSES[pose % POSES.length][rank[i]]]; return { from: from + 0.24 * (R() - 0.5), winds: winds * (0.88 + 0.24 * R()), late, wait: 0.5 * R(), lets: 0.35 * R(), p: R(), pace: 0.22 + 0.12 * R(), h: unit([(1.25 * x) / 13 + 0.4 * Math.sign(x), 0, (0.4 * z) / 13]) } })
  return {
    // (they draw themselves together a little)
    ...S, build: (i, t) => { const b = S.build(i, t); return hands.includes(i) ? b : { ...b, long: b.long * (1 - 0.08 * ease(t - at, 0.3, 3.6) * (1 - ease(t - at, strikes + 0.3, strikes + 3.8))) } },
    bend(i, s, t) {
      const b = S.bend(i, s, t), a = legs[i], T = t - at; if (hands.includes(i)) return b
      const w = ease(T - a.wait - 0.9 * (1 - s), 0, 2.7) * (1 - ease(T - a.lets - 0.8 * s, strikes + 0.3, strikes + 3.2)); if (w <= 0) return b
      const g = a.from + a.winds * s ** a.late + (0.16 + 0.24 * s) * Math.sin(TAU * (a.pace * t - 0.6 * s + a.p)), along = rolled(b.along, a.h, g, w)
      // their suckers are outside, and turned a little to us
      const out = [-Math.sin(g) * a.h[0], Math.cos(g), 0.8 - Math.sin(g) * a.h[2]], under = add(b.under.map(x => x * (1 - w)), unit(out), w)
      return { along, under: unit(add(under, along, -dot(under, along))) }
    },
  }
}
/** What it does to feed, the threat and all, from the moment `at` on. Its foremost leg on our side gets it, so that nothing is before that and what it has caught; with two, the foremost of the others helps. pose: which of POSES; does: `lunge` or `grab`; prey: what it gets, and where (see PREY). READY: how long it stands there before that. */
const READY = { lunge: 4.2, grab: 1.8 }
function feeding(S, at, { pose = 0, does = 'lunge', prey } = {}) {
  const strikes = READY[does], first = foremost(S, at), one = first.find(i => S.build(i, at).root[2] > 0), hands = does === 'grab' ? [one, first.find(i => i !== one)] : [one]
  const L = looming(S, at, strikes + (does === 'grab' ? 4.4 : 0), one), hunt = does === 'grab' ? grabbing(L, at + strikes, hands, prey) : lunging(L, at + strikes, one, prey)
  return poised(hunt, at, strikes + (does === 'grab' ? 4.4 : 0), hands, pose)
}
/** It lies in wait first: melts into the background (see `hiding`), stays so for a moment, takes up its stance unseen, and is all there again just before it darts out of that. STALK: how long before it begins to. */
const STALK = 5
const stalking = (S, at, how) => hiding(feeding(S, at + STALK, how), at, { goes: [0.1, 1.3, 2], comes: [STALK + (how.does === 'grab' ? 1.7 : 2.4), 0.7, 0.5], fades: 0.6 })

/** How much an arm stays behind where the body went: one that holds something as it folds goes with the body. */
const trails = (S, i, t) => (S.drag ?? 0.8) * (1 - (S.keeps?.(i, t) ?? 0))
/** An arm's middle line at moment `t`, in the body's own frame, with how thick it is and which way its suckers face. */
export function arm(S, i, t) {
  const pts = [], here = S.place(t), { long, room, front, root } = S.build(i, t), ds = (LONG * long) / STEPS
  let p = root
  for (let k = 0; k <= STEPS; k++) {
    const s = k / STEPS, { along, under } = S.bend(i, s, t), late = S.place(t - 2 * s ** 1.3), drag = trails(S, i, t) * s
    pts.push({ s, p: [p[0] + (late[0] - here[0]) * drag, p[1] + (late[1] - here[1]) * drag * 0.6, p[2]], r: THICK * (1 - 0.82 * s ** 0.72) * mix(0.6, 1.1, soft(s, 0, 0.07)) * (1 - TAPER * soft(s, 0.55, 1)) + 0.9, under, along })
    p = add(p, along, ds)
  }
  // where the box has no room for all of it, it tilts toward us or away, and so looks shorter: it never lies down along the edge
  const size = LOOK.size * S.near(t), tall = H / 2 - room - here[1], wide = W / 2 - 24
  const over = pts.reduce((m, q) => { const x = q.p[0] * size; return m + Math.max(0, (q.p[1] * size) / tall) ** 12 + Math.max(0, x / (wide - here[0])) ** 12 + Math.max(0, -x / (wide + here[0])) ** 12 }, 0) ** (1 / 12) * 0.85
  const fits = 1 / (1 + over ** 10) ** 0.1
  if (fits < 1) for (const q of pts) { const f = mix(1, fits, soft(q.s, 0, 0.3)); q.p = [q.p[0] * f, q.p[1] * f, q.p[2] + front * Math.hypot(q.p[0], q.p[1]) * Math.sqrt(1 - f * f) * 0.35] }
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
  /** How bright the skin is at moment `time` (s) on arm `i` (-1: the head), about 0.2 to 1.2. */
  return (time, i, q, t) => {
    const u = time / seconds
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

/**
 * Camouflage: once it has been at rest for long, from the moment `at` on, for HIDE seconds and `stays` more. Its skin breaks up in blotches, the ends of its arms
 * first and its head last, until there are but a few faint specks of it adrift; then a bright ripple sets out from the head and runs down the arms,
 * and behind that it is there again. `seen`: how much there is to be seen of a place on it (as in `thoughts`: `q` along it, `a` round it).
 * goes: when it begins to, how much later at the head than at the arms' ends, and how much by chance; comes: the same of when it is back; melts, fades: how long a place takes to be gone, and to be back.
 */
const HIDE = 16
function hiding(S, at, { stays = 0, goes: [g0, g1, g2] = [0.4, 2.4, 3.4], comes: [c0, c1, c2] = [11.4 + stays, 2.3, 0.5], melts = 1.3, fades = 0.8 } = {}) {
  return { ...S, seen(t, i, q, a) {
    const T = t - at, far = (q + HEAD) / (1 + HEAD), x = q * (i < 0 ? 9 : 11) + 0.9 * Math.cos(a), y = 1.1 * Math.sin(a) + 3.7 * i + 20
    const goes = g0 + g1 * (1 - far) + g2 * noise(x, y, 5), comes = c0 + c1 * far + c2 * noise(x, y, 9) + 0.5 * c2 * ((Math.max(0, i) * 0.618) % 1)
    const gone = ease(T, goes, goes + melts) * (1 - ease(T, comes, comes + fades))
    // what is left of it then: a speck here and there, that comes and goes
    const left = 0.012 + 0.13 * soft(noise(x * 1.6 + 0.35 * T, y * 1.6 - 0.2 * T, 23), 0.6, 0.85)
    return mix(1, left, gone) + 0.75 * bump(T, comes + 0.56 * fades, 0.42 * fades)
  } }
}

/** Near the box's edge things bend away from it: nothing gets farther out than `most`, and it begins `from` before that. */
const wall = (v, most, from) => { const a = Math.abs(v) - most + from; return a <= 0 ? v : Math.sign(v) * (most - from + from * Math.tanh(a / from)) }

/** How it leans into where it is going. */
const leans = (S, t) => 0.3 * Math.tanh((S.place(t + 0.35)[0] - S.place(t - 0.35)[0]) / 27)

/** Everything there is to see at moment `t` of a round, or of what has been made of one, as triangles into a picture `w` by `h` that knows how far off each point is. */
export function draw(S, t, w, h, look) {
  const depth = new Float32Array(w * h).fill(-1e9), light = new Float32Array(w * h), whose = new Int8Array(w * h), sx = w / W, sy = h / H
  const size = look.size * S.near(t), here = S.place(t), bag = S.bag(t), ahead1 = -Math.cos(bag) / Math.cos(BAG + Math.PI)
  const lean = S.lean(t), yaw = S.yaw(t), pitch = S.pitch(t)
  const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cl = Math.cos(lean), sl = Math.sin(lean)
  const turn = ([x, y, z]) => { [x, z] = [x * cy + z * syw, z * cy - x * syw]; [y, z] = [y * cp - z * sp, y * sp + z * cp]; return [x * cl - y * sl, x * sl + y * cl, z] }
  const see = p => { const [x, y, z] = turn(p), k = size / (1 - z / 1100); return [(W / 2 + wall(here[0] + x * k, W / 2 - 14, 80)) * sx, (H / 2 + wall(here[1] + y * k, H / 2 - 12, 40)) * sy, z] }
  const L = unit([S.sun(t), -0.62, 0.62]) // (in a mirror the light comes from the other side: as it turns round, that swings over)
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

  const arms = Array.from({ length: 8 }, (_, i) => arm(S, i, t)), dark = S.light ? 0.1 : 1, lit = S.light ? (i, q, a, N) => S.light(t, i, q, a) * (0.26 + 0.5 * clamp(N[2]) ** 1.2 + 0.4 * Math.max(0, dot(N, L))) : () => 0, glow = (s, i) => (S.light ? 0 : S.glow(i, s, t))
  // the arms, and on their under sides two rows of suckers
  const seen = S.seen ? (i, q, a) => S.seen(t, i, q, a) : () => 1
  arms.forEach((pts, i) => {
    who = i + 1
    const rings = pts.map(q => { const side = unit(cross(q.along, q.under)); return Array.from({ length: 12 }, (_, j) => { const a = (j / 12) * TAU, n = add([0, 0, 0].map((_, k) => q.under[k] * Math.cos(a)), side, Math.sin(a)); return { v: see(add(q.p, n, q.r)), n: turn(n), a: q.s, b: a } }) }), long = LONG * S.build(i, t).long
    sheet(rings, (N, s, a) => seen(i, s, a) * (dark * shade(N, 0.12 + 0.2 * s, 0.8 + 0.35 * glow(s, i), 0.15) + lit(i, s, a, N)), true)
    let next = 0.1
    pts.forEach((q, j) => {
      while (j + 1 < pts.length && next < pts[j + 1].s && next < 0.58) {
        const f = (next - q.s) * STEPS, b = pts[j + 1], p = q.p.map((x, k) => mix(x, b.p[k], f)), r = mix(q.r, b.r, f), side = unit(cross(q.along, q.under)), big = r * 0.46 * (1 - 0.75 * soft(next, 0.4, 0.58)) // on the thin ends they would be smaller than a character, and only flicker
        for (const m of [-1, 1]) bead(add(add(p, q.under, r * 0.86), side, m * r * 0.62), big, seen(i, next, m) * (S.light ? 0.08 + 1.0 * S.light(t, i, next, 0) : 1.05 - 0.25 * next + 0.25 * glow(next, i)))
        next += Math.max(0.0105, (r * 1.35) / long)
      }
    })
  })
  const held = S.holds?.(t)
  if (held?.big > 0.05) {
    // (It is so small that its outline holds only where it lies well on the rows of characters: the fish's body on one of them and its tail on the two beside that, the crab's shell on one and its claws on that above.)
    // (at the size of all else here; it comes in over the edge of the box, so nothing keeps it off that)
    const [X, Y, Z] = turn(held.p), k = size / (1 - Z / 1100), x = (W / 2 + here[0] + X * k) * sx, row = h / ROWS, y0 = (H / 2 + here[1] + Y * k) / H * ROWS, y = (Math.floor(y0) + 0.5) * row, big = held.big, c = Math.cos(held.tilt), s = Math.sin(held.tilt), far = 22 * big, is = []
    who = 11
    for (let j = Math.max(0, Math.floor(y - far * sy)); j <= Math.min(h - 1, y + far * sy); j++) for (let i = Math.max(0, Math.floor(x - far * sx)); i <= Math.min(w - 1, x + far * sx); i++) {
      const a = (i + 0.5 - x) / sx / big, b = (j + 0.5 - y) / sy / big, lit = LOOKS[held.kind](a * c + b * s, b * c - a * s, held.beat * t), n = j * w + i
      if (lit > 0 && Z + held.over > depth[n]) { depth[n] = Z + held.over; whose[n] = who; light[n] = lit * 1.1; is.push(i, j) }
    }
    // dark water close about it, so that it stands out from the arms round it
    for (let k = 0; k < is.length; k += 2) for (let j = Math.max(0, is[k + 1] - 4); j <= Math.min(h - 1, is[k + 1] + 4); j++) for (let i = Math.max(0, is[k] - 3); i <= Math.min(w - 1, is[k] + 3); i++) { const n = j * w + i; if (whose[n] !== who && depth[n] > -1e8 && depth[n] < Z + held.over) light[n] = 0 }
  }
  function bead(p, r, tone) {
    const [x, y, z] = see(p), rx = r * sx * size, ry = r * sy * size
    for (let Y = Math.max(0, Math.floor(y - ry)); Y <= Math.min(h - 1, y + ry); Y++) for (let X = Math.max(0, Math.floor(x - rx)); X <= Math.min(w - 1, x + rx); X++) {
      const a = (X + 0.5 - x) / rx, b = (Y + 0.5 - y) / ry, q = a * a + b * b; if (q > 1) continue
      const c = Math.sqrt(1 - q), Z = z + r * c, i = Y * w + X; if (Z > depth[i]) { depth[i] = Z; whose[i] = who; light[i] = tone * (0.55 + 0.45 * Math.max(0, dot([a, b, c], L))) }
    }
  }
  // the web between them
  const n = 10, m = 16, reach = WEB * (S.hood?.(t) ?? 1)
  who = 9
  arms.forEach((A, i) => {
    const B = arms[(i + 1) % 8], P = []
    for (let r = 0; r <= m; r++) P.push(Array.from({ length: n + 1 }, (_, c) => {
      const v = c / n, sag = 4 * v * (1 - v), s = (r / m) * reach * (1 - 0.4 * sag), f = s * STEPS, k = Math.floor(f), g = f - k, at = Q => Q[k].p.map((x, e) => mix(x, Q[k + 1].p[e], g)), a = at(A), b = at(B)
      const p = a.map((x, e) => mix(x, b[e], v)), belly = 1 + 0.13 * sag * soft(s, 0, 0.25) * (0.4 + 0.6 * S.fold(i, s, t))
      return { p: [p[0] * belly, p[1] - 5 * sag * s, p[2] * belly], s: r / m, v }
    }))
    const g = P.map((row, r) => row.map((q, c) => { const d = (a, b) => add(P[a[0]][a[1]].p, P[b[0]][b[1]].p, -1), t = d([Math.min(m, r + 1), c], [Math.max(0, r - 1), c]), x = d([r, Math.min(n, c + 1)], [r, Math.max(0, c - 1)]); let N = turn(unit(cross(t, x))); if (N[2] < 0) N = N.map(e => -e); return { v: see(q.p), n: N, a: q.s, b: q.v } }))
    // thin skin: light comes through it, and folds run down it
    sheet(g, (N, s, v) => seen(v < 0.5 ? i : (i + 1) % 8, s * reach, 1) * ((0.12 + 0.3 * Math.abs(dot(N, L)) ** 1.2) * look.web * (1 + 0.3 * Math.sin(v * TAU * 2.5 + 5 * s)) * (1 - 0.25 * s) + 0.35 * soft(s, 0.88, 1) * look.web) * (S.light ? 0.15 + 1.25 * S.light(t, v < 0.5 ? i : (i + 1) % 8, s * reach, 1) : 1), false)
  })
  // the head: rings round a line that goes up from between the arms to the eyes, and from there bends over backward: the
  // body hangs behind the head like a bag. It squeezes as the arms close.
  // As it turns round it holds its head up a little, so that the body comes about behind it.
  const squeeze = S.open(t - 0.25), rings = [], M = 66, K = 72, back = look.back + S.nod(t) - lean * 0.4 * ahead1 - 0.55 * (1 - ahead1 * ahead1)
  const about = ([x, y, z]) => [-Math.cos(bag) * x + Math.sin(bag) * z, y, -Math.sin(bag) * x - Math.cos(bag) * z]
  // (as it swims off, its neck comes round to where the arms trail)
  const neck = S.neck?.(t) ?? 0
  const low = 52 + 40 * (S.broad(t) - 1) // (seen from the front, where it is broader, it sits lower between the arms)
  let p = add(about([Math.sin(neck) * low, Math.cos(neck) * low, 0]), [0, 0, 4])
  for (let i = 0; i <= M; i++) {
    const s = i / M, a = 0.12 + neck + (back - neck) * soft(s, 0.16, 0.62) // how far it leans back by here
    const dirn = about([-Math.sin(a), -Math.cos(a), 0]), X = about([Math.cos(a), -Math.sin(a), 0]), Z = about([0, 0, 1])
    const r = Math.sqrt(clamp(1 - clamp((s - 0.72) / 0.28) ** 2.4)) * (mix(27, 26, soft(s, 0, 0.3)) + (15 + 3 * squeeze) * soft(s, 0.42, 0.74)) * mix(1, S.broad(t), soft(s, 0.05, 0.3)) + 0.01
    rings.push({ p, X, Z, dirn, r, s }); p = add(p, dirn, look.head / M)
  }
  const off = (t, at) => ((((t - at + Math.PI) % TAU) + TAU) % TAU) - Math.PI
  // its eyes are two knobs that stand out from the sides of the head: how far a place is from the middle of one, in its widths
  const { at: EYE, wide, high } = look.knob, knob = (s, t, at) => Math.hypot((off(t, at) * 27) / wide, ((s - EYE) * look.head) / wide)
  const places = rings.map(q => Array.from({ length: K }, (_, j) => { const a = (j / K) * TAU, n = add(q.X.map(x => x * Math.cos(a)), q.Z, Math.sin(a)); return { a, n, p: add(q.p, n, q.r + high * look.eyes.reduce((m, at) => Math.max(m, Math.exp(-((knob(q.s, a, at) * 0.95) ** 4))), 0)) } }))
  const skin = rings.map((q, i) => {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(M, i + 1)], slope = (b.r - a.r) / (look.head * (b.s - a.s))
    return places[i].map(({ a: round, n, p }, j) => {
      let N = unit(add(n, q.dirn, -clamp(slope, -6, 6)))
      if (Math.abs(q.s - EYE) * look.head < 2.2 * wide) { // there, square to the skin as it really lies
        const x = unit(cross(add(places[i][(j + 1) % K].p, places[i][(j + K - 1) % K].p, -1), add(places[i + 1][j].p, places[i - 1][j].p, -1)))
        N = dot(x, n) < 0 ? x.map(e => -e) : x
      }
      return { v: see(p), n: turn(N), a: q.s, b: round }
    })
  })
  who = 10
  sheet(skin, (N, s, a) => {
    // its skin is mottled, more so toward the back
    let c = lit(-1, -HEAD * s, a, N) + dark * shade(N, 0.13, 1.1, 0.2) * (0.86 + 0.2 * Math.sin(9 * s + 4 * Math.cos(a) + 2 * Math.cos(3 * a)) * Math.sin(17 * s + 2 * Math.cos(2 * a)) * soft(s, 0.35, 0.55))
    // an eye on each side: a small smooth knob, much as bright as the head, in a dark socket. It is some seven characters by three in
    // the pane, too small for anything in it to be made out. As it thinks it is never quite dark, so that it can still be seen
    for (const at of look.eyes) {
      const d = knob(s, a, at)
      c = mix(c * (1 - 0.96 * bump(d, 1.65, 0.55)), 0.35 * c + (S.light ? 0.4 : 0.55), 1 - soft(d, 0.85, 1.1))
    }
    return c * seen(-1, -HEAD * s, a)
  }, true)
  return { depth, light, whose, lines: arms.map(pts => pts.map(q => see(q.p))) }
}

/** What there is to see at moment `t`, as how bright each character is, 0 to 12. */
function shades(S, t, cols, rows, look) {
  const SX = 4, SY = 8, w = cols * SX, h = rows * SY, { depth, light } = draw(S, t, w, h, look), out = new Float32Array(cols * rows), there = new Float32Array(cols * rows)
  const reach = [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2], [-5, 0], [5, 0], [0, -5], [0, 5]]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, z = depth[i]; if (z < -1e8) continue
    // what lies behind something else is dark along its edge, and dimmer the farther off it is
    let hid = 0; reach.forEach(([a, b], k) => { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && depth[Y * w + X] > z + 11) hid = Math.max(hid, k < 8 ? 0.85 : 0.5) })
    there[Math.floor(y / SY) * cols + Math.floor(x / SX)] += (1 - hid) / (SX * SY)
    out[Math.floor(y / SY) * cols + Math.floor(x / SX)] += (light[i] * (1 - hid) * mix(0.62, 1.1, soft(z, -100, 60))) / (SX * SY)
  }
  const dim = S.dim(t)
  return out.map((v, i) => { const b = 1 - Math.exp(-v * look.gain); return dim * (S.light ? Math.max(12 * mix(b, soft(b, 0.05, 0.85), 0.35), there[i] > 0.3 ? 1 : 0) : 12 * b) })
}
const text = (v, cols) => Array.from({ length: v.length / cols }, (_, r) => { let l = ''; for (let c = 0; c < cols; c++) { const x = v[r * cols + c]; l += RAMP[x < 0.55 ? 0 : Math.min(12, Math.round(x))] } return l.trimEnd() }).join('\n')
/** The picture at moment `t`, in characters. */
export const octopus = (S, t, cols = COLS, rows = ROWS, look = LOOK) => text(shades(S, t, cols, rows, look), cols)
export const LOOK = { size: 0.86, back: 1.95, head: 190, eyes: [rad(81), rad(-81)], knob: { at: 0.38, wide: 11, high: 14.5 }, web: 0.8, gain: 3.4 }

/**
 * How it is done: something has startled it. It lets out a burst of ink and is off behind that into the distance, body first, as an octopus
 * does it: its arms open, close and drive it on, trail after it as it glides, open once more, and with a second stroke it is gone into the cloud, which
 * closes over it. The cloud billows, and is drawn out into a murmuration, which goes
 * round for as long as it is wanted. In seconds: LEAVES, from the first of it until there is only the flock; FLOCK, once round.
 */
const LEAVES = 7.8, FLOCK = { seconds: 12, seed: 63, pace: 1, open: 1.1, size: 1.16, birds: 4200 }
/** The way out, plainly seen, from the lower right to the upper left. strokes: when each is at its strongest, how long that lasts, and how fast it makes it (as how much smaller it gets in a second); glides: how fast it still is in between; travels: how much sooner it gets across than it gets small; goes: where to, far off, from the middle; fades: from when until when it fades into the ink. */
const DASH = { strokes: [[1.25, 0.4, 0.4], [2.85, 0.38, 0.9]], glides: 0.12, travels: 1.75, goes: [-165, -150], fades: [3, 3.7] }
/** How wide its arms are open as it does, from moment to moment: they gather, close, trail, open again, and close. */
const PUMPS = [[0, 0.42], [0.6, 0.62], [1.65, 0.1], [1.75, 0.1], [2.45, 0.55], [3.2, 0.07]]
function swimsOff(S) {
  const AXIS = unit([0.72, 0.66, 0.3]) // which way its arms trail
  // how far it has gone at every moment: it gathers speed without a jolt, and never quite stops
  const speed = t => DASH.glides * ease(t, 0.3, 1.2) + DASH.strokes.reduce((n, [at, long, fast]) => n + fast * bump(t, at, long) * ease(t, 0.1, 0.9), 0) + 0.5 * ease(t, 2.8, 3.4)
  const table = [0]; for (let i = 1; i <= 1200; i++) table.push(table[i - 1] + speed((i - 0.5) / 100) / 100)
  const gone = t => { const x = clamp(t * 100, 0, 1199), i = Math.floor(x); return mix(table[i], table[i + 1], x - i) }, size = t => Math.exp(-gone(t))
  const wide = t => { let k = 0; while (k + 2 < PUMPS.length && t > PUMPS[k + 1][0]) k++; return mix(PUMPS[k][1], PUMPS[k + 1][1], soft(t, PUMPS[k][0], PUMPS[k + 1][0])) }
  const turned = v => { const c = cross([0, 1, 0], AXIS), k = AXIS[1]; return add(add(v.map(x => x * k), cross(c, v)), c, dot(c, v) / (1 + k)) } // from round the upright to round AXIS
  const w = t => ease(t, 0, 1.5)
  return {
    ...S, drag: 0.2, near: t => S.near(t) * size(t), dim: t => 1 - soft(t, ...DASH.fades),
    place: t => { const [x, y] = S.place(Math.min(t, 1) + 0.4 * Math.max(0, t - 1)), k = size(t) ** DASH.travels, [X, Y] = DASH.goes; return [X + (x - X) * k, Y + (y - Y) * k, 0] },
    lean: t => mix(S.lean(t), -0.24, w(t)), neck: t => 0.47 * w(t), nod: t => mix(S.nod(t), -0.9, w(t)), yaw: t => mix(S.yaw(t), 0.05, w(t)), open: t => mix(S.open(t), clamp(wide(t)), w(t)),
    bend(i, s, t) {
      const b = S.bend(i, s, t), e = ease(t - 0.4 * s - 0.12 * ((i * 0.618) % 1), 0, 1.5); if (e <= 0) return b
      const at = Math.atan2(S.build(i, t).root[2], S.build(i, t).root[0]), out = turned([Math.cos(at), 0, Math.sin(at)])
      const over = 1 - 1.15 * Math.max(0, -out[1]) // (the uppermost open less: none is to lie flat, which in characters is a straight line)
      const g = wide(t - 0.38 * s) * mix(0.75, 1.1, soft(s, 0, 0.35)) * over + 0.12 * s * Math.sin(TAU * (0.9 * t - 0.8 * s) + 2.1 * i), beside = cross(AXIS, out), r = 0.13 * s * Math.sin(TAU * (0.7 * t - 0.7 * s) + 1.3 * i)
      const to = unit(add(add(AXIS.map(x => x * Math.cos(g)), out, Math.sin(g)), beside, r)), inn = add(out.map(x => -x * Math.cos(g)), AXIS, Math.sin(g))
      const along = swing(b.along, to, e), under = b.under.map((x, k) => mix(x, inn[k], e))
      return { along, under: unit(add(under, along, -dot(under, along))) }
    },
  }
}
/** It is so scared that it hides at once: within its first second its skin takes the color of the water, as in `hiding`, only far quicker, and is not back. What darts off is hardly more than a ripple in that. */
const MELTS = { goes: [-0.35, 0.4, 0.3], melts: 0.55, comes: [99, 0, 0] }
/** The cloud of ink, as as many specks as the flock has birds, and how it becomes that. */
const INK = { from: 0.25, puffs: 28, lasts: 2.4, closes: [2.85, 3.5], out: 1.7, meets: 4, lifts: 3.2, turns: 3.1 }
function ink(S, flock) {
  const n = flock.places(0).length, R = rng(5), frames = Math.round(LEAVES * FPS), bell = () => (R() + R() + R()) / 1.5 - 1
  // it comes out in puffs, one close on another, each bursting out its own way, rolling, and swelling as it slows down; the later ones stay about where it is by then
  const puffs = Array.from({ length: INK.puffs }, (_, k) => { const u = k / (INK.puffs - 1), a = 0.5 + k * 2.4, v = mix(250, 150, u) * (0.45 + 0.55 * R()); return { at: INK.from + INK.lasts * u, vx: mix(-30, 70, u) + v * 1.0 * Math.cos(a), vy: mix(-30, 10, u) + v * 0.72 * Math.sin(a), r: 44 + 32 * R(), spin: (R() < 0.5 ? -1 : 1) * (1.9 + 1.8 * R()), tone: 0.65 + 0.7 * R() } })
  const specks = Array.from({ length: n }, () => { const a = R() * TAU, r = Math.sqrt(R()) * (1 + 0.25 * bell()); return { puff: Math.floor(R() * puffs.length), late: 0.3 * R(), a, r, far: R() < 0.12 ? 1.2 + 0.6 * R() : 1 } })
  const from = t => { const [x, y] = S.place(t), k = LOOK.size * S.near(t); return [W / 2 + x + 20 * k, H / 2 + y + 45 * k] }
  const inked = (q, t) => {
    const f = puffs[q.puff], born = f.at + q.late, age = Math.max(0, t - born), [x0, y0] = from(Math.min(t, born)), go = (1 - Math.exp(-INK.out * age)) / INK.out, grown = 3 + f.r * (1 - Math.exp(-1.9 * age)) * (1 + 0.1 * age) * q.far
    const a = q.a + f.spin * (1 - Math.exp(-0.8 * age)) * (1.5 - q.r)
    let x = x0 + f.vx * go + grown * q.r * Math.cos(a), y = y0 + f.vy * go + 0.8 * grown * q.r * Math.sin(a) - 5 * age
    const stir = 17 * soft(age, 0.1, 1.8); for (const [l, v, p] of [[37, 0.8, 0], [19, -1.1, 2], [12, 0.9, 4]]) { const X = x, Y = y; x += stir * Math.sin(Y / l + v * t + p); y += stir * 0.8 * Math.sin(X / l - v * t + 1.7 * p + 1) }
    return [x, y, soft(age, 0, 0.45) * f.tone * (0.06 + 1.5 * soft(noise(3.6 * q.r * Math.cos(q.a) + 7 * q.puff, 3.6 * q.r * Math.sin(q.a) + 3, 17), 0.42, 0.68))]
  }
  // each speck becomes the bird that is most nearly where it is, taken from left to right and from top to bottom
  const order = pts => { const by = pts.map((p, i) => [p[0], p[1], i]).sort((a, b) => a[0] - b[0]), rows = 48, out = []; for (let i = 0; i < n; i += Math.ceil(n / rows)) out.push(...by.slice(i, i + Math.ceil(n / rows)).sort((a, b) => a[1] - b[1])); return out.map(p => p[2]) }
  const bird = new Int32Array(n), here = specks.map(q => inked(q, INK.meets)), there = order(flock.places(Math.round((INK.meets + 1.3 - LEAVES) * FPS))); order(here).forEach((speck, k) => (bird[speck] = there[k]))
  const [mx, my] = here.reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n], [0, 0])
  // it is drawn out from one side, round the middle, as a flock lifts off
  const wait = here.map(([x, y]) => { const a = Math.atan2(y - my, x - mx) + 0.012 * Math.hypot(x - mx, y - my); return 1.2 * (0.5 - 0.5 * Math.cos(a - 0.6)) })
  const at = f => { const t = f / FPS, flown = flock.places(f - frames); return specks.map((q, i) => { const e = ease(t, INK.lifts + wait[i], INK.lifts + INK.turns + wait[i]), b = flown[bird[i]]; if (e >= 1) return [b[0], b[1], 1, 1]; const [x, y, w] = inked(q, t), dx = b[0] - x, dy = b[1] - y, bow = 0.3 * Math.sin(Math.PI * e); return [x + dx * e - dy * bow, y + dy * e + dx * bow, w, e] }) }
  const known = new Map(), kept = f => { let p = known.get(f); if (!p) { known.set(f, (p = at(f))); if (known.size > 16) known.delete(known.keys().next().value) } return p }
  return f => { const heavy = flock.heavy(f - frames), z = flock.places(f - frames); return flock.shades(SMOKE.map(([back, m]) => kept(f - back).map(([x, y, w, e], i) => [x, y, m * mix(0.44 * w, e > 0 ? heavy(z[bird[i]][2], bird[i]) : 0, e)]))).map(v => v * 1.08) }
}
/** The body in the ink: at first it swims in front of that, dark water close about it so that it stands out; as `shut` goes from 0 to 1 the ink closes over it. */
const over = (body, smoke, shut, cols) => body.map((v, i) => {
  let near = 0; for (const [d, w] of [[0, 1], [-1, 1], [1, 1], [-2, 1], [2, 1], [-3, 0.8], [3, 0.8], [-4, 0.5], [4, 0.5], [-cols, 1], [cols, 1], [-cols - 2, 0.8], [-cols + 2, 0.8], [cols - 2, 0.8], [cols + 2, 0.8], [-2 * cols, 0.5], [2 * cols, 0.5]]) near = Math.max(near, w * soft(body[i + d] ?? 0, 0.4, 3))
  return Math.max(smoke[i] * (1 - 0.95 * near * (1 - shut)), v * (1 - shut * soft(smoke[i], 0.5, 6)))
})
/** Its frames: those until there is only the flock, and then once round of that. */
export function leaves(cols = COLS, rows = ROWS) {
  const flock = murmuration({ ...FLOCK, fps: FPS, cols, rows }), S = hiding(swimsOff(later(SWIMS[0], 9)), 0, MELTS), cloud = ink(S, flock), once = Math.round(LEAVES * FPS)
  return {
    n: once + flock.N, once,
    frame(f) {
      if (f >= once) return flock.frame(f - once)
      const t = f / FPS, smoke = t > INK.from ? cloud(f) : null, body = S.dim(t) > 0 ? shades(S, t, cols, rows, LOOK) : null
      return text(!smoke ? body : !body ? smoke : over(body, smoke, soft(t, ...INK.closes), cols), cols)
    },
  }
}

/**
 * What it does now and then. from, at: the round it sets out from, and the second of it; to, into: the one it comes to, and the second
 * of that it would have begun on. A turn comes out in a mirror. (Where in its rounds they lie: where the body is about to go that way anyway,
 * and for a touch, where it is near the side.)
 */
const CLIPS = [
  { kind: 'link', from: 0, at: 14, to: 1, into: 4.8 },
  { kind: 'link', from: 1, at: 13, to: 2, into: 6 },
  { kind: 'link', from: 2, at: 1.5, to: 0, into: 12.5 },
  { kind: 'turn', from: 0, at: 8, to: 2, into: 4.4 },
  { kind: 'turn', from: 1, at: 11, to: 0, into: 12 },
  { kind: 'turn', from: 2, at: 16, to: 1, into: 1.9 },
  { kind: 'turn', from: 0, at: 17, to: 1, into: 18.5 },
  { kind: 'touch', from: 0, at: 1.3, arm: 1 },
  { kind: 'touch', from: 1, at: 12, arm: 2 },
  { kind: 'touch', from: 2, at: 8.7, arm: 3 },
  // round to face us, and from there on to one side or the other
  { kind: 'face', from: 0, at: 10, to: FRONT, into: 0.6 },
  { kind: 'face', from: 1, at: 3, to: FRONT, into: 7.6 },
  { kind: 'face', from: 2, at: 18, to: FRONT, into: 15 },
  { kind: 'link', from: FRONT, at: 1, to: 1, into: 5.7 },
  { kind: 'turn', from: FRONT, at: 6, to: 2, into: 3 },
  { kind: 'link', from: FRONT, at: 11, to: 0, into: 12.7 },
  { kind: 'turn', from: FRONT, at: 16, to: 1, into: 15.9 },
  // a little work with its arms to stay where it is
  { kind: 'push', from: 0, at: 4 },
  { kind: 'push', from: 0, at: 13 },
  { kind: 'push', from: 1, at: 7 },
  { kind: 'push', from: 1, at: 17 },
  { kind: 'push', from: 2, at: 4 },
  { kind: 'push', from: 2, at: 12 },
  { kind: 'tread', from: 0, at: 9 },
  { kind: 'tread', from: 1, at: 2 },
  { kind: 'tread', from: 2, at: 17 },
  { kind: 'tread', from: FRONT, at: 4 },
  // and once it has been at rest for long, it melts into the background for a while (only then: see HIDES in course.ts)
  // (for longer or shorter, by chance: only out of the round from which a turn leads off and another one soon back: what it goes on with is all there, see `wander` in course.ts)
  ...[5, 8.2, 11.4].map(s => ({ kind: 'hide', from: 0, at: 6, stays: s })),
]
/** The same of foraging: on to another spot, round to the other side, and now and then a hunt, always out of hiding: with one arm or, half as often, with two that tug. */
const HUNTS = [
  { kind: 'link', from: 0, at: 7, to: 1, into: 15 },
  { kind: 'link', from: 0, at: 16.5, to: 2, into: 1.9 },
  { kind: 'link', from: 1, at: 3.8, to: 2, into: 9 },
  { kind: 'link', from: 1, at: 9.4, to: 0, into: 1 },
  { kind: 'link', from: 2, at: 4.7, to: 0, into: 13 },
  { kind: 'link', from: 2, at: 15.1, to: 1, into: 5 },
  { kind: 'turn', from: 0, at: 9.2, to: 2, into: 1 },
  { kind: 'turn', from: 1, at: 7, to: 0, into: 14 },
  { kind: 'turn', from: 2, at: 9.4, to: 1, into: 11.1 },
  // (They set out where it moves the least. It always lies in wait for what it hunts, out of sight: what is sent next takes over just then, see `goOn` in register.tsx.)
  { kind: 'stalk', from: 0, at: 16, pose: 2, prey: { kind: 'fish', spot: [178, 30] } },
  { kind: 'stalk', from: 0, at: 7, pose: 1, prey: { kind: 'crab', spot: [172, 128] } },
  { kind: 'stalk', from: 1, at: 13.7, pose: 3, prey: { kind: 'crab', spot: [160, 134] } },
  { kind: 'stalk', from: 1, at: 9.4, pose: 1, prey: { kind: 'fish', spot: [172, 62] } },
  { kind: 'stalk', from: 2, at: 19.8, pose: 0, prey: { kind: 'fish', spot: [180, 6] } },
  { kind: 'stalk', from: 2, at: 4.8, pose: 2, prey: { kind: 'crab', spot: [178, 130] } },
  { kind: 'ambush', from: 0, at: 16, does: 'grab', pose: 3, prey: { kind: 'crab', spot: [168, 126] } },
  { kind: 'ambush', from: 0, at: 7, does: 'grab', pose: 0, prey: { kind: 'fish', spot: [180, 60] } },
  { kind: 'ambush', from: 1, at: 13.7, does: 'grab', pose: 2, prey: { kind: 'fish', spot: [174, 40] } },
  { kind: 'ambush', from: 1, at: 9.4, does: 'grab', pose: 1, prey: { kind: 'crab', spot: [164, 130] } },
  { kind: 'ambush', from: 2, at: 19.8, does: 'grab', pose: 0, prey: { kind: 'crab', spot: [172, 124] } },
  { kind: 'ambush', from: 2, at: 4.8, does: 'grab', pose: 2, prey: { kind: 'fish', spot: [180, 76] } },
]
const HUNTING = { stalk: stalking, ambush: stalking }
/** A clip as something to be drawn, from 0 on, how many frames it has, and the frame of the round it comes to that is next. */
export function clip({ kind, from, at, to = from, into = at, arm = 1, stays = 0, does = kind, ...how }, swims = SWIMS) {
  const feeds = does === 'grab' ? READY.grab + GRAB : READY.lunge + LUNGE
  const [sets, took] = kind === 'turn' && from !== FRONT ? [0.2, 5.4] : kind === 'link' && from !== FRONT ? [0.2, 3.2] : [0.2, 4.2]
  const alone = { touch: TOUCH, push: PUSH, tread: TREAD, stalk: STALK + feeds, ambush: STALK + feeds, hide: HIDE + stays }[kind], n = Math.round(FPS * (alone ?? took + settled + 0.45)), A = later(swims[from], at), B = later(kind === 'turn' ? mirrored(swims[to]) : swims[to], into)
  return { S: kind === 'touch' ? later(touching(swims[from], at, arm), at) : HUNTING[kind] ? later(HUNTING[kind](swims[from], at, { ...how, does: does === 'grab' ? 'grab' : 'lunge' }), at) : kind === 'hide' ? later(hiding(swims[from], at, { stays }), at) :
    alone ? later(working(swims[from], at, kind), at) : between(A, B, sets, took), n, from, at: Math.round(at * FPS), to, into: (Math.round(into * FPS) + n) % (swims[to].seconds * FPS), kind }
}

const LABELS = { idle: 'Idle', thinking: 'Thinking', talking: 'Writing', tool: 'Running', done: 'Done' }
/** How it thinks: swimming on just as it does when idle, frame for frame, with patterns of light all over its skin, others in each round. */
const THINKING = [3, 8, 21, 34]
/** How it writes: as a flock, which flies like no other avatar's (its seed is its own), broad and slow, as a shoal does. */
const WRITING = { seconds: 24, seed: 79, pace: 0.95, open: 1 }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(dir, { recursive: true })
  const range = n => Array.from({ length: n }, (_, f) => f), lit = (S, seed) => ({ ...S, light: thoughts(seed, S.seconds) })
  const film = (S, n, cols = COLS, rows = ROWS) => range(n).map(f => octopus(S, f / FPS, cols, rows))
  const flock = (o, cols, rows) => { const m = murmuration({ ...o, fps: FPS, cols, rows }); return range(m.N).map(f => m.frame(f)) }
  // the first frame to the full size of the grid, so that all states are placed alike
  const save = (file, frames, cols = COLS, rows = ROWS) => { writeFileSync(join(dir, `${file}.txt`), [frames[0].split('\n').concat(Array(rows).fill('')).slice(0, rows).map((l, r) => (r === rows - 1 ? l.padEnd(cols) : l)).join('\n'), ...frames.slice(1)].join('\f')); console.log(`${file}: ${frames.length} frames, ${Math.round(frames.reduce((n, f) => n + f.replace(/\s/g, '').length, 0) / frames.length)} characters each`) }
  const gone = leaves(), swims = { idle: SWIMS, thinking: SWIMS.map((S, k) => lit(S, THINKING[k])), tool: FORAGES }, clips = { idle: CLIPS, thinking: CLIPS, tool: HUNTS }
  // the rounds and then the clips, each in a file of its own; -48: where a whole loop has to fit in one drawing, smaller and shorter
  const bakes = {}
  for (const [name, all] of Object.entries(swims)) {
    all.forEach((S, k) => (bakes[`${name}-${COLS}${k ? `-${k + 1}` : ''}`] = file => save(file, film(S, S.seconds * FPS))))
    // (while it thinks it doesn't hide: should it set about that just then, it is all there again, and that is its round as it goes on anyway: see `courseOf` in register.tsx)
    clips[name].forEach((c, k) => name === 'thinking' && c.kind === 'hide' || (bakes[`${name}-${COLS}-${all.length + k + 1}`] = file => { const { S, n } = clip(c, all); save(file, film(S, n)) }))
  }
  bakes['idle-48'] = file => save(file, film(SHORT_SWIM, 180, 48, 20), 48, 20)
  bakes['thinking-48'] = file => save(file, film(lit(SHORT_SWIM, THINKING[0]), 180, 48, 20), 48, 20)
  bakes['tool-48'] = file => save(file, film(SHORT_FORAGE, 180, 48, 20), 48, 20)
  bakes[`talking-${COLS}`] = file => save(file, flock({ ...WRITING, birds: 3400 }, 72, 30), 72, 30)
  bakes['talking-48'] = file => save(file, flock({ ...WRITING, seconds: 5, birds: 1500 }, 48, 20), 48, 20)
  bakes[`done-${COLS}`] = file => save(file, range(gone.n).map(gone.frame))
  bakes['done-48'] = file => save(file, flock({ ...FLOCK, seconds: 5, birds: 1500 }, 48, 20), 48, 20)
  // which to bake, by name; and of those a share, such as 2/4, to bake them in several processes at once
  const [part, parts] = (process.argv.slice(2).find(a => /^\d+\/\d+$/.test(a)) ?? '1/1').split('/').map(Number), asked = process.argv.slice(2).filter(a => !a.includes('/'))
  Object.entries(bakes).filter(([file]) => !asked.length || asked.some(a => file === a || file.startsWith(`${a}-`))).filter((_, i) => i % parts === part - 1).forEach(([file, make]) => make(file))
  const flocks = o => murmuration({ ...o, fps: FPS, cols: 62, rows: 26 }).frame(60)
  const still = { idle: octopus(SWIMS[0], 1, 72, 30), thinking: octopus(swims.thinking[0], 1, 72, 30), talking: flocks(WRITING), tool: octopus(FORAGES[0], 1, 72, 30), done: flocks(FLOCK) }
  const course = name => ({ ...(name === 'tool' ? { quick: 0.7 } : {}), rounds: swims[name].length, clips: clips[name].map(c => { const { S, ...rest } = clip(c, swims[name]); return rest }) })
  const modes = Object.fromEntries(Object.entries(LABELS).map(([name, label]) => [name, {
    color: '#bdf7c8', label, ramp: RAMP.trim(), msPerFrame: 1000 / FPS,
    ...(name === 'done' ? { once: gone.once } : name === 'talking' ? { anywhere: true } : name === 'tool' ? { course: course(name) } : { near: [name === 'idle' ? 'thinking' : 'idle'], course: course(name) }),
    frames: [still[name] ?? still.idle],
    stream: { dir: 'ascii/octopus', sizes: [['48', 48]], count: (name === 'talking' || name === 'done' ? 5 : 6) * FPS },
  }]))
  writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: '#04110b', draw: COLS, modes }))
}
export { hiding, feeding, READY, POSES, foremost, FORAGES, HUNTS, lunging, grabbing, stalking, holding, UNDER, GRIP, SWIMS, SHORT_SWIM, CLIPS, later, mirrored, between, touching, swimsOff }
