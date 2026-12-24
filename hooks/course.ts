// The course: how something swims about for as long as it likes without ever doing the same twice over.
//
// It is baked as a few `rounds`, each a loop unlike the others, and `clips`, short films that each set
// out from one frame of a round and come out in one of a round again (see CLIPS in tools/bake-octopus.mjs):
// from one round into another, a turn to go the other way or to face us, a feel of the tank's side, a
// little push or some treading of water. So at any moment the
// app has a loop, which goes round and round by itself if nothing more ever comes, and now and then the mod
// sends the next clip with the round it ends in: several of them at a time while it is busy, since only what
// is sent at once is on one clock (see `goOn` in register.tsx). At rest for long, it is sent a long swim of many
// things at once (see `wander`), that goes on by itself for as long as nothing else comes. Going the other way is
// all of it in a mirror.

export type Clip = {
  kind: 'link' | 'turn' | 'touch' | 'face' | 'push' | 'tread' | 'stalk' | 'ambush' | 'hide'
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
export type Leg = { parts: Part[]; round: number; flip: boolean; into: number; /** Of a long swim: it never comes to that round, but goes on from this place of it again, and so on for ever. */ again?: number }

/** How many frames it is before a leg comes to its round. */
export const lengthOf = (leg: Leg) => leg.parts.reduce((n, p) => n + p.n, 0)

const wrapped = (f: number, length: number) => ((f % length) + length) % length

/** A place of a leg, or, of one that goes on again and again, that of its first time through. */
const folded = (leg: Leg, place: number) => {
  const n = leg.again === undefined ? Infinity : lengthOf(leg)
  return place < n ? place : leg.again! + ((place - leg.again!) % (n - leg.again!))
}

/**
 * What a leg shows at `place`, counted in frames from its beginning: a frame of a round (`file`: which of them), or of a clip (which of those, counted on from
 * the rounds). A round is `length` frames long. Before a clip that it begins with comes the round that sets out from.
 */
export function shown(course: Course, leg: Leg, place: number, length: number): { file: number; frame: number; flip: boolean } {
  let left = folded(leg, place)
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

/** What a leg shows from the place `a` until `b`, as parts. (Of one that goes on again and again, both are of the same time through.) */
export function between(leg: Leg, a: number, b: number, length: number): Part[] {
  if (leg.again !== undefined && b > lengthOf(leg)) {
    const end = folded(leg, b - 1) + 1
    return between(leg, a + end - b, end, length)
  }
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

/** Where a long swim is at `place`, for something else to go on from there: only what it is just doing, and the round that this ends in; and the place in that. */
export function leaves(course: Course, leg: Leg, place: number): { leg: Leg; from: number } {
  let from = folded(leg, place)
  const part = leg.parts.find(p => from < p.n || ((from -= p.n), false))!
  const clip = course.clips[part.file - course.rounds]
  if (!clip) return { leg: { parts: [], round: part.file, flip: part.flip, into: part.at }, from }
  return { leg: { parts: [part], round: clip.to, flip: clip.kind === 'turn' ? !part.flip : part.flip, into: clip.into }, from }
}

/** A leg that goes on with a clip, once it has been on its round for `waits` frames more. A turn comes out the other way round. */
export function after(course: Course, leg: Leg, clip: number, waits = 0): Leg {
  const { kind, to, into, n } = course.clips[clip]!
  const round = waits > 0 ? [{ file: leg.round, at: leg.into, n: waits, flip: leg.flip }] : []
  return { parts: [...leg.parts, ...round, { file: course.rounds + clip, at: 0, n, flip: leg.flip }], round: to, flip: kind === 'turn' ? !leg.flip : leg.flip, into }
}

/**
 * A leg that begins with a clip, made to end just where that clip sets out: by the shortest way back there, over the clips that lead from round to round. So
 * it can go on again and again, and all that is sent of it is seen. Null if there is no way.
 */
export function closed(course: Course, leg: Leg, length: number): { leg: Leg; clips: number[] } | null {
  const begins = leg.parts[0]!, first = course.clips[begins.file - course.rounds]!
  const back = (at: Leg) => at.round === first.from && at.flip === begins.flip
  const some: { leg: Leg; clips: number[]; n: number }[] = [{ leg, clips: [], n: lengthOf(leg) }]
  const been = new Set<string>()
  for (;;) {
    some.sort((a, b) => a.n - b.n)
    const next = some.shift()
    if (!next) return null
    const { leg: at, clips, n } = next
    if (at.again !== undefined) return { leg: at, clips }
    if (back(at)) {
      const n2 = wrapped(first.at - at.into, length)
      some.push({ leg: { round: at.round, flip: at.flip, into: first.at, again: 0, parts: n2 ? [...at.parts, { file: at.round, at: at.into, n: n2, flip: at.flip }] : at.parts }, clips, n: n + n2 })
    }
    course.clips.forEach((c, i) => {
      if (c.from !== at.round || (c.kind !== 'link' && c.kind !== 'turn' && c.kind !== 'face') || clips.length > 3) return
      const goes = after(course, at, i, wrapped(c.at - at.into, length)), id = `${i}/${at.flip}`
      if (been.has(id)) return
      been.add(id)
      some.push({ leg: goes, clips: [...clips, i], n: lengthOf(goes) })
    })
  }
}

/**
 * A leg that ends in a hunt so that it can go on from there: with that same hunt, again and again, from the round it comes out in. Something new takes over in the first of them
 * (see `LURKS`), so that is hardly ever seen; and the way back to where all of it began, half as much again to send, is spared. Null if it doesn't end in one, or that leads elsewhere.
 */
export function huntsAgain(course: Course, leg: Leg, length: number): { leg: Leg } | null {
  const last = leg.parts.at(-1)!, clip = course.clips[last.file - course.rounds]
  if (!clip || !isHunt(clip.kind) || clip.to !== clip.from) return null
  const n = wrapped(clip.at - leg.into, length), again = lengthOf(leg) - last.n
  return { leg: { ...leg, into: clip.at, parts: n ? [...leg.parts, { file: leg.round, at: leg.into, n, flip: leg.flip }] : leg.parts, again } }
}

/** How many different pictures there are in some parts. */
export function pictures({ parts }: Leg, course: Course, length: number) {
  const seen = new Set<number>()
  let n = 0
  for (const p of parts) {
    const still = course.clips[p.file - course.rounds]?.kind === 'hide' ? Math.max(0, p.n - HIDDEN_FROM - HIDDEN_TO) : 0
    if (p.file >= course.rounds) n += seen.has(-1 - p.file * 2 - (p.flip ? 1 : 0)) ? 0 : p.n - Math.floor((still * 2) / 3)
    if (p.file >= course.rounds) seen.add(-1 - p.file * 2 - (p.flip ? 1 : 0))
    else for (let k = p.at; k < p.at + p.n; k++) seen.add((p.file * 2 + (p.flip ? 1 : 0)) * length + (k % length))
  }
  return n + [...seen].filter(k => k >= 0).length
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
  if (isHunt(kind)) now.lunged = at + n * ms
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
/** How keen it is to, at rest, against all else that it may do. */
const TOUCHY = 5.5
const WORKS = { rest: 30 * S, busy: 11 * S } as const
/** Nor so soon after the last thing it hunted, as it forages. */
const HUNTS = 8 * S
/**
 * How much of its hunting is done in each of its ways, always out of hiding: with one arm (`stalk`), or with two (`ambush`), for something that it has to tug loose;
 * that half as often.
 */
export const WAYS = { stalk: 2 / 3, ambush: 1 / 3 } as const
export const isHunt = (kind: Clip['kind']): kind is keyof typeof WAYS => kind in WAYS
/** How keen it is on that, against all else that it may do. */
const HUNGRY = 24
/** It hides once it has been at rest for so long, and then again so long after the last time, for as long as it rests. */
export const HIDES = { first: 210 * S, again: 200 * S } as const
/** In how long it is to hide, when it has been at rest for `long`. */
const hidesIn = (past: Past, now: number, long: number) => (past.hid >= now - long ? past.hid + HIDES.again - now : HIDES.first - long)

/**
 * What comes next, and how long to wait for it at the least: by chance, but seldom the same as the last time, and nothing that it has only
 * just done. `calm`: at rest; only then does it feel the side, and it seldom works its arms. `long`: for how long it has been so. `first`: it comes right after something new takes over, which may show as a skip, and it sets out to touch where it is quick: so not then. `late`: how long after that wait the round comes to where a clip sets out: while it thinks, one that is soon is likelier.
 */
export function choose(course: Course, leg: Leg, past: Past, now: number, calm: boolean, long: number, random: () => number, late: (clip: Clip, wait: number) => number = () => 0, first = false): { clip: number; wait: number } | null {
  const [least, most] = faces(course, leg.round) ? STAYS.facing : calm ? STAYS.rest : STAYS.busy
  const wait = least + (most - least) * random()
  // at rest for long enough, or about to be: then it hides, as soon as the round comes to where it can
  const until = hidesIn(past, now, long)
  if (calm && until < wait + 5 * S) {
    const soon = course.clips.map((c, i) => ({ c, i })).filter(({ c }) => c.kind === 'hide' && c.from === leg.round).map(x => ({ ...x, late: late(x.c, Math.max(0, until)) })).sort((a, b) => a.late - b.late)
    // (there may be some that differ only in how long it stays hidden: any of them)
    const any = soon.filter(x => x.late === soon[0]!.late)
    if (any.length) return { clip: any[Math.floor(random() * any.length)]!.i, wait: Math.max(0, until) }
    // not from here: then it is off to where it can
    const ways = course.clips.flatMap((c, i) => (c.from === leg.round && course.clips.some(d => d.kind === 'hide' && d.from === c.to) ? [i] : []))
    if (ways.length) return { clip: ways[Math.floor(random() * ways.length)]!, wait: Math.min(wait, Math.max(0, until)) }
  }
  const eager = (c: Clip, i: number) => (past.last === i ? 0.3 : 1) * (calm ? 1 : Math.exp(-late(c, wait) / (5 * S)))
  /** Of its ways to hunt each has its share, however many clips there are of it here, and however long until one of them. */
  const share = (c: Clip, i: number, way: keyof typeof WAYS) => (WAYS[way] * eager(c, i)) / course.clips.reduce((n, d, k) => (d.kind === way && d.from === c.from ? n + eager(d, k) : n), 0)
  const likely = course.clips.map((c, i) => {
    if (c.from !== leg.round) return 0
    if (c.kind === 'hide') return 0 // (in its own time: see above)
    const again = eager(c, i)
    if (c.kind === 'touch') return calm && !first && now - past.touched > TOUCHES ? TOUCHY * again : 0
    if (c.kind === 'face') return (calm ? 3.6 : 2.6) * again
    if (c.kind === 'turn') return now - past.turned > TURNS ? (calm ? 5.5 : 2.6) * again : 0
    if (c.kind === 'push' || c.kind === 'tread') return now - past.worked > (calm ? WORKS.rest : WORKS.busy) ? (calm ? 1.7 : 1.6) * again : 0
    if (isHunt(c.kind)) return now - past.lunged > HUNTS ? HUNGRY * share(c, i, c.kind) : 0
    return again
  })
  let left = random() * likely.reduce((a, b) => a + b, 0)
  const clip = likely.findIndex(l => l > 0 && (left -= l) <= 0)
  return clip < 0 ? null : { clip, wait }
}

/** So many times it hides in a long swim until that begins again: some nine minutes; in one in which it faces us, half of that. */
const HIDDEN = { side: 2, about: 1 } as const

/**
 * A long swim, to go on with once it has come out of hiding (`leg`: the round it is on then), in `n` frames of a round: from there it feels the side, goes
 * off the other way and comes back, and hides, each a few times, in no order and after waits that are never the same; and it ends as it comes out
 * of hiding once more, just where it began. So it can go on for ever by itself: the mod sends nothing more, and may be asleep, as it is in the
 * cloud some minutes after the last word.
 *
 * Whatever it does again is the same film again, which costs next to nothing; so of each kind there is but one, taken by chance, and as few in all as will
 * do (the app has it all at once). `about`: it goes off by way of facing us, and doesn't feel the side in this one. `clips`: which clip begins at which place of it.
 */
export function wander(course: Course, hide: number, { round, into, flip }: Leg, length: number, ms: number, random: () => number, about = false): { leg: Leg; clips: { clip: number; at: number }[] } {
  const any = <T,>(of: T[]): T | undefined => of[Math.floor(random() * of.length)]
  const index = (kinds: Clip['kind'][], from: number) => course.clips.flatMap((c, i) => (kinds.includes(c.kind) && c.from === from ? [i] : []))
  /** The ways off and back again, the way round it was. */
  const trips: number[][] = []
  const go = (at: number, way: number[]) => {
    const turns = way.filter(i => course.clips[i]!.kind === 'turn').length
    if (turns === 2 && at === round) trips.push(way)
    if (turns < 2 && way.length < 3) for (const i of index(['turn', 'face'], at)) go(course.clips[i]!.to, [...way, i])
  }
  go(round, [])
  const shows = (way: number[]) => way.some(i => faces(course, course.clips[i]!.to))
  if (!trips.some(shows)) about = false
  const those = trips.filter(way => shows(way) === about)
  const hides = Array.from({ length: HIDDEN[about ? 'about' : 'side'] }, () => HIDES.again + 60 * S * random())
  const { leg, clips } = roams(course, hide, { parts: [], round, into, flip }, { trip: any(those.length ? those : trips), touch: any(about ? [] : index(['touch'], round)) }, hides, length, ms, random)
  return { leg: { ...leg, again: 0 }, clips }
}

/** What it does from its round, over and over: goes off over some clips and comes back; feels the side; a little work with its arms. */
type Ways = { trip?: number[]; touch?: number; work?: number; /** Whether it takes its time where it faces us. */ stays?: boolean }

/** Some of its `ways` one after another by chance, until it hides, and so on: after so many ms each time (`hides`). It begins and ends on the round where it can hide. */
function roams(course: Course, hide: number, leg: Leg, { trip, touch, work, stays }: Ways, hides: number[], length: number, ms: number, random: () => number): { leg: Leg; clips: { clip: number; at: number }[] } {
  let n = 0, last: 'trip' | 'touch' | 'work' | null = null, touched = -Infinity
  const clips: { clip: number; at: number }[] = []
  /** Goes on with a clip, once it has been on its round for so long at the least. */
  const then = (clip: number, wait: number) => {
    const waits = Math.round(wait / ms), at = waits + wrapped(course.clips[clip]!.at - leg.into - waits, length)
    leg = after(course, leg, clip, at)
    clips.push({ clip, at: n + at })
    n += at + course.clips[clip]!.n
  }
  const some = ([least, most]: readonly [number, number]) => least + (most - least) * random()
  for (const soon of hides) {
    const began = n, until = n + soon / ms
    for (;;) {
      const wait = some(STAYS.rest)
      const goes: number = trip ? (last === 'trip' ? 1.6 : 3) : 0
      // (once at the least each time between two hidings)
      const feels: number = touch === undefined || (n - touched) * ms < TOUCHES ? 0 : last === 'trip' && touched < began ? 100 : 4
      const works: number = work === undefined || last === 'work' ? 0 : 1.5
      if (n + wait / ms >= until || !(goes + feels + works)) break
      const by = random() * (goes + feels + works)
      last = by < goes ? 'trip' : by < goes + feels ? 'touch' : 'work'
      // (away from its round only until the next clip there: that is all there is of the others)
      if (last === 'trip') trip!.forEach((i, j) => then(i, !j ? wait : stays && faces(course, leg.round) ? some(STAYS.facing) : 5 * S))
      else then(last === 'touch' ? touch! : work!, wait)
      if (last === 'touch') touched = n
    }
    then(hide, Math.max(STAYS.rest[0], (until - n) * ms))
  }
  return { leg, clips }
}

/** So many different pictures there may be in all that it lands with: some 40 drawings, and most often 30 to 35. */
export const LANDS = 1980

/**
 * All of a rest, for it to land with (`leg`: the round it lands on, and where): it swims about, hides when that is due, and goes on from there again and
 * again. So from the moment it has landed until it hides, nothing has to take over from anything else, which would be some pictures early or
 * late, and show, however calm the moment. (While it hides it doesn't: then a long swim takes over, see `goFar` in register.tsx.) What it does is
 * another choice of things each time: with all of them in one it would be too much. `n`: how many different pictures it has. Null where there is nothing to hide in.
 */
export function resting(course: Course, leg: Leg, length: number, ms: number, random: () => number, tries = TRIES): { leg: Leg; clips: { clip: number; at: number }[]; n: number } | null {
  const any = <T,>(of: T[]): T | undefined => of[Math.floor(random() * of.length)]
  const some = (from: number, to: number, ...kinds: Clip['kind'][]) => course.clips.flatMap((c, i) => (c.from === from && c.to === to && kinds.includes(c.kind) ? [i] : []))
  const rounds = Array.from({ length: course.rounds }, (_, k) => k)
  let least: { leg: Leg; clips: { clip: number; at: number }[]; n: number } | null = null
  for (let k = 0; k < tries; k++) {
    const hide = any(rounds.flatMap(r => some(r, r, 'hide')))
    if (hide === undefined) return null
    const { from, into } = course.clips[hide]!, clips: { clip: number; at: number }[] = []
    let on = leg
    if (on.round !== from) {
      // straight there, or now and then by way of another
      const way = any([[], [], [], ...rounds.filter(r => r !== from && r !== on.round).map(r => [r])].map(by => [on.round, ...by, from]).flatMap(by => {
        const legs = by.slice(1).map((to, i) => some(by[i]!, to, 'link', 'turn', 'face'))
        return legs.every(l => l.length) ? [legs.map(l => any(l)!)] : []
      }))
      if (!way) return null
      way.forEach((clip, i) => {
        // (where it faces us, it has landed as long before that as it is to stay: see `goesFrom`)
        const [a, b] = i ? STAYS.busy : STAYS.rest, waits = Math.round((faces(course, on.round) ? STAYS.facing[0] : a + (b - a) * random()) / ms)
        on = after(course, on, clip, waits + wrapped(course.clips[clip]!.at - on.into - waits, length))
        clips.push({ clip, at: lengthOf(on) - course.clips[clip]!.n })
      })
    }
    // (what goes on again and again begins where it comes out of hiding, to end there as well)
    const waits = wrapped(into - on.into, length)
    if (waits) on = { ...on, parts: [...on.parts, { file: from, at: on.into, n: waits, flip: on.flip }], into }
    const n = lengthOf(on)
    // off to another round and back: the other way round for a while, or facing us
    const trips = rounds.flatMap(r => (r === from ? [] : some(from, r, 'turn', 'face').flatMap(i => some(r, from, 'turn', 'link').map(j => [i, j]))))
      .filter(way => way.filter(i => course.clips[i]!.kind === 'turn').length % 2 === 0)
    const about = trips.filter(([i]) => faces(course, course.clips[i!]!.to)), side = trips.filter(way => !about.includes(way))
    const ways: Ways = { trip: random() < GOES ? any(random() < 0.5 ? about : side) : undefined, stays: true }
    if (!ways.trip || random() < 0.5) ways.touch = any(some(from, from, 'touch'))
    if (random() < 0.5) ways.work = any(some(from, from, 'push', 'tread'))
    const all = roams(course, hide, { ...on, parts: [] }, ways, [HIDES.first + 40 * S * random() - n * ms], length, ms, random)
    const whole = { leg: { ...all.leg, parts: [...on.parts, ...all.leg.parts], again: n }, clips: [...clips, ...all.clips.map(c => ({ ...c, at: c.at + n }))] }
    const much = pictures(whole.leg, course, length)
    if (!least || much < least.n) least = { ...whole, n: much }
    if (much <= LANDS) break
  }
  return least
}
/**
 * What it lands with while it is busy (`leg`: what it lands on, or is still at; `done`: what it has done before that): the whole of what comes next as well (see `stretch`), all in
 * one, and that again and again. So nothing has to take over from anything soon after it has landed. `at`: when it lands.
 */
export function whole(course: Course, leg: Leg, done: Past, at: number, length: number, ms: number, random: () => number): Leg {
  const ends = at + lengthOf(leg) * ms, next = stretch(course, { ...leg, parts: [] }, done, ends, ends, ends + LANDED, false, 0, length, ms, random)
  return next ? joined(leg, next.leg, Math.round((next.begins - ends) / ms)) : leg
}
/** For so long at the least it is seen before the first of that: and if that is a hunt, there is time to have what comes next ready by then. */
const LANDED = 3.5 * S
/** A leg, then so many frames more of the round it ends in, and what comes next. */
export const joined = (leg: Leg, next: Leg, waits: number): Leg => ({ ...next, parts: [...leg.parts, ...(waits ? [{ file: leg.round, at: leg.into, n: waits, flip: leg.flip }] : []), ...next.parts], again: next.again === undefined ? undefined : next.again + lengthOf(leg) + waits })

/**
 * While it hunts it is out of sight from this frame of that on, and until that one something new may take over: what it is after comes in some two seconds
 * later, for on a busy page many drawings are up to a second and a half late, and at 136 that was seen to come in twice.
 */
export const LURKS = [103, 114] as const
/** Its hunts on a leg, by the places where they begin. */
export const huntsOf = (course: Course, { parts }: Leg) => {
  let n = 0
  return parts.flatMap(({ file, at, n: long, flip }) => {
    const clip = file - course.rounds, begins = n - at
    n += long
    return clip >= 0 && isHunt(course.clips[clip]!.kind) ? [{ clip, begins, flip }] : []
  })
}
/** From where on such a round it is to go on into the one in which it can hide: so long before that it lands on it, in frames, that all of it isn't too much. */
export const goesFrom = (course: Course, round: number, ms: number) => {
  const hides = restsOn(course, () => 1, 0)
  const clip = course.clips.find(c => c.from === round && c.to === hides && round !== hides && (c.kind === 'link' || c.kind === 'turn'))
  return clip && { frame: clip.at, least: STAYS.facing[0] / ms, most: STAYS.facing[0] / ms + 90 }
}
/** How often it goes off and comes back in such a rest, of 1. */
const GOES = 0.75
/** The rounds for such a rest to begin on: the one in which it can hide, or that in which it faces us, as often as `often` says (of 1). (Any other would be more to send.) */
export const restsOn = (course: Course, random: () => number, often: number = FACES.any) => {
  const hides = course.clips.find(c => c.kind === 'hide' && c.from === c.to)?.from, about = course.clips.find(c => c.kind === 'face')?.to
  return about !== undefined && random() < often ? about : hides
}

/** Of a clip in which it hides: from which frame on, and until how many before its end, it lies so still that every third picture does. */
export const HIDDEN_FROM = 180, HIDDEN_TO = 110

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
/** A frame of a round to land on: of some taken by chance, the one about which it moves the most. `before`: not long before this frame of it. */
export function lively(round: string[], random: () => number, before?: { frame: number; least: number; most: number }) {
  let best = 0, most = -1
  for (let k = 0; k < 8; k++) {
    const at = before ? wrapped(Math.round(before.frame - before.least - (before.most - before.least) * random()), round.length) : Math.floor(random() * round.length)
    const moved = apart(round[(at + round.length - 15) % round.length]!, round[(at + 30) % round.length]!)
    if (moved > most) [best, most] = [at, moved]
  }
  return best
}

/** Frames in a mirror, each on a grid `cols` wide. */
export const mirror = (frames: string[], cols: number) =>
  frames.map(f => f.split('\n').map(l => (l.trim() ? l.padEnd(cols).split('').reverse().join('').trimEnd() : l)).join('\n'))

/** How many frames it is seen for before it begins to melt away, where it lands to hunt at once: half a second. (That takes another two until it is hidden.) */
const SEEN = 20

/** A leg that hides and hunts right from its beginning, with one arm or with two as often as ever, and then goes on as usual. Null where there is no such thing. */
export function hunting(course: Course, flip: boolean, random: () => number): Leg | null {
  const some = (kind: Clip['kind']) => course.clips.flatMap((c, i) => (c.kind === kind ? [i] : []))
  const [one, two] = [some('stalk'), some('ambush')]
  const any = one.length && (!two.length || random() * (WAYS.stalk + WAYS.ambush) < WAYS.stalk) ? one : two
  if (!any.length) return null
  const clip = any[Math.floor(random() * any.length)]!, { from, at } = course.clips[clip]!
  return after(course, { parts: [], round: from, flip, into: at - SEEN }, clip, SEEN) // (`shown` takes care of a round that has come round by then)
}

/** What it does from its next clip on: `at`: when each of its clips begins, in ms, and what it has done by then (`past`), and how it faces after it. */
export type Stretch = { leg: Leg; begins: number; marks: { at: number; past: Past; flip: boolean }[] }
/** How long it does one thing after another for before it is on its way back to where that began, in ms, when it is busy and at rest; and at most so many different pictures in all. */
const RUNS = { hunts: 15 * S, thinks: 22 * S, rest: 30 * S } as const
const PICTURES = { hunts: 1150, thinks: 1100, rests: 1150 } as const
const TRIES = 80
/** At rest it hides when that is due, or so much later at the most: a while that would go on for longer is not begun. */
const LATE = 10 * S

/**
 * What comes next, once `leg` has come to its round (at `ends`), not before `soonest`. As many things as there is room for,
 * back to where the first of them set out, and so on again (at rest, when it is to hide soon, just one, and then the round that it comes out in): each time that something new takes over from what is up it may be half a
 * second early or late, as the app has it, and that is a skip; so the fewer times, the better, and all that is sent is there to be seen.
 */
export function stretch(course: Course, leg: Leg, done: Past, now: number, ends: number, soonest: number, calm: boolean, long: number, length: number, ms: number, random: () => number): Stretch | null {
  /** One after another, by chance, for so long at the least. */
  const hunts = course.clips.some(c => isHunt(c.kind))
  const some = (lasts: number): Stretch | null => {
    let at = now, on = leg, from = ends, past = done, k = 0
    let made = null as Stretch | null
    do {
      // the first time, after so long a wait, that the round comes to the frame a clip sets out from
      const begin = (clip: Clip, wait: number) => {
        const t = from + wrapped(clip.at - on.into, length) * ms, late = Math.max(at + wait, soonest) - t
        return late > 0 ? t + Math.ceil(late / (length * ms)) * length * ms : t
      }
      const what = choose(course, on, past, at, calm, long + at - now, random, (clip, wait) => begin(clip, wait) - at - wait, !made)
      if (!what) break
      const t = begin(course.clips[what.clip]!, what.wait)
      // (from its first clip on: what comes before that is told once it is known when it takes over)
      on = made ? after(course, on, what.clip, Math.round((t - from) / ms)) : after(course, { ...on, parts: [] }, what.clip)
      past = did(course, past, what.clip, t, ms)
      made = { leg: on, begins: made?.begins ?? t, marks: [...(made?.marks ?? []), { at: t, past, flip: on.flip }] }
      from = made.begins + lengthOf(on) * ms
      at = t
      // (while it hunts it ends in that: while it lies in wait for it, out of sight, what comes after this takes over, see `goOn` in register.tsx)
    } while (lengthOf(on) * ms < lasts || (hunts && lasts === RUNS.hunts && ++k < 12 && !isHunt(course.clips[past.last!]!.kind)))
    return made
  }
  const until = calm && course.clips.some(c => c.kind === 'hide') ? now + hidesIn(done, now, long) + LATE : Infinity
  const most = calm ? PICTURES.rests : hunts ? PICTURES.hunts : PICTURES.thinks
  // Of some that hold the same things the first that is short enough, or the shortest. (Of any at all, what is short would come more often than it is meant to.)
  // (Where it hunts, that begin with the same kind of hunt: what holds two of them is too heavy.)
  const holds = (way: Stretch) => {
    const kinds = way.marks.map(m => course.clips[m.past.last!]!.kind)
    return hunts ? kinds.find(isHunt) : kinds.filter(kind => kind !== 'link').sort().join()
  }
  let least: { way: Stretch; n: number } | null = null, like: string | null | undefined = null
  for (let k = 0; k < TRIES; k++) {
    const way = some(calm ? RUNS.rest : hunts ? RUNS.hunts : RUNS.thinks)
    // (unless there is no short one of that)
    if (way && holds(way) !== (like ??= holds(way)) && (hunts ? !!least || k < TRIES / 2 : k < TRIES / 2 || (least && least.n < most * 1.25))) continue
    const round = way && (hunts ? huntsAgain(course, way.leg, length) : closed(course, way.leg, length))
    if (!way || !round || way.begins + lengthOf(round.leg) * ms > until) continue
    // (what it does until its first clip is sent with it)
    const waits = calm ? 0 : Math.round((way.begins - ends) / ms), n = pictures(joined({ ...leg, parts: [] }, round.leg, waits), course, length)
    if (least && n >= least.n) continue
    const marks = [...way.marks], parts = round.leg.parts
    // (the clips on the way back, at the places they came to)
    let place = lengthOf(way.leg)
    for (const p of parts.slice(way.leg.parts.length)) {
      if (p.file >= course.rounds) marks.push({ at: way.begins + place * ms, past: did(course, marks.at(-1)!.past, p.file - course.rounds, way.begins + place * ms, ms), flip: course.clips[p.file - course.rounds]!.kind === 'turn' ? !p.flip : p.flip })
      place += p.n
    }
    least = { way: { ...way, leg: round.leg, marks }, n }
    if (n <= most) break
  }
  return calm ? (least && least.n < most * 1.25 ? least.way : some(0)) : least?.way ?? some(8 * S)
}
