// The course: how something swims about for as long as it likes without ever doing the same twice over.
//
// It is baked as a few `rounds`, each a loop unlike the others, and `clips`, short films that each set
// out from one frame of a round and come out in one of a round again (see CLIPS in tools/bake-octopus.mjs):
// from one round into another, a turn to go the other way or to face us, a feel of the tank's side, a
// little push or some treading of water. So at any moment the
// app has a loop, which goes round and round by itself if nothing more ever comes, and now and then the mod
// sends the next clip with the round it ends in. Going the other way is all of it in a mirror.

export type Clip = {
  kind: 'link' | 'turn' | 'touch' | 'face' | 'push' | 'tread'
  /** How many frames it has. */
  n: number
  /** The round it sets out from, and the frame of that it has first. */
  from: number
  at: number
  /** The round it comes out in, and the frame of that which comes next. */
  to: number
  into: number
}
export type Course = { rounds: number; clips: Clip[] }

/** What is on: a round, in a mirror or not, from the frame `into` on; and the clip that led there, if one did. */
export type Leg = { round: number; flip: boolean; into: number; clip: number | null }

/** Whether a leg's clip, and the round before that, are in a mirror: a turn comes out the other way round. */
export const flipBefore = (course: Course, leg: Leg) => (leg.clip !== null && course.clips[leg.clip]!.kind === 'turn' ? !leg.flip : leg.flip)

/**
 * What a leg shows at `place`, counted in frames from the beginning of its clip: a frame of the clip, or of a round. A round is
 * `length` frames long. Before the clip comes the round that it set out from.
 */
export function shown(course: Course, leg: Leg, place: number, length: number): { file: number; frame: number; flip: boolean } {
  const wrap = (f: number) => ((f % length) + length) % length
  if (leg.clip === null) return { file: leg.round, frame: wrap(leg.into + place), flip: leg.flip }
  const clip = course.clips[leg.clip]!
  if (place >= clip.n) return { file: leg.round, frame: wrap(leg.into + place - clip.n), flip: leg.flip }
  const flip = flipBefore(course, leg)
  return place < 0 ? { file: clip.from, frame: wrap(clip.at + place), flip } : { file: course.rounds + leg.clip, frame: place, flip }
}

/** The leg after a clip. */
export const after = (course: Course, leg: Leg, clip: number): Leg => {
  const { kind, to, into } = course.clips[clip]!
  return { round: to, flip: kind === 'turn' ? !leg.flip : leg.flip, into, clip }
}

/** What it did last, and when (ms). */
export type Past = { turned: number; touched: number; worked: number; last: number | null }

const S = 1000
/** How long it swims on before it does something else, from and to: at rest, and while it thinks, when it is livelier, and what it wears on its skin is to change more often. */
const STAYS = { rest: [10 * S, 32 * S], busy: [2 * S, 8 * S], facing: [3 * S, 9 * S] } as const
/** Whether a round is the one in which it faces us. */
export const faces = (course: Course, round: number) => course.clips.some(c => c.kind === 'face' && c.to === round)
/** Which round it is seen in first: any, but it seldom faces us. */
export function anyRound(course: Course, random: () => number) {
  const all = Array.from({ length: course.rounds }, (_, k) => k), about = random() < 0.1
  const some = all.filter(k => faces(course, k) === about)
  const from = some.length ? some : all
  return from[Math.floor(random() * from.length)]!
}
/** Not before so long since the last turn, touch, or work with its arms (at rest, and while it thinks). */
const TURNS = 16 * S
const TOUCHES = 70 * S
const WORKS = { rest: 30 * S, busy: 11 * S } as const

/**
 * What comes next, and how long to wait for it at the least: by chance, but seldom the same as the last time, and nothing that it has only
 * just done. `calm`: at rest; only then does it feel the side, and it seldom works its arms. `long`: for how long it has been so: the longer,
 * the more it takes its time. `late`: how long after that wait the round comes to where a clip sets out: while it thinks, one that is soon is likelier.
 */
export function choose(course: Course, leg: Leg, past: Past, now: number, calm: boolean, long: number, random: () => number, late: (clip: Clip, wait: number) => number = () => 0): { clip: number; wait: number } | null {
  const [least, most] = faces(course, leg.round) ? STAYS.facing : calm ? STAYS.rest : STAYS.busy
  const wait = (least + (most - least) * random()) * (calm ? Math.min(2, 1 + long / (900 * S)) : 1)
  const likely = course.clips.map((c, i) => {
    if (c.from !== leg.round) return 0
    const again = (past.last === i ? 0.3 : 1) * (calm ? 1 : Math.exp(-late(c, wait) / (5 * S)))
    if (c.kind === 'touch') return calm && now - past.touched > TOUCHES ? 3 * again : 0
    if (c.kind === 'face') return (calm ? 2 : 0.45) * again
    if (c.kind === 'turn') return now - past.turned > TURNS ? (calm ? 3.8 : 2.6) * again : 0
    if (c.kind === 'push' || c.kind === 'tread') return now - past.worked > (calm ? WORKS.rest : WORKS.busy) ? (calm ? 1.7 : 1.6) * again : 0
    return again
  })
  let left = random() * likely.reduce((a, b) => a + b, 0)
  const clip = likely.findIndex(l => l > 0 && (left -= l) <= 0)
  return clip < 0 ? null : { clip, wait }
}

/** Frames in a mirror, each on a grid `cols` wide. */
export const mirror = (frames: string[], cols: number) =>
  frames.map(f => f.split('\n').map(l => (l.trim() ? l.padEnd(cols).split('').reverse().join('').trimEnd() : l)).join('\n'))
