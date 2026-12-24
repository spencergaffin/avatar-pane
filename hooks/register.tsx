import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { Layer, Mode, Mood, Plain, PlainLayer, Stage, Tune } from '../types'
import { CHAR_W, FRAME, LINE_H, LETTERS, asideSteps, asideDrawings, bestSvg, carryOver, flightDrawings, shiftDrawings, wayDrawings, BREATH, loopDrawings, loopSteps, placeLoop, startedAt, OVER } from './svg'
import type { Drawing, Placed, Play, SvgLook } from './svg'
import { dance, storm } from './dance'
import type { Dance } from './dance'
import { anyRound, between, did, faces, hunting, huntsOf, joined, leaves, lengthOf, mirror, resting, restsOn, goesFrom, whole, LANDS, LURKS, shown, since, stretch, wander, ahead, GLIDE, glided, lively, thrown, FACES, HIDDEN_FROM, HIDDEN_TO } from './course'
import type { Course, Leg, Part, Past } from './course'
import { COMES, LONG, LONGER, murmuration, shadeOf, shift, SHIFTED, USUAL } from './murmur'
import type { End, Flight } from './murmur'
import { defaultSkin, skins as drawnSkins } from './skins'
import type { Area, Flares, Skin, SkinMode, Water } from './skins'
import { nextFace, wayBetween } from './faces'

const PANE = 'avatar'
const TITLE = 'Avatar'
const STORE_SKIN = 'skin'
const STORE_WIDTH = 'width'
const MODES: Mode[] = ['idle', 'thinking', 'talking', 'tool', 'done']

const mood = atom({ plugin: 'avatar-pane', key: 'mood' } as const, { mode: 'idle', tool: null }, { shape: 'mood-1' })
/**
 * What Claude is doing, as of `at`, and which way what swims is facing, besides what the pane shows: all that a reload of the mod must not
 * forget. (One that Claude has just changed is loaded again the moment its turn ends, right as the pane is to show "done".)
 */
const doing = atom({ plugin: 'avatar-pane', key: 'doing' } as const, { mode: 'idle', at: 0, flip: false }, { shape: 'doing-1' })
const skinName = atom({ plugin: 'avatar-pane', key: 'skin' } as const, '')
const view = atom({ plugin: 'avatar-pane', key: 'view' } as const, 'avatar')
const tune = atom({ plugin: 'avatar-pane', key: 'tune' } as const, { skin: '', mode: 'done', status: '', busy: false }, { shape: 'tune-1' })
const rev = atom({ plugin: 'avatar-pane', key: 'rev' } as const, 0)
const width = atom({ plugin: 'avatar-pane', key: 'width' } as const, 560)
const stage = atom({ plugin: 'avatar-pane', key: 'stage' } as const, { layers: [], turn: 0 }, { shape: 'stage-4' })
const plain = atom({ plugin: 'avatar-pane', key: 'plain' } as const, { next: 1, layers: [] }, { shape: 'plain-1' })

type Options = { skin?: string; speed?: number }

const FADE_MS = 300 // cross-fade between states
const DONE_MS = 8000 // how long "done" lasts: the flight there takes the first half
const SEEN_MS = 6000 // and how long it is up at the least, the flight there included
const LOOK_MS = 500 // how often it is looked whether it is up
const JUST_MS = 120_000 // a state begun longer ago than this, before a reload, is nothing that has only just ended
const MOST_MS = 30_000 // how long it lasts at the most, if it is something to be seen to its end
const GLOW = 0.25 // glow strength, as Charlight's own default
// Every skin draws in the same box, so a tall shape and a wide one come out the same size:
// 560 x 462 at the default width, the monkey's own shape.
const BOX = 0.825
const SHAPES = ['donut', 'sphere', 'cube', 'knot', 'gem', 'heart', 'star', 'helix', 'mug', 'rocket', 'robot']
const MOTIONS = ['float', 'drift', 'swing', 'spin', 'flip', 'twist', 'dance', 'tumble', 'bounce', 'pulse', 'still', 'murmuration']
const RAMPS = ['donut', 'fine', 'blocks', 'digits', 'binary', 'custom']

// Module-level: reset on reload, which is fine (state lives in atoms).
let configured = defaultSkin
let speed = 350
let doneTimer: { cancel: () => void } | undefined

/**
 * A preview (`/avatar show <state>`) holds the pane on one state until it is let go; what
 * Claude is really doing goes on being followed meanwhile, so letting go shows that.
 * Module-level, so a reload of the mod lets go too.
 */
let held: Mode | null = null
let live: Mood = { mode: 'idle', tool: null }

async function setMood($: EngineInterface, mode: Mode, tool: string | null = null) {
  live = { mode, tool }
  const at = await $.clock.now()
  await update($, doing, d => ({ ...d, mode, at }))
  if (held) return
  await showMood($, mode, tool)
}

/** Back to "idle" in a while, unless something changes first: not before what is on has been seen, however late it came up. */
async function restSoon($: EngineInterface, waited = 0) {
  const now = await $.clock.now()
  if (live.mode !== 'done') return // something has begun since
  const c = current?.to.mode === live.mode ? current : null
  const once = c ? onceSeen(c) : 0
  // still on its way there, or it has only just come up
  const coming = c?.sent ? now < (once || c.when.at + SEEN_MS) : flies && pumping
  // what comes to an end of its own is waited for by the flight back (see `fly`): so that may be asked for as soon as it is up
  const over = c?.sent && c.to.gone !== undefined
  if (over || (once ? !coming : waited >= DONE_MS && !coming) || waited >= MOST_MS) return void setMood($, 'idle')
  doneTimer?.cancel()
  doneTimer = $.clock.after(LOOK_MS, () => restSoon($, waited + LOOK_MS))
}

/** The words `/avatar show` takes for each state: its own name, or what the pane calls it. */
const SHOW_NAMES: Record<string, Mode> = { idle: 'idle', thinking: 'thinking', talking: 'talking', writing: 'talking', tool: 'tool', running: 'tool', bash: 'tool', done: 'done' }

async function showMood($: EngineInterface, mode: Mode, tool: string | null = null) {
  doneTimer?.cancel()
  doneTimer = undefined
  const now: Mood = asked ?? (await read($, mood))
  if (now.mode === mode && now.tool === tool) return
  const before = { skin: await currentSkin($), mode: now.mode }
  asked = { mode, tool }
  // The label goes up with the flight, in one fetch, if that can leave soon; by itself if not.
  // (Back from a state that comes to an end of its own, it waits for that, however long.)
  const waits = flies && mode === 'idle' && current?.to.skin === before.skin && ends(current) !== null
  if (!waits && flies && now.mode !== mode) $.clock.after(LABEL_MS, () => labelSoon($))
  else if (!waits) await label($)
  await advance($, before)
}

// ---- the tour: every state of one avatar after another, to watch ----

const TOUR = ['black-hole', 'flock', 'donut', 'flock', 'black-hole']
const STOP_MS = 8000 // a stop: the flight there takes about the first four seconds of it
const NEXT_MS = 3000 // besides the time to work it out, how long before a flight takes off it has to be asked for
const ENDS_MS = 5000 // and about so much longer for a state that comes to an end of its own
const HUNT_MS = 11_000 // and for one that hunts
/** Which tour is on, 0 for none; any other `/avatar` command ends it. */
let tour = 0
let tours = 0
/** The avatar that was on before the tours: the one to go back to. */
let home: string | null = null

async function runTour($: EngineInterface, route: string[]) {
  const mine = (tour = ++tours)
  home ??= await currentSkin($)
  const all = await allSkins($)
  for (const skin of route) {
    for (const mode of ownStates(all[skin])) {
      const before = { skin: await currentSkin($), mode: (await read($, mood)).mode }
      held = mode
      await update($, skinName, () => skin)
      await showMood($, mode, null)
      await advance($, before)
      await $.clock.sleep(STOP_MS)
      // one that comes to an end is seen through to it: on we go in time for the next flight to take off there
      const c = current
      const over = c?.sent && c.to.skin === skin && c.to.mode === mode ? ends(c) : null
      if (tour === mine && c?.to.skin === skin && c.to.mode === mode && onceSeen(c)) await $.clock.sleep(Math.max(0, onceSeen(c) - (await $.clock.now()) - SETTLE_MS))
      if (tour === mine && over !== null) await $.clock.sleep(Math.max(0, over - (await $.clock.now()) - work * LONGER - NEXT_MS))
      // and one that hunts as it lands, until it has had what it was after
      const hunts = tour === mine && c?.to.skin === skin && c.to.mode === mode ? hunted(c) : null
      if (hunts !== null) await $.clock.sleep(Math.max(0, hunts - (await $.clock.now()) - 1000))
      if (tour !== mine) return
    }
  }
  await endTour($)
}

/** When something that lands in the middle of its course, with a clip to come at once (see `hunting`), is through with that, in `$.clock.now()` ms; null for anything else. */
const hunted = ({ when, to: { way, film, begin } }: Change) => (way?.glides && way.leg.parts.length && way.leg.again === undefined ? when.at + begin + (lengthOf(way.leg) - way.from - ahead(film.course!)) * film.ms : null)

/** Ends the tour that is on: back to the avatar that was on before, and to what Claude is doing. */
async function endTour($: EngineInterface) {
  const before = { skin: await currentSkin($), mode: (await read($, mood)).mode }
  const own = home ?? before.skin
  tour = 0
  home = null
  held = null
  await update($, skinName, () => own)
  await showMood($, live.mode, live.tool)
  await advance($, before)
}

/** What the label is to say, until it does. */
let asked: Mood | null = null

/**
 * The label by itself, unless a flight is just being worked out: then it goes up with that. A fetch for the label alone would put off the
 * next one by a second, and the flight would come in later than it was worked out for.
 */
function labelSoon($: EngineInterface, waited = 0) {
  if (!working || waited >= LABEL_MOST_MS) return label($)
  $.clock.after(100, () => labelSoon($, waited + 100))
  return undefined
}
/** Whether a flight is being worked out right now. */
let working = false

async function label($: EngineInterface) {
  const next = asked
  asked = null
  if (next) await update($, mood, () => next)
}

/**
 * How the pane moves, on the desktop app.
 *
 * Every change, of state or of avatar, is a flight (see murmur.ts): what is on screen becomes a
 * murmuration, and out of that comes the next thing, already playing. All of a change's
 * drawings go up in one go: the loop it ends in and, over it, the flight. The app starts the
 * clocks of drawings it loads together at the same moment, so they keep step from there on by
 * themselves, whatever the app or the network is busy with.
 *
 * What is left is to have a flight take off from exactly what is on screen. The app does not take
 * what the mod sends when it is sent: it is told that something changed, and fetches the pane, at
 * most once a second. So a change could wait anywhere up to a second, and a flight worked out for
 * one moment came in over another. But the fetch can be seen: it is the pane being drawn, here.
 * So a flight is worked out for a moment just after the next fetch can come, and as the fetch
 * comes, its drawings are given how long to wait for that moment (`send`). What was on screen went
 * up the same way, so both are late by the same trip, and that cancels out.
 *
 * A flight can set off from any frame of anything: of a loop, wherever it is, and of another
 * flight, whose birds then simply turn.
 *
 * The app loads a drawing again, from its beginning, if anything about it changes, so nothing
 * does while it is up: its key, its place, its size, the drawing, what it says of itself. New
 * drawings go on top; what they have covered goes in one more change once all is still.
 */
const LEAD = 900 // the least time the app gets to load a change's drawings before the first of them shows. (At 600, a heavy one came on before its letters were painted: the avatar blinked.)
const FETCH_MS = 1030 // how far apart the app's fetches are, at the least
const TRIP_MS = 130 // from a change here to the fetch it brings about, if none was made in the last second
const AFTER_MS = 1600 // once a flight is down, before it and what it covered are taken away: on a busy page it begins up to a second later than it was made for, and at 500 it was now and then gone before it had landed, which was a skip
const LABEL_MS = 350 // how long the label waits for a flight to go up with
const LABEL_MOST_MS = 1500 // and how much longer if one is on its way
const SETTLE_MS = 300 // a state that is over sooner than this is passed by
const CLOSING_MS = 1200 // so shortly before all has gone into its hole, a change waits for that
const COVERED_MS = 1200 // from a flight's takeoff until, however late the app has it, it covers what was there: only then may that be taken away
const LAGS_MS = 2500 // so far the app may be behind with what is up: of many drawings at once it began to play the first over a second late, and at 1000 the one on show went before the next had come on: it blinked
const TURN_MS = 4800 // a flight goes on for this long at least before the next: it lands, and is seen there for a moment. Cut off in the air (at 2000), where all is moving, the next was some frames off as it took over, and it showed; and with short tools one after another it never landed
const UNDER_MS = 450 // how long before a flight is down what it ends in turns up under it: at the takeoff, when a busy page was late with the flight, that showed for some pictures instead
const AHEAD_MS = 2300 // how long before it takes over the next clip of a course goes up: whenever the app fetches it, it has time to load
const REST_MS = 1200 // how much longer a change takes to work out that ends in a whole rest (see `resting` in course.ts)
const BUSY_MS = 500 // and one that ends in all that it does for a while (see `whole` there)
const LONG_MS = 75_000 // for so long at the least it is left to go on with that before something new takes over, where that can be seen
const UNSEEN_MS = 6000 // no fetch for so long: nobody is looking

/** When a change begins, in `$.clock.now()` ms: settled as the app fetches it. */
type When = { at: number }
/** What a change ends in: `begin` ms into the change it starts to play. */
type Loop = {
  skin: string
  mode: Mode
  film: Film
  play: Play
  /** Of one that has a course (see course.ts): where it is on it, how many frames into its clip it begins, and what it showed at a place before that. */
  way?: { leg: Leg; from: number; at: (place: number) => Placed; /** It comes in quick, and slows down to its own pace (see `glided`). */ glides: boolean }
  /** How many frames into it all has gone (see `gone` in skins.ts). */
  gone?: number
  /** Which of its pictures it is, if it has several (see `faces` in skins.ts), and the frame of the round that it begins with. */
  face?: number
  opens?: number
  /** How far what it lands from carries it on (see `thrown`). */
  push?: [number, number]
  look: SvgLook
  when: When
  begin: number
}

/** Where on its course something is to go on from */
type Going = { leg: Leg; from: number }

type Change = {
  id: number
  when: When
  /** From the bottom up: what it ends in, then the flight there. */
  drawings: Drawing[]
  /** How many of them are what it ends in. */
  stays: number
  flight: Flight | null
  /** Whether it comes in over what was there before, at its own time. */
  over: boolean
  to: Loop
  /** What it does on its course, from when on, and what it has done by then (see `settle`). */
  marks: Mark[]
  /** The drawings as the app fetched them. */
  sent?: string[]
  fetched: Promise<void>
  fetch: () => void
}

// Module-level: a reload forgets them, and the pane starts afresh from the state it is in.
const changes = new Map<number, Change>()
let nextChange = 1
/** The last change made; before there is one, the state the pane opened in (see `opening`). */
let current: Change | null = null
/** The state the pane is heading for: the latest one. */
let wanted: { skin: string; mode: Mode } | null = null
/** Since when, in `$.clock.now()` ms. */
let wantedAt = 0
let pumping = false
/** From `at` on, in `$.clock.now()` ms: a clip that it does, and so what it did last, and the way it faces. */
type Mark = { at: number; past: Past; flip: boolean }
/** What is next on the course of what is up (see course.ts): all that it does from its next clip on, and when that begins, in `$.clock.now()` ms; it goes up in time to take over at `hands`. */
type Next = { on: Change; leg: Leg; marks: Mark[]; at: number; hands: number; /** Whether it is time to work it out. */ due: boolean; /** How long that may take, in ms, if not as long as anything else does. */ takes?: number; /** Whether it takes over only while nothing shows: when it is too late for that, the next time it comes round. */ unseen?: boolean }
let next: Next | null = null
/** A way drawn from one face to another (see `ways` in skins.ts). */
type Way = { after: number; lands: number; opens: number }
/** The next face that something with several is to have, and the way there, if one is drawn: its film as well, once that has been read. */
type Turn = { on: Change; face: number; way?: Way; frames?: string[]; due: boolean }
let turning: Turn | null = null
/** What it did last on its course, which way it swims, and since when it has been at rest there. */
const past: Past & { flip: boolean; rests: number | null } = { turned: -Infinity, touched: -Infinity, worked: -Infinity, lunged: -Infinity, hid: -Infinity, last: null, flip: false, rests: null }
let lastFetch = -Infinity
/** How long a flight takes to work out, in ms, learned as they are. */
let work = 1500
/** Whether the pane has been drawn on a surface that plays flights (see the pane's drawing). */
let flies = false
/** Which flight is next: each figure in turn (see `figure` in murmur.ts). */
let flown = Math.floor(Math.random() * 12)
/** And of those that whirl on their way: out of each picture they go by all their ways in turn (see WAYS in murmur.ts), and not back by the one they came. */
const ways = new Map<string, number>()
const firstWay = Math.floor(Math.random() * 4)
const wayOf = (picture: string) => ways.get(picture) ?? firstWay + 2 * ways.size
/** Which birth out of a hole is next (see `birth` in murmur.ts). */
let born = Math.floor(Math.random() * 1e6)
/** Which take of a state was on last (see `takes` in skins.ts). */
const taken = new Map<string, number>()
/** The faces that a state has shown, the last one at the end (see faces.ts). */
const been = new Map<string, number[]>()
const beenOf = (key: string) => been.get(key) ?? (been.set(key, []), been.get(key)!)
/** One of the pictures of a state that has several, and the frame of its round that it is to begin with. */
type Turned = { face: number; opens?: number }

function changeOf(when: When, to: Loop, stays: Drawing[], flight: Flight | null, flying: Drawing[] = [], over = !!flight): Change {
  let fetch = () => {}
  const fetched = new Promise<void>(r => (fetch = r))
  const change = { id: nextChange++, when, drawings: [...stays, ...flying], stays: stays.length, flight, over, to, marks: [], fetched, fetch }
  changes.set(change.id, change)
  return change
}

const layersOf = (c: Change): Layer[] => c.drawings.map((_, part) => ({ change: c.id, part, skin: c.to.skin, mode: c.to.mode }))

/** The changes whose drawings the app has been given last. */
let up = new Set<number>()

/** Of some layers, those there is anything to see of at `t`: once a flight is up, it covers all that was there before it. */
function inSight(layers: Layer[], t: number): Layer[] {
  const over = layers.map(l => changes.get(l.change)).filter(c => c?.sent && (!c.over || t > c.when.at + OVER + 60)).at(-1)
  return layers.filter(l => changes.has(l.change) && (!over || l.change >= over.id))
}

/** What the pane opens on: the state it is in, fading in, by itself. */
async function opening($: EngineInterface, skin: string, mode: Mode): Promise<Change | null> {
  const when = { at: 0 }
  const to = await restOf($, skin, mode, when, 0, null)
  if (!to) return null
  const change = changeOf(when, to, to.film.areas ? asideDrawings(to.film.frames, to.film.areas, to.play, to.film.ms, to.look, { begin: 0 }, undefined, to.film.flares, to.film.water) : loopDrawings(to.film.frames, to.play, to.film.ms, to.look, { begin: 0 }), null)
  if (to.way) void change.fetched.then(() => goOn($, change))
  else if (to.face !== undefined && flies) void change.fetched.then(() => turnOn($, change))
  return change
}

/** The drawings of a change as the app fetches them, at `t`: the first time, that settles when it begins. */
function send(c: Change, t: number): string[] {
  if (!c.sent) {
    const zero = c.over ? Math.max(LEAD, c.when.at - t) : 0
    c.when.at = t + zero
    c.sent = c.drawings.map(d => d(zero))
    c.fetch()
  }
  return c.sent
}

/** Something new to end in, `begin` ms into a change: a loop from its beginning, or, for one that is never the same (Flock), from anywhere in it. */
async function restOf($: EngineInterface, skin: string, mode: Mode, when: When, begin: number, from: Mode | null, way?: Going | null, glides = false, its?: Turned): Promise<Loop | null> {
  const all = await allSkins($)
  const s = all[skin]
  if (!s) return null
  const look = lookOf(s, mode)
  const swims = s.draw ? await courseOf($, s, mode, way ?? null, glides, from === 'done' && mode === 'idle') : null
  if (swims) return { skin, mode, ...swims, look, when, begin }
  const { takes = 1, faces, ways = {} } = s.modes[mode]
  if (faces && s.draw && flies) {
    const face = its?.face ?? nextFace(faces.length + 1, ways, beenOf(`${skin}/${mode}`), Math.random, true), film = await filmOf($, skin, s, mode, face)
    if (!film) return null
    const opens = its?.opens ?? 0
    return { skin, mode, film, play: { intro: [], loop: [...film.order.slice(opens), ...film.order.slice(0, opens)] }, face, opens, look, when, begin }
  }
  // of a state there are several of, never the one that was last on
  const last = taken.get(`${skin}/${mode}`)
  const take = last === undefined ? Math.floor(Math.random() * takes) : (last + 1 + Math.floor(Math.random() * (takes - 1))) % takes
  const film = await filmOf($, skin, s, mode, take, s.modes[mode].once !== undefined && past.flip)
  if (!film) return null
  taken.set(`${skin}/${mode}`, take)
  // Out of running something or of writing into the dance: the first two twists go the other way.
  const seed = Math.floor(Math.random() * 1e6)
  const play = film.dance ? dance(film.dance, seed, from === 'tool' || from === 'talking' ? 2 : 0) : film.storm ? storm(film.storm, seed) : { intro: film.order.slice(0, film.once), loop: film.order.slice(film.once) }
  if (s.modes[mode].anywhere) {
    const k = Math.floor(Math.random() * play.loop.length)
    play.loop = [...play.loop.slice(k), ...play.loop.slice(0, k)]
  }
  const first = film.gone?.opens ?? 0
  if (first) play.loop = [...play.loop.slice(first), ...play.loop.slice(0, first)]
  const gone = film.gone && (film.gone.frame - first + play.loop.length) % play.loop.length
  return { skin, mode, film, play, gone, look, when, begin }
}

/** Where on its course what a change ends in is at a moment: so many frames into its clip. */
const placeAt = (c: Change, at: number) => placeOf(c.to, Math.floor(Math.max(0, at - c.when.at - c.to.begin) / c.to.film.ms + 1e-6))
/** The same, `k` frames after it began. */
const placeOf = ({ way, film }: Loop, k: number) => way!.from + (way!.glides ? glided(film.course!, k) : k)

/** When what a change ends in has been seen as far as it is seen only once (see `once` in skins.ts), and a little of what comes after that; 0 for anything else. */
const onceSeen = (c: Change) => (c.to.film.once ? c.when.at + c.to.begin + c.to.play.intro.length * c.to.film.ms + AFTER_ONCE_MS : 0)
const AFTER_ONCE_MS = 1000
const AGAIN_MS = 10_000
/** How long a face is on at the least before the next one comes, once it is there, and how much longer it may be, in ms: where a way is drawn, and where the flock flies. */
const STAYS = { way: [6500, 2500], flight: [10_000, 8000] } as const
/** How long before that it is seen to that all it takes has been read, and worked out as far as it can be. */
const WARM_MS = 5000
/** Has the next face come in a while, where what has just come up has several. */
async function turnOn($: EngineInterface, c: Change) {
  const { skin, mode, face, film } = c.to, look = (await allSkins($))[skin]?.modes[mode], key = `${skin}/${mode}`
  if (face === undefined || !look?.faces) return
  const seen = beenOf(key)
  if (seen.at(-1) !== face) seen.push(face)
  seen.splice(0, seen.length - 40)
  if (tour) return // (it is about to go on by itself)
  const to = nextFace(look.faces.length + 1, look.ways ?? {}, seen, Math.random), way = look.ways?.[wayBetween(face, to)], [least, more] = way ? STAYS.way : STAYS.flight
  if (to === face) return
  const mine: Turn = { on: c, face: to, due: false, ...(way ? { way } : {}) }
  const at = c.when.at + c.to.begin + least + more * Math.random(), now = await $.clock.now()
  if (current !== c) return
  turning = mine
  $.clock.after(Math.max(0, at - WARM_MS - now), async () => {
    if (turning !== mine || current !== c) return
    const s = (await allSkins($))[skin]!, next = await filmOf($, skin, s, mode, to)
    if (way) mine.frames = (await filmOfWay($, s, mode, wayBetween(face, to))) ?? undefined
    if (!next || (way && !mine.frames)) return
    if (next.areas) for (const _ of asideSteps(next.frames, next.areas, { intro: [], loop: next.order }, next.ms, c.to.look, { begin: 0 }, undefined, next.flares, next.water)) await $.clock.sleep(0)
    $.clock.after(Math.max(0, at - (await $.clock.now()) - (way ? work : work * LONGER)), () => {
      if (turning !== mine || current !== c) return
      mine.due = true
      wanted ??= { skin, mode } // (nothing has been asked for since the pane was opened)
      return pump($)
    })
  })
}
/** The film of a way from one face to another, drawn beforehand. */
const filmOfWay = ($: EngineInterface, skin: Skin, mode: Mode, name: string) => readFrames($, `${$.plugin.root}/${skin.modes[mode].stream?.dir}/${mode}-${skin.draw}-${name}.txt`)

/** When what is on comes next to the frame of its round with which a way out of it begins, no earlier than `at`: of the times in the next half breath of what is behind it, the one when that is nearest to its widest. */
function leavesAt(c: Change, way: Way, at: number): number {
  const { film, opens = 0 } = c.to, n = film.order.length, begins = c.when.at + c.to.begin, first = begins + (((n - way.after - opens) % n) + n) % n * film.ms, round = n * film.ms
  let best = first + Math.max(0, Math.ceil((at - first) / round)) * round, least = Infinity
  for (let t = best, end = best + BREATH / 2; t <= end; t += round) {
    const off = Math.abs((((t - begins) % BREATH) + BREATH * 1.5) % BREATH - BREATH / 2)
    if (off < least) [best, least] = [t, off]
  }
  return best
}

/** Settles what comes next on the course of what has just come up, and has it sent in time. */
async function goOn($: EngineInterface, c: Change) {
  const { way, film, mode } = c.to
  const { course } = film
  if (!way || !course) return
  const now = await $.clock.now()
  const calm = mode === 'idle'
  if (!calm) past.rests = null
  else past.rests ??= now
  const { ms, round } = film as { ms: number; round: number }
  if (calm && hidesLast(course, way.leg)) return goFar($, c)
  /** When it comes to a place of its leg. */
  const comesTo = (place: number) => c.when.at + c.to.begin + (place - way.from - (way.glides ? ahead(course) : 0)) * ms
  // ---- what it does next: one thing at rest; when it is busy, a while of it that ends where it began (see `stretch`) ----
  const last = c.marks[c.marks.length - 1]
  // (not while it hunts as it has landed; and a tour is about to go on by itself: nothing new is wanted before that)
  const soonest = Math.max(now + AHEAD_MS + 3 * work + 100, c.when.at + c.to.begin + (way.glides ? GLIDE * ms : 0), tour ? (hunted(c) ?? c.when.at + STOP_MS) + 4000 : hunted(c) ?? 0)
  const hunts = tour ? [] : huntsOf(course, way.leg), lasts = way.leg.again === undefined ? 0 : (lengthOf(way.leg) - way.leg.again) * ms
  if (hunts.length) {
    // What comes next takes over while it lies in wait for what it hunts, where nothing shows of that: the last time that it does so before all of this
    // begins again, or, if it is too late for that, the first time after it. From when it is through with that hunt on, all is new.
    for (let late = 0; late === 0 || (lasts && late < 40 * lasts); late += lasts || 1) {
      const those = hunts.filter(h => (late === 0 || h.begins >= way.leg.again!) && comesTo(h.begins + LURKS[1]) + late > soonest + 300)
      const hunt = late ? those[0] : those.at(-1)
      if (!hunt) continue
      const { n, to, into } = course.clips[hunt.clip]!, begins = comesTo(hunt.begins) + late, at = begins + n * ms
      const been = did(course, c.marks.filter(m => m.at <= begins + 1).at(-1)?.past ?? past, hunt.clip, begins, ms), from: Leg = { parts: [], round: to, into, flip: hunt.flip }
      const what = stretch(course, from, been, at, at, at, false, 0, round, ms, Math.random)
      if (!what) break
      const hands = await stillest($, endAt(c, 0), Math.max(soonest, begins + LURKS[0] * ms), begins + LURKS[1] * ms, ms)
      return goThen($, { on: c, leg: joined(from, what.leg, Math.round((what.begins - at) / ms)), marks: what.marks, at, hands, due: false, unseen: true })
    }
  }
  // (what goes on again and again does so for a while: each time something new takes over, that may show)
  let ends = comesTo(lengthOf(way.leg))
  while (lasts && !calm && ends < Math.max(soonest, c.when.at + LONG_MS)) ends += lasts
  const what = stretch(course, way.leg, last?.past ?? past, now, ends, soonest, calm, now - (past.rests ?? now), round, ms, Math.random)
  if (!what) {
    // nothing that it may do just now: it is asked again in a while
    $.clock.after(AGAIN_MS, () => (current === c ? goOn($, c) : undefined))
    return
  }
  let { leg, begins } = what
  if (way.leg.again !== undefined) {
    // what is up begins again then, and not with its round: so what comes next has that before its first clip
    const waits = Math.round((begins - ends) / ms)
    if (waits) leg = { ...leg, parts: [{ file: way.leg.round, at: way.leg.into, n: waits, flip: way.leg.flip }, ...leg.parts], again: leg.again === undefined ? undefined : leg.again + waits }
    begins = ends
  }
  // ---- and when it takes over: some pictures early or late as it always is, it does so where that shows least ----
  return goThen($, { on: c, leg, marks: what.marks, at: begins, hands: await stillest($, endAt(c, 0), Math.max(soonest, last?.at ?? 0, begins - 6000), begins, ms), due: false })
}

/** What it does on a leg from its first clip on, and when: `at` is when the leg begins, in ms. */
function marksOf(course: Course, { parts }: Leg, at: number, ms: number): Mark[] {
  const marks: Mark[] = []
  let done: Past = past
  for (const p of parts) {
    const clip = p.file - course.rounds
    if (clip >= 0) marks.push({ at, past: (done = did(course, done, clip, at, ms)), flip: (course.clips[clip]!.kind === 'turn') !== p.flip })
    at += p.n * ms
  }
  return marks
}

/** How long a long swim takes to work out, at the most. */
const FAR_MS = 3000

/** Whether it faces us somewhere in a leg. */
const facedUs = (course: Course, { parts }: Leg) => parts.some(p => p.file < course.rounds && faces(course, p.file))

/** Whether a leg ends with a clip in which it hides. */
const hidesLast = (course: Course, { parts }: Leg) => course.clips[(parts.at(-1)?.file ?? -1) - course.rounds]?.kind === 'hide'

/**
 * At rest for so long that it has hidden: from then on it has a long swim, all in one, that goes on for ever by itself (see `wander`). In the cloud the
 * machine this runs on goes to sleep some minutes after Claude's last word, and what the app has by then is all it will have. It takes over
 * while it lies hidden, where nothing shows of that; and so does the next one, as this one has come to its end, for as long as there is somebody to send it.
 */
async function goFar($: EngineInterface, c: Change) {
  const { way, film } = c.to
  const course = film.course!, { ms, round } = film as { ms: number; round: number }
  const { leg } = way!, clip = leg.parts.at(-1)!.file - course.rounds, { n } = course.clips[clip]!
  const ends = c.when.at + c.to.begin + (lengthOf(leg) - way!.from - (way!.glides ? ahead(course) : 0)) * ms
  // (it faces us in every other one: with all that in one, it would be too much at a time. Not in the first, after what it landed with: that may be the last
  // that anybody is awake to send, and is to have all else in it)
  const far = wander(course, clip, leg, round, ms, Math.random, c.over && !c.flight && !facedUs(course, leg))
  const marks: Mark[] = []
  let done = c.marks.at(-1)?.past ?? past, flip = leg.flip
  for (const { clip: i, at } of far.clips) {
    const t = ends + at * ms
    if (course.clips[i]!.kind === 'turn') flip = !flip
    marks.push({ at: t, past: (done = did(course, done, i, t, ms)), flip })
  }
  const soonest = (await $.clock.now()) + AHEAD_MS + FAR_MS + 100
  const hands = await stillest($, endAt(c, 0), Math.max(soonest, ends - (n - HIDDEN_FROM) * ms), ends - HIDDEN_TO * ms, ms)
  return goThen($, { on: c, leg: far.leg, marks, at: ends, hands, due: false, takes: FAR_MS })
}

/** Has what comes next worked out and sent, in time for it to take over. */
async function goThen($: EngineInterface, mine: Next) {
  const { on: c, hands } = mine, { skin, mode } = c.to
  if (current !== c) return
  next = mine
  $.clock.after(Math.max(0, hands - (await $.clock.now()) - AHEAD_MS - (mine.takes ?? 3 * work)), () => {
    if (next !== mine || current !== c) return
    mine.due = true
    wanted ??= { skin, mode } // (nothing has been asked for since the pane was opened)
    return pump($)
  })
}

/**
 * Of the moments from `a` to `b` the one about which least changes for half a second, or one that is not much worse and later (all from there on is sent once more).
 * While something hides that is a tenth of what it is at any other time. `seen`: what shows at a moment.
 */
async function stillest($: EngineInterface, seen: End, a: number, b: number, ms: number): Promise<number> {
  let best = b, least = Infinity
  for (let k = 0; b - k * 4 * ms >= a; k++) {
    const t = b - k * 4 * ms
    const [p, q, r] = [seen(t - 8 * ms + ms / 4), seen(t + ms / 4), seen(t + 8 * ms + ms / 4)]
    const n = (changed(p, q) + changed(q, r)) * (1 + (b - t) / 10_000)
    if (n < least) [best, least] = [t, n]
    if (k % 8 === 7) await $.clock.sleep(0) // let the session's other work run in between
  }
  return best
}

/** Takes down what a change has done on its course by the moment `t`. */
async function settle($: EngineInterface, c: Change, t: number) {
  // (a long swim goes on again from its beginning: then it is as it was at the same place the first time)
  const { way, film } = c.to
  if (way?.leg.again !== undefined) {
    const lasts = (lengthOf(way.leg) - way.leg.again) * film.ms, first = c.when.at + c.to.begin + (way.leg.again - way.from - (way.glides ? ahead(film.course!) : 0)) * film.ms
    if (t >= first + lasts) t = first + ((t - first) % lasts)
  }
  const mark = c.marks.filter(m => m.at <= t).at(-1)
  if (!mark) return
  Object.assign(past, mark.past)
  if (past.flip === mark.flip) return
  past.flip = mark.flip
  await update($, doing, d => ({ ...d, flip: past.flip }))
}

/** When what a change ends in has all gone into its hole, for the first time (see `gone` in skins.ts), in `$.clock.now()` ms; null for one that goes on for ever. */
const ends = (c: Change) => (c.to.gone === undefined ? null : c.when.at + c.to.begin + c.to.gone * c.to.film.ms)

/** What a change shows from `at` on, for a flight to leave from: its own flight, while that lasts, or what it ended in. */
function endAt(c: Change, at: number): End {
  const since = (ms: number) => at + ms - c.when.at
  return ms => c.flight?.at(since(ms)) ?? frameOf(c.to, Math.max(0, since(ms) - c.to.begin))
}

/** The frame a loop shows `ms` after it began, placed in the pane; before that, the one that would have led up to it. */
function frameOf(loop: Loop, ms: number): Placed {
  const p = playedBy(loop, ms)
  if (!loop.push) return p
  const [x, y] = thrown(loop.push, Math.floor(ms / loop.film.ms + 1e-6))
  return x || y ? { ...p, ox: p.ox + x, oy: p.oy + y } : p
}
function playedBy(loop: Loop, ms: number): Placed {
  const { film, play, way } = loop
  if (way && ms < 0) return way.at(placeOf(loop, Math.floor(ms / film.ms + 1e-6)))
  const n = play.loop.length
  const k = Math.max(play.intro.length ? 0 : -n, Math.floor(ms / film.ms + 1e-6))
  // (a storm comes out of its calm, not out of the end of a burst)
  if (k < 0 && film.storm) return film.place(film.frames[film.order[((k % film.storm.calm) + film.storm.calm) % film.storm.calm]!]!)
  const i = k >= 0 && k < play.intro.length ? play.intro[k]! : play.loop[(k - play.intro.length + n) % n]!
  return film.place(film.frames[i]!)
}

/** Where the middle of a picture is, by what its characters weigh. */
function middleOf({ s, ox, oy, lines }: Placed): [number, number] {
  let x = 0, y = 0, n = 0
  lines.forEach((l, r) => {
    for (let c = 0; c < l.length; c++) {
      if (l[c] === ' ') continue
      const w = shadeOf(l[c]!)
      x += w * c
      y += w * r
      n += w
    }
  })
  return n ? [ox + (x / n + 0.5) * CHAR_W * s, oy + (y / n + 0.5) * LINE_H * s] : [FRAME.width / 2, FRAME.height / 2]
}
/** How far a flock carries on what it turns into, at the most: just a little. Less up or down, where there is less room. */
const THROWN = 21
/** Which way the flock goes that a change sets off as, on its own and on its way to where it lands, and how far it so carries that. */
function pushOf(from: End, into: End): [number, number] {
  const [a, b, c] = [middleOf(from(0)), middleOf(from(600)), middleOf(into(0))]
  const x = c[0] - a[0] + 1.5 * (b[0] - a[0]), y = c[1] - a[1] + 1.5 * (b[1] - a[1]), far = Math.hypot(x, y) || 1
  const much = THROWN * Math.min(1, 0.5 + far / 60)
  return [(x / far) * much, (y / far) * much * 0.45]
}

async function advance($: EngineInterface, before: { skin: string; mode: Mode }) {
  const skin = await currentSkin($)
  const all = await allSkins($)
  const mode = pictured(all[skin], (asked ?? (await read($, mood))).mode)
  wanted = { skin, mode }
  wantedAt = await $.clock.now()
  if (plainSeen) await crossFade($, { skin: before.skin, mode: pictured(all[before.skin], before.mode) }, skin, mode)
  if (flies && !pumping) $.clock.after(0, () => pump($))
}

/**
 * Flies to the state wanted, one flight after another, until it is there: always to the latest, passing by
 * any that came and went. A change of avatar is somebody's wish, and is flown to at once.
 */
async function pump($: EngineInterface) {
  if (pumping) return
  pumping = true
  try {
    for (let n = 0; n < 100; n++) {
      const want = wanted
      if (!want || !current || (current.to.skin === want.skin && current.to.mode === want.mode && !(next?.due && next.on === current) && !(turning?.due && turning.on === current))) break
      const settles = current.to.skin === want.skin ? wantedAt + SETTLE_MS - (await $.clock.now()) : 0
      if (settles > 0) {
        await $.clock.sleep(settles)
        continue
      }
      try {
        await fly($, want)
        working = false
      } catch {
        working = false
        // no way to fly there: show it as the pane opens on it
        if (wanted === want) {
          await afresh($)
          break
        }
      }
    }
  } finally {
    pumping = false
  }
  await label($)
}

/** How much changes from one picture to another. */
function changed(a: Placed, b: Placed): number {
  let n = 0
  if (a.lines !== b.lines) a.lines.forEach((line, r) => {
    const was = b.lines[r] ?? ''
    if (line !== was) for (let c = Math.max(line.length, was.length) - 1; c >= 0; c--) n += Math.abs(shadeOf(line[c] ?? ' ') - shadeOf(was[c] ?? ' '))
  })
  return n
}

/** How many ms from now on, of up to `most` pictures, least changes in what is seen: in the seven pictures round that moment. */
function calmest(seen: End, ms: number, most: number): number {
  const round = 3
  const moves: number[] = []
  let last = seen(-round * ms + ms / 4)
  for (let k = 1 - round; k <= most + round; k++) {
    const next = seen(k * ms + ms / 4)
    moves.push(changed(next, last))
    last = next
  }
  let best = 0
  let least = Infinity
  for (let k = 0; k <= most; k++) {
    const sum = moves.slice(k, k + 2 * round).reduce((p, q) => p + q, 0)
    if (sum < least * 0.97) { // (no later than it has to, for next to nothing)
      least = sum
      best = k
    }
  }
  return best * ms
}

/** Forgets all that is up: the next fetch opens the pane on the state it is in. */
async function afresh($: EngineInterface) {
  changes.clear()
  current = null
  await label($)
  await update($, stage, s => (s.layers.length ? { layers: [], turn: s.turn + 1 } : { ...s, turn: s.turn + 1 }))
}

/** A leg with something before it: what is still up as it takes over. */
const joinedTo = (leg: Leg, before: Part[]): Going => ({ leg: { ...leg, parts: [...before, ...leg.parts], again: leg.again === undefined ? undefined : leg.again + before.reduce((n, p) => n + p.n, 0) }, from: 0 })

/** What it is just doing, and then all of a rest (see `resting`). */
function restsFrom(course: Course, { leg, from }: Going, length: number, ms: number): Going {
  const before = Math.min(from, BEFORE), until = Math.max(lengthOf(leg), from + 1)
  const rest = resting(course, since(leg, until, length), length, ms, Math.random)
  if (!rest) return { leg, from }
  const parts = between(leg, from - before, until, length)
  return { leg: { ...rest.leg, parts: [...parts, ...rest.leg.parts], again: rest.leg.again! + until - from + before }, from: before }
}

/** What it is just doing, and then all that it does for a while (see `whole`). */
function busyFrom(course: Course, { leg, from }: Going, length: number, ms: number, at: number): Going {
  const before = Math.min(from, BEFORE), until = Math.max(lengthOf(leg), from + 1), parts = between(leg, from - before, until, length)
  return { leg: whole(course, { ...since(leg, until, length), parts }, past, at - before * ms, length, ms, Math.random), from: before }
}

/** Works out one flight and sends it on its way; comes back once the app has it, or without one if by then something else is wanted. */
async function fly($: EngineInterface, want: { skin: string; mode: Mode }) {
  const was = current!
  const within = (ms: number, p: Promise<void>) => Promise.race([p.then(() => true), $.clock.sleep(ms).then(() => false)])
  // what is up has its own time only once the app has it
  if (!(await within(UNSEEN_MS, was.fetched))) return afresh($)
  // What comes to an end of its own is seen through to there on the way back to "idle", and on a tour: the flock lifts
  // off just as the last of it has gone. (For one held on it to watch, that is the next time it has. One that can't be
  // caught any more is left as it opens again, not seen a second time.)
  let end = -Infinity
  // the flight from there to "idle" is a longer one, and takes longer to work out
  const home = want.mode === 'idle' && ends(was) !== null
  // (as is one that goes round once more on its way)
  // (or it stays what it is, and has another face)
  const turns = want.skin === was.to.skin && want.mode === was.to.mode && turning?.due && turning.on === was ? turning : null
  const whirls = turns?.way ? 0 : want.skin === was.to.skin && !was.to.film.near.includes(want.mode) ? (was.to.film.whirls ?? 0) : 0
  const more = !(await allSkins($))[want.skin]?.modes[want.mode].course ? 0 : want.mode === 'idle' ? REST_MS : BUSY_MS
  const need = () => (home || whirls ? work * LONGER : work) + more
  const over = want.skin === was.to.skin && want.mode === 'idle' || tour ? ends(was) : null
  if (over !== null) {
    const soon = () => need() + TRIP_MS + FETCH_MS / 2 + LEAD + 40
    const round = was.to.play.loop.length * was.to.film.ms
    const now = await $.clock.now()
    const rounds = Math.ceil((now + soon() - over) / round)
    end = rounds <= 0 ? over : now > over + round / 2 ? over + rounds * round : -Infinity
    for (let t = now; t < end - soon() - 100; t = await $.clock.now()) {
      await $.clock.sleep(Math.min(150, end - soon() - t))
      if (wanted !== want) return
    }
  }
  let started = await $.clock.now()

  // ---- when: just after the next fetch ----
  // (what comes next on its course, just as it has come to that)
  const join = want.skin === was.to.skin && want.mode === was.to.mode && next?.due && next.on === was ? next : null
  const takes = () => join?.takes ?? need()
  let at = Math.max(Math.max(started + takes() + TRIP_MS, lastFetch + FETCH_MS) + LEAD + 40, was.over ? was.when.at + TURN_MS + Math.max(0, (was.flight?.lands ?? 0) - USUAL) : 0, end)
  if (join) {
    // (too late for it: when its round comes to that place again)
    const { ms, round } = was.to.film as { ms: number; round: number }
    let late = 0
    const again = was.to.way!.leg, lasts = again.again === undefined ? round : lengthOf(again) - again.again // (a long swim: as it ends the next time)
    while ((join.unseen ? join.hands : join.at) + late < at) late += lasts * ms
    at = join.unseen ? join.hands + late : late ? join.at + late : join.hands < at ? join.at - Math.floor((join.at - at) / ms) * ms : join.hands
    join.at += late
    for (const m of join.marks) m.at += late
    for (let t = started; t < at - AHEAD_MS - 2 * takes(); t = await $.clock.now()) {
      await $.clock.sleep(Math.min(500, at - AHEAD_MS - 2 * takes() - t))
      if (wanted !== want) return
    }
    started = await $.clock.now() // (what counts from here on is how long the work takes)
  }
  if (turns?.way) at = leavesAt(was, turns.way, at)
  // (one that only shifts waits until it has come to rest)
  if (was.to.push && want.skin === was.to.skin && was.to.film.near.includes(want.mode)) at = Math.max(at, was.when.at + was.to.begin + GLIDE * was.to.film.ms)
  let births = end !== -Infinity
  const first = ends(was)
  if (!births && first !== null && at > first - CLOSING_MS) {
    // Anything else doesn't wait for such an end. But when that has all but come, there is next to nothing left to fly with: so it, too,
    // comes out of the hole. And as it only just opens again, it is given until there is enough of it.
    const { ms, gone } = was.to.film
    const n = was.to.play.loop.length
    const past = (((at - first) % (n * ms)) + n * ms) % (n * ms) // since all was gone last
    const next = n * ms - past
    const opened = (((gone!.opens ?? 0) - gone!.frame + n) % n) * ms
    if (next >= 0 && next < CLOSING_MS) at += next
    else if (past > gone!.none * ms - COMES && past < opened) at += opened - past
    births = next < CLOSING_MS || past <= gone!.none * ms - COMES
  }
  // What is up and what takes over from it are always a few pictures apart: so it sets off when least moves, if it can wait for that.
  // (Not from what is still in the air, nor from what has its own time.)
  if (!join && !turns?.way && !births && end === -Infinity && (!was.flight || at >= was.when.at + was.flight.lands)) at += calmest(endAt(was, at), was.to.film.ms, 24)
  await settle($, was, at)
  // ---- where to, and through what ----
  working = true
  const when = { at }
  // (only states that look much the same have one and the same course)
  const same = want.skin === was.to.skin && was.to.way && (want.mode === was.to.mode || was.to.film.near.includes(want.mode)) ? was.to.film.course : undefined
  // between two states that look much the same, and with nothing in the air, it only shifts
  const level = !was.flight || was.flight.shifts || at >= was.when.at + was.flight.lands
  const near = level && want.skin === was.to.skin && was.to.film.near.includes(want.mode)
  const goes: Going | null = !same ? null : join ? joinedTo(join.leg, between(was.to.way!.leg, placeAt(was, at), placeAt(was, join.at), was.to.film.round!)) : was.to.way!.leg.again !== undefined ? leaves(same, was.to.way!.leg, placeAt(was, at + SHIFTED)) : { leg: was.to.way!.leg, from: placeAt(was, at + SHIFTED) }
  const rests = goes && !join && want.mode === 'idle' && !tour // (it comes to rest: all of that at once, see `resting`)
  const busy = goes && !join && want.mode !== 'idle' && !tour // (or it goes on with what it is at, and has all that comes next with it, too)
  const to = await restOf($, want.skin, want.mode, when, 0, was.to.mode, rests ? restsFrom(same!, goes, was.to.film.round!, was.to.film.ms) : busy ? busyFrom(same!, goes, was.to.film.round!, was.to.film.ms, at) : goes, !join && !near, turns ? { face: turns.face, opens: turns.way?.opens } : undefined)
  if (!to) throw new Error('nothing to fly to')
  const [from, into]: [End, End] = [endAt(was, at), ms => frameOf(to, ms)]
  if (to.way?.glides && want.skin === was.to.skin && was.to.mode === 'talking') to.push = pushOf(from, into)
  const worked = async <T,>(steps: Generator<void, T, void>): Promise<T | undefined> => {
    for (;;) {
      const step = steps.next()
      if (step.done) return step.value
      await $.clock.sleep(0) // let the session's other work run between steps
      if (wanted !== want) return undefined
    }
  }
  // (and a clip begins with the very picture that the round has come to: it just takes over, all in the same drawings, on one clock)
  const left = `${want.skin} ${pictured((await allSkins($))[want.skin], was.to.mode)}`, way = wayOf(left)
  const drawn = turns?.way && turns.frames ? along(turns.frames, turns.way, to, into) : null
  const f = join ? null : drawn ?? (near ? await worked(shift(from, into)) : null) ?? (wanted === want ? await worked(murmuration(from, into, whirls && !births ? way : flown++, FRAME, births ? born++ : 0, (births && home) || (whirls && !births) ? LONG : undefined, { from: level ? was.to.film.behind : undefined, into: to.film.behind }, births ? 0 : whirls)) : undefined)
  if (f === undefined) return
  if (f) to.begin = f.lands
  const plan = f ? { begin: f.lands, on: Math.max(60, f.lands - UNDER_MS), ...(to.push ? { thrown: Array.from({ length: GLIDE }, (_, k) => thrown(to.push!, k)) } : {}) } : { begin: 0, on: 0, letters: LETTERS.takeoff }
  const stays = await worked(to.film.areas ? asideSteps(to.film.frames, to.film.areas, to.play, to.film.ms, to.look, plan, undefined, to.film.flares, to.film.water) : loopSteps(to.film.frames, to.play, to.film.ms, to.look, plan))
  if (!stays) return
  const flying = !f ? [] : drawn ? wayDrawings(turns!.frames!, f.ms, to.look, f.length, turns!.way!.after, was.to.film.water && { of: was.to.film.frames, water: was.to.film.water, since: at - was.when.at - was.to.begin }) : f.shifts ? shiftDrawings(f.frames, f.ms, to.look, f.length) : flightDrawings(f.frames, f.ms, to.look, (was.to.film.bloom + to.film.bloom) / 2, f.length, f.still, undefined, f.behind && { ...f.behind, lands: f.lands, ...(was.to.film.water ? { water: { ...was.to.film.water, since: at - was.when.at - was.to.begin } } : {}) })
  if (!stays.length || (f && !flying.length)) throw new Error('too large to draw')
  const ready = await $.clock.now()
  // (a long swim is worked out at leisure, and tells nothing about the rest)
  if (!join?.takes) work = Math.round(Math.max(work * 0.8, (Math.max(0, ready - started - (join ? 0 : more)) / ((births && home) || whirls ? LONGER : 1)) * 1.2 + 20))

  // ---- up it goes, no earlier than it must: until then another state may still be wanted. And not before the
  // flight it sets off from has covered all that was there before that: so no more than the two are ever up. ----
  const due = Math.max(was.over ? was.when.at + COVERED_MS : 0, was.over || join ? at - (join ? AHEAD_MS : LEAD + TRIP_MS + 200) : 0)
  if (ready < due) await $.clock.sleep(due - ready)
  if (wanted !== want) return
  const change = changeOf(when, to, stays, f, flying, true)
  current = change
  if (f && whirls && !births) ways.set(left, way + 1) // (only now: one that was worked out in vain doesn't use up its turn)
  const now = await $.clock.now()
  // of a loop in many drawings, only those with a turn until it has been covered (and a while longer, should that be late; as well as those whose turn is only just over, for the app may be behind)
  const needed = (l: Layer) => {
    const since = was.when.at + (l.part < was.stays ? was.to.begin : 0) // a flight's own are timed from its takeoff
    return l.change !== was.id || (was.drawings[l.part]!.seen?.(now - since - LAGS_MS, at - since + LAGS_MS) ?? true)
  }
  await update($, stage, s => ({ ...s, layers: [...inSight(s.layers.length ? s.layers : layersOf(was), now).filter(needed), ...layersOf(change)] }))
  const kept = new Set((await read($, stage)).layers.map(l => l.change))
  for (const id of changes.keys()) if (!kept.has(id)) changes.delete(id)
  await label($)
  if (!(await within(UNSEEN_MS, change.fetched))) return afresh($)
  $.clock.after(Math.max(0, when.at + (f ? f.length : COVERED_MS) + AFTER_MS - (await $.clock.now())), () => tidy($, change))
  if (to.face !== undefined) await turnOn($, change)
  if (to.way) {
    change.marks = join ? join.marks : same && was.to.way!.leg.again === undefined ? was.marks.filter(m => m.at > at) : []
    if (rests || busy || (!same && to.way.leg.parts.length)) {
      const { course, ms } = to.film
      change.marks = marksOf(course!, to.way.leg, when.at + to.begin - (to.way.from + (to.way.glides ? ahead(course!) : 0)) * ms, ms).filter(m => m.at > at)
    }
    for (const m of change.marks) $.clock.after(Math.max(0, m.at - now), () => (current === change ? settle($, change, m.at) : undefined))
    await goOn($, change)
  }
}

/** A way drawn beforehand as a flight: it comes to a loop that begins as it lands. */
function along(frames: string[], { lands }: Way, to: Loop, into: End): Flight {
  const { ms, place } = to.film, down = lands * ms, length = (frames.length - 1) * ms, placed = new Map<number, Placed>()
  const at = (i: number) => placed.get(i) ?? (placed.set(i, place(frames[i]!)), placed.get(i)!)
  return { frames: [], ms, length, lands: down, at: t => (t < length ? at(Math.max(0, Math.floor(t / ms + 1e-6))) : into(t - down)), shifts: true }
}

/** Once a flight is down, takes away it and all it covered (unless another has set off from it since: then that takes all away). */
async function tidy($: EngineInterface, c: Change) {
  if (current !== c) return
  await update($, stage, s => ({ ...s, layers: layersOf(c).slice(0, c.stays) }))
  for (const id of changes.keys()) if (id !== c.id) changes.delete(id)
}

// ---- surfaces that don't fly: VS Code and the phone apps ----
//
// Whether they draw one drawing see-through over another is not known, so there every state is one
// drawing on its own background, and a new one fades in over the old inside itself, from the pose
// that was showing (see carryOver).

/** Whether the pane has been drawn on such a surface. */
let plainSeen = false
/** When its first drawing went up. */
let plainAt: number | undefined

async function crossFade($: EngineInterface, before: { skin: string; mode: Mode }, skin: string, mode: Mode) {
  const now = await $.clock.now()
  let id = 0
  const s = await read($, plain)
  const top: PlainLayer = s.layers[s.layers.length - 1] ?? { id: 0, ...before, start: 0, at: plainAt ?? now }
  if (top.skin === skin && top.mode === mode) return
  const all = await allSkins($)
  const art = all[skin] ? await svgFor($, skin, all[skin]!, mode).catch(() => null) : null
  const old = all[top.skin] ? await svgFor($, top.skin, all[top.skin]!, top.mode).catch(() => null) : null
  const showing = old?.frames.length ? frameAt(top, old, now) : null
  const start = art?.frames.length && old && showing !== null ? closest(placeLoop(old.frames, FRAME)(old.frames[showing]!), art, placeLoop(art.frames, FRAME)) : 0
  await update($, plain, was => {
    id = was.next
    const layer: PlainLayer = { id, skin, mode, start, at: now, ...(showing !== null ? { carry: { skin: top.skin, mode: top.mode, frame: showing } } : {}) }
    return { next: id + 1, layers: [...(was.layers.length ? was.layers : [top]).slice(-3), layer] }
  })
  $.clock.after(1000, () => update($, plain, was => (was.layers.some(l => l.id < id) ? { ...was, layers: was.layers.filter(l => l.id >= id) } : was)))
}

/** Which frame a loop that started on `start` at `at` is on at a time. */
function frameAt(l: { start: number; at: number }, art: Art, t: number) {
  return (((l.start + Math.floor(Math.max(0, t - l.at) / art.ms + 1e-6)) % art.count) + art.count) % art.count
}

/** Such a layer's drawing: a loop started on its own frame, over what the one under it was showing when it came in. */
async function plainSvg($: EngineInterface, l: PlainLayer, art: Art, box: { width: number; height: number }): Promise<string> {
  const own = svgFrom(art, l.start)
  if (!l.carry) return own
  const all = await allSkins($)
  const fs = all[l.carry.skin]
  const from = fs ? await svgFor($, l.carry.skin, fs, l.carry.mode).catch(() => null) : null
  if (!from?.frames.length) return own
  // the old loop runs on for the length of the fade, then holds
  const k = Math.min(from.count, Math.ceil(FADE_MS / from.ms) + 1)
  const frames = Array.from({ length: k }, (_, i) => from.frames[(l.carry!.frame + i) % from.count]!)
  return carryOver(own, from.svg, frames, from.ms, box) ?? own
}

/** The frame of a loop closest to a pose on the same character grid (frame 0 for any other pose). */
function closest(pose: Placed, art: Art, place: (frame: string) => Placed): number {
  const p0 = place(art.frames[0] ?? '')
  const dc = (pose.ox - p0.ox) / (6 * p0.s)
  const dr = (pose.oy - p0.oy) / (12 * p0.s)
  if (Math.abs(pose.s - p0.s) > 1e-6 || Math.abs(dc - Math.round(dc)) > 0.01 || Math.abs(dr - Math.round(dr)) > 0.01) return 0
  const g = grid(art)
  const cols = colsOf(art)
  const rows = Math.max(...g.map(f => f.length / cols))
  const target = new Uint8Array(rows * cols)
  pose.lines.forEach((line, r) => {
    const y = r + Math.round(dr)
    if (y < 0 || y >= rows) return
    for (let c = 0; c < line.length; c++) {
      const x = c + Math.round(dc)
      if (x < 0 || x >= cols || line[c] === ' ') continue
      target[y * cols + x] = shadeOf(line[c]!)
    }
  })
  let best = 0
  let bestScore = Infinity
  g.forEach((f, j) => {
    let score = 0
    for (let k = 0; k < target.length && score < bestScore; k++) score += Math.abs((f[k] ?? 0) - target[k]!)
    if (score < bestScore) {
      bestScore = score
      best = j
    }
  })
  return best
}

const grids = new WeakMap<Art, Uint8Array[]>()
const colsOf = (art: Art) => art.frames.reduce((n, f) => Math.max(n, ...f.split('\n').map(l => l.length)), 1)

/** Each frame as one brightness per character cell, for comparing poses. */
function grid(art: Art): Uint8Array[] {
  let g = grids.get(art)
  if (!g) {
    const cols = colsOf(art)
    g = art.frames.map(f => {
      const lines = f.split('\n')
      const cells = new Uint8Array(lines.length * cols)
      lines.forEach((line, y) => {
        for (let x = 0; x < line.length; x++) {
          cells[y * cols + x] = shadeOf(line[x]!)
        }
      })
      return cells
    })
    grids.set(art, g)
  }
  return g
}

/** A plain sheet of one color: the still backing under every layer. */
function sheet(color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="100%" height="100%" preserveAspectRatio="none"><rect width="1" height="1" fill="${color}"/></svg>`
}

/** A loop's SVG, started in the middle of one of its frames. */
const svgFrom = (art: Art, start: number) => (start ? startedAt(art.svg, start * art.ms + art.ms / 2) : art.svg)

// ---- skins: hand-drawn ones, plus baked ones found in ascii/<name>/skin.json ----

let bakedList: Promise<Record<string, Skin>> | null = null

function bakedSkins($: EngineInterface): Promise<Record<string, Skin>> {
  if (!bakedList) {
    bakedList = (async () => {
      const found: Record<string, Skin> = {}
      const entries = await $.fs.list(`${$.plugin.root}/ascii`).catch(() => [])
      for (const entry of entries) {
        if (entry.kind !== 'dir') continue
        const text = await $.fs.read(`${$.plugin.root}/ascii/${entry.name}/skin.json`).catch(() => null)
        if (!text) continue
        try {
          found[entry.name] = JSON.parse(text) as Skin
        } catch {
          // a skin being written right now; it shows on the next look
        }
      }
      return found
    })()
  }
  return bakedList
}

// ---- one color scheme for every skin: the monkey's, kept in theme.json ----

type Theme = { background: string; ink: string; ink2: string; colors: Record<Mode, string> }

const MONKEY_THEME: Theme = {
  background: '#04110b',
  ink: '#bdf7c8',
  ink2: '#2c6a43',
  colors: { idle: '#bdf7c8', thinking: '#c9b3ff', talking: '#9eecc8', tool: '#ffc48a', done: '#b5ef9a' },
}

let themeCache: Promise<Theme> | null = null

function readTheme($: EngineInterface): Promise<Theme> {
  themeCache ??= $.fs
    .read(`${$.plugin.root}/theme.json`)
    .then(text => {
      const t = JSON.parse(text) as Partial<Theme>
      return { ...MONKEY_THEME, ...t, colors: { ...MONKEY_THEME.colors, ...(t.colors ?? {}) } }
    })
    .catch(() => MONKEY_THEME)
  return themeCache
}

async function editTheme($: EngineInterface, change: (t: Theme) => void) {
  const t = structuredClone(await readTheme($))
  change(t)
  await $.fs.write(`${$.plugin.root}/theme.json`, JSON.stringify(t, null, 2) + '\n')
  forget()
  await update($, rev, n => n + 1)
}

/** Every skin, hand-drawn or baked, in the one color scheme. */
async function allSkins($: EngineInterface): Promise<Record<string, Skin>> {
  const theme = await readTheme($)
  const all: Record<string, Skin> = { ...drawnSkins, ...(await bakedSkins($)) }
  const themed: Record<string, Skin> = {}
  for (const [name, skin] of Object.entries(all)) {
    const modes = {} as Record<Mode, SkinMode>
    for (const m of MODES) modes[m] = { ...skin.modes[m], color: theme.colors[m], ink: theme.ink, ink2: theme.ink2 }
    themed[name] = { ...skin, background: theme.background, modes }
  }
  return themed
}

/** The state whose loop is played for a state: its own, or the one it goes on as (see `as` in skins.ts). */
const pictured = (skin: Skin | undefined, mode: Mode): Mode => skin?.modes[mode].as ?? mode

/** The states of a skin that have a picture of their own: the others would only show another's again. */
const ownStates = (skin: Skin | undefined) => MODES.filter(m => pictured(skin, m) === m)

async function currentSkin($: EngineInterface): Promise<string> {
  const all = await allSkins($)
  const chosen = await read($, skinName)
  if (chosen && all[chosen]) return chosen
  if (all[configured]) return configured
  return all[defaultSkin] ? defaultSkin : 'robot'
}

/** Forget every cached frame, skin and drawing, and all that is up: after a bake or a change of colors. */
function forget() {
  bakedList = null
  themeCache = null
  loaded.clear()
  built.clear()
  widths.clear()
  reels.clear()
  changes.clear()
  current = null
}

// ---- frames and SVGs ----

const loaded = new Map<string, Promise<string[] | null>>()

/** One read answers with no more than this many bytes; asked for more, it answers with nothing but an error. */
const ONE_READ = 4 * 1024 * 1024

/** All the text of a file, however long: what is too long for one read comes in parts. (Those are counted in bytes; baked frames have no character of more than one, so none is cut in two.) */
async function readAll($: EngineInterface, path: string): Promise<string> {
  try {
    return await $.fs.read(path)
  } catch {
    // It isn't there, or it is too long: then its beginning can be read all the same.
    const parts: string[] = []
    for (let part = await $.fs.read(path, { offset: 0, length: ONE_READ }); part; part = await $.fs.read(path, { offset: parts.length * ONE_READ, length: ONE_READ })) parts.push(part)
    return parts.join('')
  }
}

function readFrames($: EngineInterface, path: string): Promise<string[] | null> {
  let reading = loaded.get(path)
  if (!reading) {
    reading = readAll($, path).then(
      text => text.split('\f'),
      () => {
        loaded.delete(path)
        return null
      },
    )
    loaded.set(path, reading)
  }
  return reading
}

/** Every size of a mode's frames: the baked files, or a hand-drawn skin's own frames. */
async function allSizes($: EngineInterface, mode: Mode, look: SkinMode): Promise<{ width: number; frames: string[] }[]> {
  const out: { width: number; frames: string[] }[] = []
  if (look.stream) {
    for (const [name, w] of look.stream.sizes) {
      const frames = await readFrames($, `${$.plugin.root}/${look.stream.dir}/${mode}-${name}.txt`)
      if (frames && frames.length > 0) out.push({ width: w, frames })
    }
  }
  if (out.length === 0) {
    out.push({ width: 0, frames: look.frames })
    for (const [key, frames] of Object.entries(look.sizes ?? {})) out.push({ width: Number(key), frames })
  }
  return out
}

type Art = { svg: string; frames: string[]; ms: number; count: number }

const built = new Map<string, Promise<Art | null>>()
const widths = new Map<string, Promise<number>>()

function lookOf(skin: Skin, mode: Mode): SvgLook {
  const look = skin.modes[mode]
  const ink = look.ink ?? look.color
  const faint = look.ink2 ?? look.color
  const mid = '#' + rgb(faint).map((v, i) => hex((v + (rgb(ink)[i] ?? v)) / 2)).join('')
  return { background: skin.background, ink, mid, faint, ramp: null, glow: look.ramp ? GLOW : 0, fade: FADE_MS }
}

/** The one frame size every state of a skin fits at, so a change of state keeps the same character grid. */
function skinWidth($: EngineInterface, name: string, skin: Skin): Promise<number> {
  let w = widths.get(name)
  if (!w) {
    w = Promise.all(
      // (a state without a picture of its own has none to measure)
      ownStates(skin).map(async mode => {
        const best = bestSvg(await allSizes($, mode, skin.modes[mode]), skin.modes[mode].msPerFrame ?? speed, lookOf(skin, mode))
        return best ? best.width : Infinity
      }),
    ).then(ws => Math.min(...ws))
    widths.set(name, w)
  }
  return w
}

function svgFor($: EngineInterface, name: string, skin: Skin, mode: Mode): Promise<Art | null> {
  const key = `${name}/${mode}`
  let art = built.get(key)
  if (!art) {
    const look = skin.modes[mode]
    const ms = look.msPerFrame ?? speed
    art = Promise.all([allSizes($, mode, look), skinWidth($, name, skin)]).then(([sizes, cap]) => {
      const fitting = sizes.filter(s => s.width <= cap)
      const pool = fitting.length > 0 ? fitting : sizes
      const best = bestSvg(pool, ms, lookOf(skin, mode))
      if (!best) return null
      const frames = (pool.find(s => s.width === best.width)?.frames ?? []).filter((_, i) => i % best.every === 0)
      return { svg: best.svg, frames, ms: ms * best.every, count: Math.max(1, frames.length) }
    })
    built.set(key, art)
  }
  return art
}

/** A loop as the desktop app plays it: each frame once, and the order they are shown in. */
type Film = { frames: string[]; near: Mode[]; /** What is behind it is written in these (see skins.ts). */ behind?: string; /** Where it moves, if the rest stands still (see skins.ts). */ areas?: Area[]; flares?: Flares; water?: Water; whirls?: number; /** Its course, and how many frames a round of that has. */ course?: Course; round?: number; /** How many frames of it are seen once (see `once` in skins.ts). */ once: number; order: number[]; ms: number; dance: Dance | null; storm?: SkinMode['storm']; /** The frames, in the order they come, by which all has gone and on which it begins, and for how many there is nothing. */ gone?: NonNullable<SkinMode['gone']> & { none: number }; place: (frame: string) => Placed; /** How wide its glow is, in pixels. */ bloom: number }

const reels = new Map<string, Promise<Film | null>>()

/** A state's loop at the size its skin is drawn at there (a loop may take several drawings, so it need not be the size that fits one). */
function filmOf($: EngineInterface, name: string, skin: Skin, mode: Mode, take = 0, flip = false): Promise<Film | null> {
  const key = `${name}/${mode}/${take}${flip ? '/mirror' : ''}`
  let film = reels.get(key)
  if (!film) {
    film = (async () => {
      const look = skin.modes[mode], its = look.faces?.[take - 1]
      const sizes = await allSizes($, mode, look)
      // `draw` may be a size that is only for here, too long for one drawing
      const path = skin.draw && look.stream ? `${$.plugin.root}/${look.stream.dir}/${mode}-${skin.draw}` : null
      const long = path && ((take ? await readFrames($, `${path}-${take + 1}.txt`) : null) ?? (await readFrames($, `${path}.txt`)))
      const seen = long && (look.plays?.flatMap(([from, to]) => long.slice(from, to)) ?? long)
      if (seen) sizes.push({ width: -1, frames: flip ? mirror(seen, skin.draw!) : seen })
      const drawn = long ? -1 : await skinWidth($, name, skin)
      const best = sizes.find(s => s.width === drawn) ?? sizes.filter(s => s.width <= drawn).sort((a, b) => b.width - a.width)[0] ?? sizes[0]
      if (!best?.frames.length) return null
      const frames = look.dance ? best.frames : [...new Set(best.frames)]
      const at = new Map(frames.map((f, i) => [f, i]))
      const lay = placeLoop(best.frames, FRAME)
      // baked files have every frame; shorter versions of a loop don't come to the same end
      const gone = long ? look.gone : undefined
      const nothing = gone && best.frames[gone.frame]
      let none = 0 // for how many frames there is nothing
      while (gone && none < best.frames.length && best.frames[(gone.frame + none) % best.frames.length] === nothing) none++
      const { ox, oy } = lay('')
      const hole = gone && { x: ox + gone.at[0] * (FRAME.width - 2 * ox), y: oy + gone.at[1] * (FRAME.height - 2 * oy) }
      const place = (frame: string): Placed => (hole && frame === nothing ? { ...lay(frame), hole } : lay(frame))
      return { frames, near: look.near ?? [], behind: look.behind, areas: long ? (its?.areas ?? look.areas) : undefined, flares: long ? look.flares : undefined, water: long ? (its?.water ?? look.water) : undefined, whirls: look.whirls, once: long ? (look.once ?? 0) : 0, storm: long ? look.storm : undefined, gone: gone && { ...gone, none }, order: best.frames.map(f => at.get(f)!), ms: look.msPerFrame ?? speed, dance: look.dance ?? null, place, bloom: (FRAME.width - 2 * (place('').ox - 6 * place('').s)) / 40 }
    })()
    reels.set(key, film)
  }
  return film
}

/**
 * What a state with a course shows (see course.ts): from a place on it on, or, if there is none to go on from, from anywhere in any of
 * its rounds. Only what is still to come of the clip is put in, with the round it ends in.
 */
async function courseOf($: EngineInterface, skin: Skin, mode: Mode, way: Going | null, glides: boolean, back = false): Promise<Pick<Loop, 'film' | 'play' | 'way'> | null> {
  const look = skin.modes[mode]
  const { course, stream } = look
  if (!course || !stream) return null
  const file = async (k: number): Promise<string[] | null> => {
    const c = course.clips[k - course.rounds]
    // (while it thinks it doesn't hide: what stands for that there is its round, as it goes on)
    if (c?.kind === 'hide' && mode !== 'idle') {
      const plain = await file(c.from)
      return plain && Array.from({ length: c.n }, (_, i) => plain[(c.at + i) % plain.length]!)
    }
    return readFrames($, `${$.plugin.root}/${stream.dir}/${mode}-${skin.draw}${k ? `-${k + 1}` : ''}.txt`)
  }
  const cols = skin.draw!
  let round: string[] | null
  // on a tour it hides and hunts as soon as it has landed, not when it happens to come to that: all in one, so on one clock
  const hunt = !way && glides && tour ? hunting(course, past.flip, Math.random) : null
  if (hunt) way = { leg: hunt, from: 0 }
  if (!way) {
    // at rest, all of that at once: so nothing has to take over from anything else until it hides (see `resting`)
    const often = back ? FACES.back : FACES.any
    const rests = flies && mode === 'idle' && !tour ? restsOn(course, Math.random, often) : undefined
    const k = rests ?? anyRound(course, Math.random, often)
    round = await file(k)
    if (!round) return null
    // it still faces the way it did when it was last seen: only a turn changes that
    way = { leg: { parts: [], round: k, flip: past.flip, into: glides ? lively(round, Math.random) : Math.floor(Math.random() * round.length) }, from: 0 }
    let rest = null as ReturnType<typeof resting>
    for (let i = 0; rests !== undefined && i < 6 && !(rest && rest.n <= LANDS); i++) {
      const from: Leg = { ...way.leg, into: lively(round, Math.random, goesFrom(course, rests, look.msPerFrame ?? speed)) }
      const other = resting(course, from, round.length, look.msPerFrame ?? speed, Math.random, 10)
      if (other && (!rest || other.n < rest.n)) rest = other
      await $.clock.sleep(0)
    }
    if (rest) way = { leg: rest.leg, from: 0 }
    // and while it is busy all that it does for a while
    else if (flies && mode !== 'idle' && !tour) way = { leg: whole(course, way.leg, past, (await $.clock.now()) + LEAD, round.length, look.msPerFrame ?? speed, Math.random), from: 0 }
  } else round = await file(way.leg.round)
  if (!round) return null
  const length = round.length
  // of what it has been through already, only a little is still asked for (see BEFORE)
  // (nor of one that goes on again and again, which it is given from its beginning)
  const gone = way.leg.again !== undefined ? 0 : way.leg.parts.length ? Math.max(0, way.from - BEFORE) : way.from
  const leg = since(way.leg, gone, length)
  const from = leg.parts.length ? way.from - gone : 0
  if (!leg.parts.length) leg.into = (leg.into + way.from - gone) % length
  const films = new Map<number, string[]>([[leg.round, round]])
  const need = [...leg.parts.map(p => p.file), ...(leg.parts.length && from < BEFORE ? [shown(course, leg, -1, length).file] : [])]
  for (const k of need) {
    if (films.has(k)) continue
    const frames = await file(k)
    if (!frames) throw new Error('a film of its course is missing')
    films.set(k, frames)
  }
  const mirrored = new Map<string, string>()
  const seen = ({ file: k, frame, flip }: ReturnType<typeof shown>) => {
    const text = films.get(k)![frame]!
    if (!flip) return text
    const id = `${k}/${frame}`
    let other = mirrored.get(id)
    if (other === undefined) mirrored.set(id, (other = mirror([text], cols)[0]!))
    return other
  }
  /** All that `what` shows from one place to another. */
  const run = async (what: Leg, a: number, b: number) => {
    const frames: string[] = []
    for (let k = a; k < b; k++) {
      frames.push(seen(shown(course, what, k, length)))
      if (k % 300 === 299) await $.clock.sleep(0) // let the session's other work run in between
    }
    return frames
  }
  const until = lengthOf(leg)
  if (leg.again !== undefined) {
    // a long swim: each frame of each film but once, however often it is on
    const nth = new Map<string, number>(), frames: string[] = [], order: number[] = []
    const all: ReturnType<typeof shown>[] = []
    for (const p of leg.parts) {
      const hides = mode === 'idle' && course.clips[p.file - course.rounds]?.kind === 'hide' // (while it thinks it is all there: see `file`)
      for (let k = p.at; k < p.at + p.n; k++) {
        const frame = p.file < course.rounds ? k % length : k
        all.push({ file: p.file, flip: p.flip, frame: hides && frame >= HIDDEN_FROM && frame < films.get(p.file)!.length - HIDDEN_TO ? frame - ((frame - HIDDEN_FROM) % 3) : frame })
      }
    }
    const key = ({ file, flip, frame }: (typeof all)[number]) => (file * 2 + (flip ? 1 : 0)) * 10_000 + frame
    const keys = all.map(key), first = new Map(keys.map((k, i) => [k, all[i]!]))
    // (film by film, each from its beginning: so a drawing has a stretch of one, and there are few hand-overs)
    for (const k of [...first.keys()].sort((a, b) => a - b)) {
      nth.set(String(k), frames.push(seen(first.get(k)!)) - 1)
      if (frames.length % 300 === 0) await $.clock.sleep(0)
    }
    for (const k of keys) order.push(nth.get(String(k))!)
    // (every film is as wide as its grid by one line of its first picture, which may not be among these)
    if (!frames.some(f => f.split('\n').some(l => l.length >= cols))) {
      const i = frames.findIndex(f => f.split('\n').some(l => !l.trim()))
      if (i >= 0) frames[i] = frames[i]!.split('\n').map(l => (l.trim() ? l : ' '.repeat(cols))).join('\n')
    }
    const place = placeLoop(frames, FRAME), { ox, s } = place('')
    return {
      film: { frames, near: look.near ?? [], course, round: length, once: 0, order, ms: look.msPerFrame ?? speed, dance: null, place, bloom: (FRAME.width - 2 * (ox - 6 * s)) / 40 },
      // (as it glides in, it passes some of them by)
      play: { intro: [...Array.from({ length: glides ? GLIDE : 0 }, (_, k) => order[from + glided(course, k)]!), ...order.slice(from + (glides ? GLIDE + ahead(course) : 0), leg.again)], loop: order.slice(leg.again) },
      way: { leg, from, glides, at: at => place(seen(shown(course, leg, at, length))) },
    }
  }
  const intro = await run(leg, from, until)
  const been = Math.max(0, from - until) // (so many frames of its round have been, too)
  const loop = await run({ ...leg, parts: [], into: 0 }, 0, length)
  const place = placeLoop(loop, FRAME)
  const { ox, s } = place('')
  // (the round from where it comes in, so that its first drawing has a full turn)
  const first = (leg.into + been) % length
  const last = [...loop.slice(first), ...loop.slice(0, first)]
  const order = Array.from({ length }, (_, i) => intro.length + i)
  const frames = [...intro, ...last]
  // (as it glides in, it passes some of them by)
  const on = glides ? GLIDE + ahead(course) : 0
  const nth = (k: number) => (k < intro.length ? k : intro.length + ((k - intro.length) % length))
  const begins = Array.from({ length: glides ? GLIDE : 0 }, (_, k) => nth(glided(course, k)))
  for (let k = on; k < intro.length; k++) begins.push(k)
  const goes = Math.max(0, on - intro.length) % length
  return {
    film: { frames, near: look.near ?? [], course, round: length, once: 0, order, ms: look.msPerFrame ?? speed, dance: null, place, bloom: (FRAME.width - 2 * (ox - 6 * s)) / 40 },
    play: { intro: begins, loop: [...order.slice(goes), ...order.slice(0, goes)] },
    way: {
      leg,
      from,
      glides,
      at: at => place(seen(shown(course, leg, at, length))),
    },
  }
}
/** How many frames before the place it begins at may be asked for: those of a shift. */
const BEFORE = 80

const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) || 0)

// ---- tuning: the skin's settings file, ascii/<name>.json ----

type ModeSettings = Record<string, string | number | boolean | undefined>
type SkinSettings = {
  model?: string
  shape?: string
  background?: string
  fps?: number
  sizes?: number[][]
  defaults?: ModeSettings
  modes?: Partial<Record<Mode, ModeSettings>>
}

async function readSettings($: EngineInterface, skin: string): Promise<SkinSettings | null> {
  const text = await $.fs.read(`${$.plugin.root}/ascii/${skin}.json`).catch(() => null)
  if (!text) return null
  try {
    return JSON.parse(text) as SkinSettings
  } catch {
    return null
  }
}

async function editSettings($: EngineInterface, skin: string, change: (s: SkinSettings) => void) {
  const settings = (await readSettings($, skin)) ?? {}
  change(settings)
  await $.fs.write(`${$.plugin.root}/ascii/${skin}.json`, JSON.stringify(settings, null, 2) + '\n')
  await update($, rev, n => n + 1)
}

/** A skin-wide value: set on `defaults`, and cleared from each mode so it applies everywhere. */
function setDefault(s: SkinSettings, key: string, value: string | number | boolean) {
  s.defaults = { ...(s.defaults ?? {}), [key]: value }
  for (const m of MODES) if (s.modes?.[m]) delete s.modes[m]![key]
}

function setForMode(s: SkinSettings, mode: Mode, key: string, value: string | number | boolean) {
  s.modes = s.modes ?? {}
  s.modes[mode] = { ...(s.modes[mode] ?? {}), [key]: value }
}

const valueOf = (s: SkinSettings, mode: Mode, key: string, fallback: string | number | boolean) =>
  s.modes?.[mode]?.[key] ?? s.defaults?.[key] ?? fallback

/** Re-bakes a skin in the background, then swaps in the new frames. */
function bake($: EngineInterface, skin: string) {
  $.clock.after(0, async () => {
    const started = await $.clock.now()
    await update($, tune, t => ({ ...t, busy: true, status: `Baking ${skin} with Charlight…` }))
    const ran = await $.process
      .run(['node', `${$.plugin.root}/tools/bake-ascii.mjs`, `${$.plugin.root}/ascii/${skin}.json`, '--no-manifest'], {
        timeoutMs: 600_000,
      })
      .catch((err: unknown) => ({ exitCode: -1, stdout: '', stderr: String(err) }))
    const seconds = Math.round(((await $.clock.now()) - started) / 1000)
    forget()
    await update($, rev, n => n + 1)
    const tail = (ran.stderr || ran.stdout).trim().split('\n').slice(-2).join(' ')
    await update($, tune, t => ({
      ...t,
      busy: false,
      status: ran.exitCode === 0 ? `Baked ${skin} in ${seconds}s.` : `Bake failed: ${tail.slice(0, 300)}`,
    }))
  })
}

// A shape named like a hand-drawn skin (robot) gets its own name so it doesn't hide that skin.
const shapeSkin = (shape: string) => (shape in drawnSkins ? `${shape}-3d` : shape)

const NEW_SKIN_TEMPLATE = (shape: string): SkinSettings => ({
  shape,
  background: '#04110b',
  fps: 30,
  defaults: { ramp: 'donut', light: -25, lightY: 30, zoom: 1, ink: '#bdf7c8', ink2: '#2c6a43' },
  modes: {
    idle: { motion: 'float', loop: 4, fps: 20, color: '#bdf7c8', label: 'Idle' },
    thinking: { motion: 'swing', loop: 3.6, fps: 30, color: '#c9b3ff', label: 'Thinking' },
    talking: { motion: 'pulse', loop: 3, fps: 30, color: '#9eecc8', label: 'Writing' },
    tool: { motion: 'spin', loop: 3, fps: 30, color: '#ffc48a', label: 'Running' },
    done: { motion: 'bounce', loop: 2.5, fps: 30, color: '#b5ef9a', label: 'Done' },
  },
})

const opts = (values: (string | number)[], show?: (v: string) => string) =>
  values.map(v => ({ value: String(v), label: show ? show(String(v)) : String(v) }))
const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v.trim())

export const register: Register = (on, options) => {
  const o = (options ?? {}) as Options
  configured = o.skin ?? defaultSkin
  speed = Math.max(33, Number(o.speed) || 350)

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'avatar',
      description: 'Open the avatar pane; /avatar <skin> switches its look; /avatar show <state> holds one state to watch it; /avatar tour plays every state of one avatar after another; /avatar tune opens the tuner',
    })
    const saved = await $.store.get(STORE_SKIN)
    if (typeof saved === 'string') await update($, skinName, () => saved)
    const w = Number(await $.store.get(STORE_WIDTH))
    if (w >= 240 && w <= 1600) await update($, width, () => w)
    // A reload of the mod forgets the drawings that were up: the pane starts afresh from its state.
    await update($, stage, st => (st.layers.length ? { layers: [], turn: st.turn + 1 } : st))
    await update($, plain, st => (st.layers.length ? { ...st, layers: st.layers.slice(-1).map(({ carry: _, ...l }) => l) } : st))
    // It is loaded again when a turn that changed it ends: so what Claude was doing until just now is done, and that is to be seen.
    const was = await read($, doing)
    past.flip = was.flip
    const showed = (await read($, mood)).mode
    if (was.mode !== 'idle' || showed !== 'idle') {
      // (a copy of the mod from before this was written down left only what the pane showed)
      const ended = was.at ? was.mode !== 'idle' && (await $.clock.now()) - was.at < JUST_MS : showed !== 'idle'
      await setMood($, ended ? 'done' : 'idle')
      if (ended) await restSoon($)
    }
    void $.ui.open({ id: PANE, title: TITLE, columns: 80 })

    return next(e)
  })

  on('command.run', { command: 'avatar' }, async ($, e) => {
    const want = e.args.trim().toLowerCase().replace(/\bblack ?hole\b/g, 'black-hole')
    await $.ui.open({ id: PANE, title: TITLE, columns: 80 })
    const all = await allSkins($)
    const touring = tour > 0
    if (want === 'tour' || want.startsWith('tour ')) {
      const route = want.slice(4).trim().split(/[\s,>]+/).filter(Boolean)
      const unknown = route.find(name => !all[name])
      if (unknown && touring) await endTour($)
      if (unknown) return { text: `No skin called "${unknown}". Try one of: ${Object.keys(all).join(', ')}.` }
      const stops = route.length ? route : TOUR.filter(name => all[name])
      await update($, view, () => 'avatar')
      $.clock.after(0, () => runTour($, stops))
      return { text: `Tour: ${stops.join(' > ')}, every state of each, about ${Math.round(stops.reduce((ms, name) => ms + ownStates(all[name]).length * STOP_MS + (MODES.some(m => all[name]!.modes[m].gone || all[name]!.modes[m].once) ? ENDS_MS : 0) + (MODES.some(m => all[name]!.modes[m].course && hunting(all[name]!.modes[m].course!, false, Math.random)) ? HUNT_MS : 0), 0) / 1000)} seconds. Any other /avatar command ends it.` }
    }
    // any other command ends a tour
    if (touring) await endTour($)
    if (want === 'tune') {
      await update($, view, () => 'tune')
      return { text: 'Avatar tuner opened in the pane.' }
    }
    await update($, view, () => 'avatar')
    if (want === 'show' || want.startsWith('show ')) {
      const what = want.slice(4).trim()
      if (!what || what === 'off' || what === 'live') {
        const was = held
        held = null
        await showMood($, live.mode, live.tool)
        return { text: was ? 'The avatar follows Claude again.' : 'The avatar is following Claude (nothing was held).' }
      }
      const mode = SHOW_NAMES[what]
      if (!mode) return { text: `No state called "${what}". Try one of: idle, thinking, writing, running, done; /avatar show off lets go.` }
      held = mode
      await showMood($, mode, null)
      const label = all[await currentSkin($)]?.modes[mode]?.label ?? mode
      return { text: `Holding the avatar on "${label}" until /avatar show off (or another /avatar show <state>).` }
    }
    if (!want) {
      return { text: `Avatar pane opened. Skins: ${Object.keys(all).join(', ')} (now: ${await currentSkin($)}). /avatar tune to tune one.` }
    }
    if (!all[want]) {
      return { text: `No skin called "${want}". Try one of: ${Object.keys(all).join(', ')}.` }
    }
    const before = { skin: await currentSkin($), mode: (await read($, mood)).mode }
    await update($, skinName, () => want)
    await advance($, before)
    await $.store.set(STORE_SKIN, want)

    return { text: `Avatar is now "${want}".` }
  })

  // A turn of the main loop begins: the model is working.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) await setMood($, 'thinking')
    return next(e)
  })

  // Watch the model's response stream: thinking vs. writing.
  on('turn.step', async function* ($, e, next) {
    const isMain = e.agentId === undefined
    if (isMain) await setMood($, 'thinking')
    const stream = next(e)
    let last: Mode | null = null
    for await (const chunk of stream) {
      if (isMain) {
        const want: Mode | null =
          chunk.kind === 'thinking' ? 'thinking' : chunk.kind === 'text' ? 'talking' : null
        if (want && want !== last) {
          last = want
          await setMood($, want)
        }
      }
      yield chunk
    }

    return stream.result
  })

  // A tool runs: show it, then go back to "thinking" while the model reads the result. When
  // several run at once, that is when the last of them ends.
  const running: string[] = []
  on('tool.call', async ($, e, next) => {
    running.push(e.tool)
    try {
      await setMood($, 'tool', e.tool)
      return await next(e)
    } finally {
      running.splice(running.indexOf(e.tool), 1)
      // what Claude is doing, not what the pane shows (a preview may be holding it)
      const still = running.at(-1)
      if (live.mode === 'tool') await (still ? setMood($, 'tool', still) : setMood($, 'thinking'))
    }
  }).catch(($, e, next) => next(e)) // never get in the way of a tool call

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) {
      await setMood($, 'done')
      await restSoon($)
    }

    return done
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const elements = $.ui.resolve(e)
    const { Box, Text } = elements
    await read($, rev) // redraw after a bake or a settings change
    const all = await allSkins($)
    const name = await currentSkin($)
    const m = await read($, mood)
    const w = await read($, width)
    const remote = e.surface !== 'terminal' && 'Svg' in elements

    /** The avatar itself: a self-playing SVG on remote surfaces, one still frame on the terminal. */
    const avatar = async (skinKey: string, mode: Mode, px: number, caption: string, busy: boolean) => {
      const skin: Skin = all[skinKey] ?? all[defaultSkin] ?? drawnSkins.robot!
      const look = skin.modes[mode]
      const shown = pictured(skin, mode)
      const label = (
        <Text color={look.color} weight="semibold" bold={e.surface === 'terminal'} wrap="truncate-end">
          {caption}
          {busy ? '…' : ''}
        </Text>
      )
      if (remote && 'Svg' in elements) {
        const { Svg } = elements
        const art = await svgFor($, skinKey, skin, shown).catch(() => null)
        if (art) {
          return (
            <Box flexDirection="column" alignItems="center" gap={1}>
              <Svg source={art.svg} alt={`Avatar: ${look.label}`} width={px} height={Math.round(px * BOX)} isInteractive />
              {label}
            </Box>
          )
        }
      }
      const sizes = await allSizes($, shown, skin.modes[shown])
      const room = Math.max(8, (e.props.bodyColumns ?? e.viewport?.columns ?? 40) - 2)
      const fit = sizes.filter(s => s.width <= room).sort((a, b) => b.width - a.width)[0] ?? sizes[0]
      const lines = (fit?.frames[0] ?? '').split('\n').map(line => (line.length > 0 ? line : ' '))
      return (
        <Box flexDirection="column" alignItems="center" gap={1}>
          <Box mono flexDirection="column">
            {lines.map(line => (
              <Text color={look.ink ?? look.color} wrap="clip">
                {line}
              </Text>
            ))}
          </Box>
          {label}
        </Box>
      )
    }

    if ((await read($, view)) !== 'tune') {
      const skin = all[name] ?? drawnSkins.robot!
      const caption = m.mode === 'tool' && m.tool ? `${skin.modes[m.mode].label} ${m.tool}` : skin.modes[m.mode].label
      const busy = m.mode === 'thinking' || m.mode === 'talking' || m.mode === 'tool'
      if (remote && 'Svg' in elements) {
        const { Svg } = elements
        const high = Math.round(w * BOX)
        let drawn: { key: string; svg: string; alt: string }[] = []
        if (e.surface === 'desktop') {
          // Flights lie see-through over one another, which the desktop app draws (seen in it). This
          // is the app fetching the pane: from now on what it has not had before is on its way.
          flies = true
          const t = await $.clock.now()
          lastFetch = t
          const st: Stage = await read($, stage)
          let layers = st.layers.filter(l => changes.has(l.change))
          // what is covered goes when something new comes, and not in between: that costs the browser some, in mid-flight
          if (layers.some(l => !changes.get(l.change)!.sent)) up = new Set(inSight(layers, t).map(l => l.change))
          layers = layers.filter(l => up.has(l.change))
          if (!layers.length) {
            // nothing up yet: the pane opens on the state it is in
            current ??= await opening($, name, pictured(skin, m.mode))
            layers = current ? layersOf(current) : []
            up = new Set(layers.map(l => l.change))
          }
          // The app loads a drawing again, from its beginning, when anything about it changes, its
          // `alt` included: so it says what this drawing shows, never the caption of the moment.
          drawn = layers.map(l => ({ key: `layer-${l.change}-${l.part}`, svg: send(changes.get(l.change)!, t)[l.part]!, alt: `Avatar: ${all[l.skin]?.modes[l.mode].label ?? ''}` }))
        } else {
          plainSeen = true
          const st: Plain = await read($, plain)
          plainAt ??= await $.clock.now()
          const layers: PlainLayer[] = st.layers.length ? st.layers : [{ id: 0, skin: name, mode: pictured(skin, m.mode), start: 0, at: plainAt }]
          const made = await Promise.all(
            layers.map(async l => {
              const ls: Skin = all[l.skin] ?? skin
              const art = await svgFor($, l.skin, ls, l.mode).catch(() => null)
              return { key: `layer-${l.id}`, svg: art ? await plainSvg($, l, art, { width: w, height: high }) : '', alt: `Avatar: ${ls.modes[l.mode].label}` }
            }),
          )
          if (made.every(d => d.svg)) drawn = made
        }
        if (drawn.length) {
          // Under them all, a plain sheet of the background color sets the size and is never
          // replaced, so the box is that color at every moment, even while a drawing is loading.
          const look = skin.modes[m.mode]
          return (
            <Box paddingY={1} flexDirection="column" alignItems="center" gap={1}>
              <Box position="relative" backgroundColor={skin.background}>
                <Box key="sheet">
                  <Svg source={sheet(skin.background)} alt="Avatar background" width={w} height={high} />
                </Box>
                {drawn.map(({ key, svg, alt }) => (
                  <Box key={key} position="absolute" top={0} left={0}>
                    <Svg source={svg} alt={alt} width={w} height={high} isInteractive />
                  </Box>
                ))}
              </Box>
              <Text color={look.color} weight="semibold" wrap="truncate-end">
                {caption}
                {busy ? '…' : ''}
              </Text>
            </Box>
          )
        }
      }
      return <Box paddingY={1}>{await avatar(name, m.mode, w, caption, busy)}</Box>
    }

    // ---- the tuner ----
    const { Button, Select, Input } = elements
    const t: Tune = await read($, tune)
    const theme = await readTheme($)
    // (these are not baked by Charlight from a model: see tools/bake-flock.mjs, bake-black-hole.mjs, bake-octopus.mjs and eris)
    const tunable = Object.keys(await bakedSkins($)).filter(name => !['flock', 'black-hole', 'octopus', 'eris'].includes(name)).sort()
    const tSkin = tunable.includes(t.skin) ? t.skin : tunable.includes(name) ? name : tunable[0] ?? ''
    const tMode = t.mode
    const s = (tSkin && (await readSettings($, tSkin))) || null
    const pick = (key: string, fallback: string | number | boolean) => String(s ? valueOf(s, tMode, key, fallback) : fallback)
    const edit = (change: (x: SkinSettings) => void) => {
      if (tSkin) void editSettings($, tSkin, change)
    }
    const row = (label: string, control: RenderChildren) => (
      <Box flexDirection="row" gap={1} alignItems="center">
        <Box width={14}>
          <Text dimColor>{label}</Text>
        </Box>
        {control}
      </Box>
    )
    const select = (key: string, label: string, values: (string | number)[], current: string, apply: (v: string) => void) =>
      row(label, <Select key={key} options={opts(values)} value={current} onSelect={v => apply(v)} />)
    const num = (v: string) => Number(v)

    return (
      <Box flexDirection="column" gap={1} paddingY={1} paddingX={1}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Text weight="semibold" bold>
            Tune the avatar
          </Text>
          <Button key="back" label="Back to avatar" onPress={() => void update($, view, () => 'avatar')} />
        </Box>

        {tSkin ? (
          <Box flexDirection="column" gap={1}>
            {select('skin', 'Skin', tunable, tSkin, v => void update($, tune, x => ({ ...x, skin: v })))}
            {select('mode', 'State', MODES, tMode, v => void update($, tune, x => ({ ...x, mode: v as Mode })))}
            {await avatar(tSkin, tMode, Math.min(w, 420), `Preview: ${tSkin}, ${tMode}`, false)}

            <Text weight="semibold">This state ({tMode})</Text>
            {select('motion', 'Motion', MOTIONS, pick('motion', 'spin'), v => edit(x => setForMode(x, tMode, 'motion', v)))}
            {select('loop', 'Loop (s)', [1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8, 10, 24], pick('loop', 4), v => edit(x => setForMode(x, tMode, 'loop', num(v))))}
            {select('fps', 'Frames/sec', [12, 15, 20, 24, 30, 36, 40, 48, 60], pick('fps', s?.fps ?? 30), v => edit(x => setForMode(x, tMode, 'fps', num(v))))}
            {select('turns', 'Turns/loop', [1, 2, 3], pick('turns', 1), v => edit(x => setForMode(x, tMode, 'turns', num(v))))}
            {row('Label', <Input key="label" value={pick('label', tMode)} submitLabel="Set" onSubmit={v => edit(x => setForMode(x, tMode, 'label', v))} />)}

            <Text weight="semibold">Whole skin</Text>
            {select('zoom', 'Zoom', [0.6, 0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2], pick('zoom', 1), v => edit(x => setDefault(x, 'zoom', num(v))))}
            {select('pitch', 'Tilt', [-60, -40, -25, -15, 0, 15, 25, 40, 60], pick('pitch', 0), v => edit(x => setDefault(x, 'pitch', num(v))))}
            {select('yaw', 'Turn', [-90, -45, -20, 0, 20, 45, 90, 180], pick('yaw', 0), v => edit(x => setDefault(x, 'yaw', num(v))))}
            {select('light', 'Light side', [-90, -60, -25, 0, 25, 60, 90], pick('light', -25), v => edit(x => setDefault(x, 'light', num(v))))}
            {select('lightY', 'Light height', [-30, 0, 15, 30, 45, 60], pick('lightY', 30), v => edit(x => setDefault(x, 'lightY', num(v))))}
            {select('contrast', 'Contrast', [0.6, 0.8, 1, 1.2, 1.4, 1.7, 2], pick('contrast', 1), v => edit(x => setDefault(x, 'contrast', num(v))))}
            {select('ramp', 'Characters', RAMPS, s?.defaults?.chars ? 'custom' : pick('ramp', 'donut'), v => edit(x => {
              if (v === 'custom') setDefault(x, 'chars', String(x.defaults?.chars ?? ' .:-=+*#%@'))
              else {
                setDefault(x, 'ramp', v)
                if (x.defaults) delete x.defaults.chars
              }
            }))}
            {row('Own characters', <Input key="chars" value={String(s?.defaults?.chars ?? '')} placeholder="faint to heavy, e.g. .:-=+*#%@" submitLabel="Set" onSubmit={v => v.trim() && edit(x => setDefault(x, 'chars', v))} />)}
            {select('edges', 'Outlines', ['off', 'on'], pick('edges', false) === 'true' ? 'on' : 'off', v => edit(x => setDefault(x, 'edges', v === 'on')))}

            <Box flexDirection="row" gap={1} alignItems="center">
              <Button key="apply" label={t.busy ? 'Baking…' : 'Apply (re-bake)'} variant="primary" onPress={() => { if (!t.busy) bake($, tSkin) }} />
              <Button key="use" label="Use this skin" onPress={async () => {
                const before = { skin: await currentSkin($), mode: (await read($, mood)).mode }
                await update($, skinName, () => tSkin)
                await advance($, before)
                await $.store.set(STORE_SKIN, tSkin)
              }} />
            </Box>
            {t.status ? <Text dimColor>{t.status}</Text> : null}
            <Text dimColor>Changes are saved as you make them; Apply re-bakes the frames (a few seconds).</Text>
          </Box>
        ) : (
          <Text dimColor>No baked skins yet.</Text>
        )}

        <Text weight="semibold">Colors (every skin)</Text>
        <Text dimColor>One color scheme for every avatar, the monkey's to start with.</Text>
        {row('Ink', <Input key="ink" value={theme.ink} placeholder="#rrggbb" submitLabel="Set" onSubmit={v => { if (isHex(v)) void editTheme($, x => { x.ink = v.trim() }) }} />)}
        {row('Background', <Input key="bg" value={theme.background} placeholder="#rrggbb" submitLabel="Set" onSubmit={v => { if (isHex(v)) void editTheme($, x => { x.background = v.trim() }) }} />)}
        {row(`${tMode} caption`, <Input key="color" value={theme.colors[tMode]} placeholder="#rrggbb" submitLabel="Set" onSubmit={v => { if (isHex(v)) void editTheme($, x => { x.colors[tMode] = v.trim() }) }} />)}

        <Text weight="semibold">Pane</Text>
        {select('width', 'Avatar width', [400, 480, 560, 640, 720, 800, 900, 1000, 1200], String(w), v => {
          // every drawing is another size: the pane starts afresh
          changes.clear()
          current = null
          void update($, width, () => num(v))
          void $.store.set(STORE_WIDTH, num(v))
        })}

        <Text weight="semibold">New skin from a shape</Text>
        <Text dimColor>Pick one of Charlight's shapes; it is baked as a new skin you can then tune.</Text>
        {SHAPES.filter(sh => !tunable.includes(shapeSkin(sh))).length > 0 ? (
          <Select
            key="newshape"
            label="Shape"
            options={opts(SHAPES.filter(sh => !tunable.includes(shapeSkin(sh))))}
            onSelect={async shape => {
              const name = shapeSkin(shape)
              await $.fs.write(`${$.plugin.root}/ascii/${name}.json`, JSON.stringify(NEW_SKIN_TEMPLATE(shape), null, 2) + '\n')
              await update($, tune, x => ({ ...x, skin: name }))
              bake($, name)
            }}
          />
        ) : (
          <Text dimColor>Every shape is already a skin.</Text>
        )}
      </Box>
    )
  })
}
