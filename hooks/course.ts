// The course: how something swims about for as long as it likes without ever doing the same twice over.
//
// It is baked as a few `rounds`, each a loop unlike the others, and `clips`, short films that each set
// out from one frame of a round and come out in one of a round again (see CLIPS in tools/bake-octopus.mjs):
// from one round into another, a turn to go the other way, a feel of the tank's side. So at any moment the
// app has a loop, which goes round and round by itself if nothing more ever comes, and now and then the mod
// sends the next clip with the round it ends in. Going the other way is all of it in a mirror.

export type Clip = {
  kind: 'link' | 'turn' | 'touch'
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
export type Past = { turned: number; touched: number; last: number | null }

const S = 1000
/** How long it swims on before it does something else, from and to: at rest, and while it thinks, when what it wears on its skin is to change more often. */
const STAYS = { rest: [16 * S, 55 * S], busy: [8 * S, 20 * S] } as const
/** A turn, and still more a touch, is for now and then: not before so long since the last. */
const TURNS = 45 * S
const TOUCHES = 150 * S

/**
 * What comes next, and how long to wait for it at the least: by chance, but seldom the same as the last time, and nothing that it has only
 * just done. `calm`: at rest; only then does it feel the side. `long`: for how long it has been so: the longer, the more it takes its time.
 */
export function choose(course: Course, leg: Leg, past: Past, now: number, calm: boolean, long: number, random: () => number): { clip: number; wait: number } | null {
  const likely = course.clips.map((c, i) => {
    if (c.from !== leg.round) return 0
    const again = past.last === i ? 0.3 : 1
    if (c.kind === 'touch') return calm && now - past.touched > TOUCHES ? 0.7 * again : 0
    if (c.kind === 'turn') return now - past.turned > TURNS ? 1.1 * again : 0
    return again
  })
  let left = random() * likely.reduce((a, b) => a + b, 0)
  const clip = likely.findIndex(l => l > 0 && (left -= l) <= 0)
  if (clip < 0) return null
  const [least, most] = calm ? STAYS.rest : STAYS.busy
  return { clip, wait: (least + (most - least) * random()) * (calm ? Math.min(4, 1 + long / (600 * S)) : 1) }
}

/** Frames in a mirror, each on a grid `cols` wide. */
export const mirror = (frames: string[], cols: number) =>
  frames.map(f => f.split('\n').map(l => (l.trim() ? l.padEnd(cols).split('').reverse().join('').trimEnd() : l)).join('\n'))
