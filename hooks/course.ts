// The course: how something swims about for as long as it likes without ever doing the same twice over.
//
// It is baked as a few `rounds`, each a loop unlike the others, and `clips`, short films that each set
// out from one frame of a round and come out in one of a round again (see CLIPS in tools/bake-octopus.mjs):
// from one round into another, a turn to go the other way or to face us, a feel of the tank's side, a
// little push or some treading of water. So at any moment the
// app has a loop, which goes round and round by itself if nothing more ever comes, and now and then the mod
// sends the next clip with the round it ends in: several of them at a time while it is busy, since only what
// is sent at once is on one clock (see `goOn` in register.tsx). Going the other way is all of it in a mirror.

export type Clip = {
  kind: 'link' | 'turn' | 'touch' | 'face' | 'push' | 'tread' | 'lunge' | 'grab' | 'stalk' | 'ambush' | 'hide'
  /** How many frames it has. */
  n: number
  /** The round it sets out from, and the frame of that it has first. */
  from: number
  at: number
  /** The round it comes out in, and the frame of that which comes next. */
  to: number
  into: number
}
export type Course = { rounds: number; clips: Clip[]; /** So much faster it is at first, as it lands (see `glided`). */ quick?: number }

/** A stretch of one film (a round, or a clip: see `shown`): `n` frames of it, from the frame `at` on, in a mirror or not. */
export type Part = { file: number; at: number; n: number; flip: boolean }
/** What is on: some parts, one after another, and then a round, from the frame `into` on, round and round. */
export type Leg = { parts: Part[]; round: number; flip: boolean; into: number }

/** How many frames it is before a leg comes to its round. */
export const lengthOf = (leg: Leg) => leg.parts.reduce((n, p) => n + p.n, 0)

const wrapped = (f: number, length: number) => ((f % length) + length) % length

/**
 * What a leg shows at `place`, counted in frames from its beginning: a frame of a round (`file`: which of them), or of a clip (which of those, counted on from
 * the rounds). A round is `length` frames long. Before a clip that it begins with comes the round that sets out from.
 */
export function shown(course: Course, leg: Leg, place: number, length: number): { file: number; frame: number; flip: boolean } {
  let left = place
  for (const { file, at, n, flip } of leg.parts) {
    if (left >= n) {
      left -= n
      continue
    }
    if (file < course.rounds) return { file, frame: wrapped(at + left, length), flip }
    const clip = course.clips[file - course.rounds]!
    return at + left < 0 ? { file: clip.from, frame: wrapped(clip.at + at + left, length), flip } : { file, frame: at + left, flip }
  }
  return { file: leg.round, frame: wrapped(leg.into + left, length), flip: leg.flip }
}

/** What a leg shows from the place `a` until `b`, as parts. */
export function between(leg: Leg, a: number, b: number, length: number): Part[] {
  const parts: Part[] = []
  let begins = 0
  for (const p of [...leg.parts, { file: leg.round, at: leg.into, n: Infinity, flip: leg.flip }]) {
    const from = Math.max(a, begins), to = Math.min(b, begins + p.n)
    if (to > from) parts.push({ ...p, at: p.n < Infinity ? p.at + from - begins : wrapped(p.at + from - begins, length), n: to - from })
    begins += p.n
  }
  return parts
}

/** A leg from its place `a` on. */
export function since(leg: Leg, a: number, length: number): Leg {
  const n = lengthOf(leg)
  return a >= n ? { ...leg, parts: [], into: wrapped(leg.into + a - n, length) } : { ...leg, parts: between(leg, a, n, length) }
}

/** A leg that goes on with a clip, once it has been on its round for `waits` frames more. A turn comes out the other way round. */
export function after(course: Course, leg: Leg, clip: number, waits = 0): Leg {
  const { kind, to, into, n } = course.clips[clip]!
  const round = waits > 0 ? [{ file: leg.round, at: leg.into, n: waits, flip: leg.flip }] : []
  return { parts: [...leg.parts, ...round, { file: course.rounds + clip, at: 0, n, flip: leg.flip }], round: to, flip: kind === 'turn' ? !leg.flip : leg.flip, into }
}

/** What it did last, and when (ms); `lunged`: when it was done with the last thing it hunted, in whatever way. */
export type Past = { turned: number; touched: number; worked: number; lunged: number; hid: number; last: number | null }

/** The same once it does a clip, from the moment `at` on, at so many ms a frame. */
export function did(course: Course, past: Past, clip: number, at: number, ms: number): Past {
  const { kind, n } = course.clips[clip]!
  const now: Past = { ...past, last: clip }
  if (kind === 'turn') now.turned = at
  if (kind === 'touch') now.touched = at
  if (kind === 'push' || kind === 'tread') now.worked = at
  if (kind === 'lunge' || kind === 'grab' || kind === 'stalk' || kind === 'ambush') now.lunged = at + n * ms
  if (kind === 'hide') now.hid = at
  return now
}

const S = 1000
/** How long it swims on before it does something else, from and to: at rest, and while it thinks, when it is livelier, and what it wears on its skin is to change more often. */
const STAYS = { rest: [10 * S, 32 * S], busy: [2 * S, 8 * S], facing: [9 * S, 20 * S] } as const
/** Whether a round is the one in which it faces us. */
export const faces = (course: Course, round: number) => course.clips.some(c => c.kind === 'face' && c.to === round)
/** How often it faces us as it is seen again: now and then, but mostly when it comes back from where it went when it was done. */
export const FACES = { any: 0.2, back: 0.75 } as const
/** Which round it is seen in first: any, facing us as often as `often` says (of 1). */
export function anyRound(course: Course, random: () => number, often: number = FACES.any) {
  const all = Array.from({ length: course.rounds }, (_, k) => k), about = random() < often
  const some = all.filter(k => faces(course, k) === about)
  const from = some.length ? some : all
  return from[Math.floor(random() * from.length)]!
}
/** Not before so long since the last turn, touch, or work with its arms (at rest, and while it thinks). */
const TURNS = 16 * S
const TOUCHES = 70 * S
const WORKS = { rest: 30 * S, busy: 11 * S } as const
/** Nor so soon after the last thing it hunted, as it forages. */
const HUNTS = 8 * S
/** How likely it is to go after something in each of its ways: a lunge with one arm; something it has to tug loose with two; most often, that lunge out of hiding (`stalk`), and seldom the two arms out of there (`ambush`). */
const WAYS = { lunge: 1.5, grab: 3.2, stalk: 9, ambush: 5 } as const
/** It hides once it has been at rest for so long, and then again now and then, not before so long since the last time. */
export const HIDES = { first: 210 * S, again: 300 * S } as const

/**
 * What comes next, and how long to wait for it at the least: by chance, but seldom the same as the last time, and nothing that it has only
 * just done. `calm`: at rest; only then does it feel the side, and it seldom works its arms. `long`: for how long it has been so: the longer,
 * the more it takes its time. `late`: how long after that wait the round comes to where a clip sets out: while it thinks, one that is soon is likelier.
 */
export function choose(course: Course, leg: Leg, past: Past, now: number, calm: boolean, long: number, random: () => number, late: (clip: Clip, wait: number) => number = () => 0): { clip: number; wait: number } | null {
  const [least, most] = faces(course, leg.round) ? STAYS.facing : calm ? STAYS.rest : STAYS.busy
  const wait = (least + (most - least) * random()) * (calm ? Math.min(2, 1 + long / (900 * S)) : 1)
  // at rest for long enough, or about to be: then it hides, as soon as the round comes to where it can
  const until = HIDES.first - long, hid = past.hid >= now - long
  if (calm && !hid && until < wait + 5 * S) {
    const soon = course.clips.map((c, i) => ({ c, i })).filter(({ c }) => c.kind === 'hide' && c.from === leg.round).map(x => ({ ...x, late: late(x.c, Math.max(0, until)) })).sort((a, b) => a.late - b.late)
    // (there may be some that differ only in how long it stays hidden: any of them)
    const any = soon.filter(x => x.late === soon[0]!.late)
    if (any.length) return { clip: any[Math.floor(random() * any.length)]!.i, wait: Math.max(0, until) }
  }
  const likely = course.clips.map((c, i) => {
    if (c.from !== leg.round) return 0
    if (c.kind === 'hide') return calm && hid && now - past.hid > HIDES.again ? 1.5 / course.clips.filter(d => d.kind === 'hide' && d.from === c.from).length : 0
    const again = (past.last === i ? 0.3 : 1) * (calm ? 1 : Math.exp(-late(c, wait) / (5 * S)))
    if (c.kind === 'touch') return calm && now - past.touched > TOUCHES ? 3 * again : 0
    if (c.kind === 'face') return (calm ? 3.6 : 0.9) * again
    if (c.kind === 'turn') return now - past.turned > TURNS ? (calm ? 3.8 : 2.6) * again : 0
    if (c.kind === 'push' || c.kind === 'tread') return now - past.worked > (calm ? WORKS.rest : WORKS.busy) ? (calm ? 1.7 : 1.6) * again : 0
    if (c.kind === 'lunge' || c.kind === 'grab' || c.kind === 'stalk' || c.kind === 'ambush') return now - past.lunged > HUNTS ? WAYS[c.kind] * again : 0
    return again
  })
  let left = random() * likely.reduce((a, b) => a + b, 0)
  const clip = likely.findIndex(l => l > 0 && (left -= l) <= 0)
  return clip < 0 ? null : { clip, wait }
}

// Out of a murmuration it comes as if in the middle of a stroke: at its own calm pace, after all that flew, it looked as if it
// stood still for a moment. So it is quick as it lands, and glides out into its pace.
/** Over how many frames it slows down to its own pace, and how many more than those it is on by then. */
export const GLIDE = 90
export const ahead = ({ quick = 2 }: Course) => Math.round((quick * GLIDE) / 3)
/** How far on its way it is, in frames, `k` frames after it lands (or before that). */
export const glided = (course: Course, k: number) => {
  const more = ahead(course)
  return Math.round(k < 0 ? (1 + (3 * more) / GLIDE) * k : k < GLIDE ? k + more * (1 - (1 - k / GLIDE) ** 3) : k + more)
}

/**
 * Out of a flock it has flown as, it comes in with the way that had, as if a wave had pushed it: `push` is how far that carries it, in
 * pixels, to the side and down. Most of that way it has behind it as it lands (`k`: 0), while it is still the flock that moves: so the one
 * hardly moves any more against the other as it takes over. It is carried a little farther, and drifts back while it glides.
 */
export const thrown = ([x, y]: readonly [number, number], k: number): [number, number] => {
  const t = (k + CARRIED) / GLIDE, much = 9.48 * (t < 0 ? (-15 * (1 - Math.exp((t * GLIDE) / 15))) / GLIDE : t < 1 ? t * (1 - t) ** 3 : 0)
  return [x * much, y * much]
}
const CARRIED = 12 // frames

/** How much the outline of a frame differs from that of another, in characters. */
function apart(a: string, b: string) {
  const p = a.split('\n'), q = b.split('\n')
  let n = 0
  for (let r = 0; r < Math.max(p.length, q.length); r++) {
    const x = p[r] ?? '', y = q[r] ?? ''
    for (let c = 0; c < Math.max(x.length, y.length); c++) if ((x[c] ?? ' ') === ' ' !== ((y[c] ?? ' ') === ' ')) n++
  }
  return n
}
/** A frame of a round to land on: of some taken by chance, the one about which it moves the most. */
export function lively(round: string[], random: () => number) {
  let best = 0, most = -1
  for (let k = 0; k < 8; k++) {
    const at = Math.floor(random() * round.length)
    const moved = apart(round[(at + round.length - 15) % round.length]!, round[(at + 30) % round.length]!)
    if (moved > most) [best, most] = [at, moved]
  }
  return best
}

/** Frames in a mirror, each on a grid `cols` wide. */
export const mirror = (frames: string[], cols: number) =>
  frames.map(f => f.split('\n').map(l => (l.trim() ? l.padEnd(cols).split('').reverse().join('').trimEnd() : l)).join('\n'))
