import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { Layer, Mode, Mood, Stage, Tune } from '../types'
import { bestSvg, carryOver, LEAD, startedAt, stripSvgs, underFlight, withoutFade } from './svg'
import type { SvgLook } from './svg'
import { DENSITY, GROUND, figure, flight, placeLoop } from './murmur'
import type { Placed } from './murmur'
import { defaultSkin, skins as drawnSkins } from './skins'
import type { Skin, SkinMode } from './skins'

const PANE = 'avatar'
const TITLE = 'Avatar'
const STORE_SKIN = 'skin'
const STORE_WIDTH = 'width'
const MODES: Mode[] = ['idle', 'thinking', 'talking', 'tool', 'done']

const mood = atom({ plugin: 'avatar-pane', key: 'mood' } as const, { mode: 'idle', tool: null }, { shape: 'mood-1' })
const skinName = atom({ plugin: 'avatar-pane', key: 'skin' } as const, '')
const view = atom({ plugin: 'avatar-pane', key: 'view' } as const, 'avatar')
const tune = atom({ plugin: 'avatar-pane', key: 'tune' } as const, { skin: '', mode: 'done', status: '', busy: false }, { shape: 'tune-1' })
const rev = atom({ plugin: 'avatar-pane', key: 'rev' } as const, 0)
const width = atom({ plugin: 'avatar-pane', key: 'width' } as const, 560)
const stage = atom({ plugin: 'avatar-pane', key: 'stage' } as const, { next: 1, layers: [] }, { shape: 'stage-3' })

type Options = { skin?: string; speed?: number }

const FADE_MS = 300 // cross-fade between states
const DONE_MS = 4000 // how long "done" shows
const GLOW = 0.25 // glow strength, as Charlight's own default
// Every skin draws in the same box, so a tall shape and a wide one come out the same size:
// 560 x 462 at the default width, the monkey's own shape.
const BOX = 0.825
const SHAPES = ['donut', 'sphere', 'cube', 'knot', 'gem', 'heart', 'star', 'helix', 'mug', 'rocket', 'robot']
const MOTIONS = ['float', 'drift', 'swing', 'spin', 'flip', 'twist', 'tumble', 'bounce', 'pulse', 'still']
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
  if (held) return
  await showMood($, mode, tool)
}

/** Back to "idle" in a while, unless something changes first. */
function restSoon($: EngineInterface) {
  doneTimer = $.clock.after(DONE_MS, () => void setMood($, 'idle'))
}

/** The words `/avatar show` takes for each state: its own name, or what the pane calls it. */
const SHOW_NAMES: Record<string, Mode> = { idle: 'idle', thinking: 'thinking', talking: 'talking', writing: 'talking', tool: 'tool', running: 'tool', bash: 'tool', done: 'done' }

async function showMood($: EngineInterface, mode: Mode, tool: string | null = null) {
  doneTimer?.cancel()
  doneTimer = undefined
  const now: Mood = await read($, mood)
  if (now.mode === mode && now.tool === tool) return
  const before = { skin: await currentSkin($), mode: now.mode }
  await update($, mood, () => ({ mode, tool }))
  await advance($, before)
}

/**
 * Every change, of state or of avatar, flies the same way, like a murmuration: the avatar,
 * as a flock of its own characters, flies from the pose it is in into the new loop (see
 * murmur.ts) over FLIGHT_S, opening out, rolling in waves and trailing smoke, in one of
 * several figures, the next one each time. The flock takes off moving as the old loop moves
 * and lands moving as the new one moves, so it never stops. At either end it is whole and in
 * shape: the loops themselves play on the ground before liftoff and after touchdown, and the
 * flock leaves the old loop's own frame and lands on the new one's, so nothing jumps.
 *
 * Each flight is worked out here, a step at a time so Claude's own work goes on between
 * steps, from the pose the pane will be showing when it sets off (the time it takes to
 * work out is learned and allowed for). Then the whole change goes up at once: the flight, in
 * as many drawings as its size takes, and under them the loop it lands in. The trip to the
 * app takes 0.2 to 0.9 s, never the same twice, so nothing is timed by when it is sent:
 * drawings that arrive together start their clocks together, and from there each one
 * comes in, plays and hides itself by its own clock (see stripSvgs), the last uncovering the
 * loop, already in step, at touchdown. The trip can only shift the takeoff, and there the
 * flight fades in over the old loop while both still play that same loop.
 *
 * The app loads a drawing again, from its first frame, if anything about it changes, so
 * nothing does while it is up: its key, its place, its drawing, its size, what it says of
 * itself. Drawings go on top; what they have covered, or what is through, is taken away
 * later, when it no longer shows (takeAway).
 *
 * A flight in the air is never cut short: a change that comes meanwhile is flown to next,
 * setting off once the flock has landed (see pump), so the avatar may run a little behind but
 * its motion never breaks. Where no flight can be drawn (anywhere but the desktop app, or
 * with no frames), the new loop cross-fades in over the old one inside its own drawing (crossFade).
 */
const FLIGHT_S = 2.6
const FLIGHT_FPS = 30
// A flight that reaches the app faster than the one before it did would cut into its landing:
// the loop in between plays at least this long.
const REST_MS = 300
// What a change covers goes this long after it was sent (it is covered in COME_IN, once there);
// a flight's own drawings go this long after they are through.
const COVERED_MS = 2000
const DROP_MS = 1000

type Flight = {
  id: number
  frames: Placed[]
  ms: number
  /** Its drawings, first to last. */
  parts: string[]
  to: { skin: string; mode: Mode; start: number }
}

/** What the pane shows over time since the last change: a loop, or a flight from what showed before into a loop. */
type Showing =
  | { kind: 'loop'; skin: string; mode: Mode; start: number; at: number }
  | { kind: 'flight'; flight: Flight; at: number; before?: Showing }

// Module-level: a reload forgets the flights, and the pane carries on from the layers.
const flights = new Map<number, Flight>()
let nextFlight = 1
let showing: Showing | null = null
/** The state the pane is heading for: the latest change. Flights go to it one after another (see pump). */
let wanted: { skin: string; mode: Mode } | null = null
let pumping = false
/**
 * How long a flight takes to work out, in ms, learned as they are: a flight sets off this long
 * after its change. It starts high: one worked out late starts that much further into its run
 * (or, later still, is worked out again); one that waits only runs a little behind. Changes of
 * state and of avatar fly alike, but are learned apart: a change of avatar may first have to
 * load the other skin.
 */
const estimate = { state: 2000, avatar: 2000 }
/** How long a worked-out flight takes to draw into SVG, in ms, learned the same way. */
let drawTook = 300
/** Whether the pane has been drawn on a surface that plays flights (see the pane's drawing). */
let flies = false

async function advance($: EngineInterface, before: { skin: string; mode: Mode }) {
  const skin = await currentSkin($)
  const { mode } = await read($, mood)
  const now = await $.clock.now()
  // Until a first change the pane shows layer 0, the state before it: keep that as a layer.
  await update($, stage, s => (s.layers.length ? s : { ...s, layers: [{ id: 0, ...before, start: 0, at: layer0At ?? now }] }))
  wanted = { skin, mode }
  if (!flies) return crossFade($, skin, mode)
  if (!pumping) $.clock.after(0, () => pump($))
}

/**
 * Flies to the state wanted, one flight after another. A flight in the air is never cut
 * short: the next is worked out while it flies and sets off once it has landed, toward the
 * latest change (any passed by in between are skipped), so the avatar may run a little
 * behind, but its motion never breaks. Only a change of avatar overtakes one being worked out.
 */
async function pump($: EngineInterface) {
  if (pumping) return
  pumping = true
  let seen = wanted
  try {
    for (let n = 0; n < 50; n++) {
      const end = destination(showing ?? (await shownByStage($)))
      const want = (seen = wanted)
      if (!want || !flies || (end.skin === want.skin && end.mode === want.mode)) return
      try {
        await fly($, want.skin, want.mode)
      } catch {
        if (wanted === want) {
          await crossFade($, want.skin, want.mode)
          return
        }
      }
    }
  } finally {
    pumping = false
    // a change that came as this was finishing
    if (wanted !== seen) $.clock.after(0, () => pump($))
  }
}

/** Works out a flight into `skin`'s `mode` loop and sends it on its way (see pump). */
async function fly($: EngineInterface, skin: string, mode: Mode) {
  // a newer change of avatar overtakes this one
  const overtaken = () => wanted !== null && wanted.skin !== skin
  const started = await $.clock.now()
  const base = showing ?? (await shownByStage($))
  const all = await allSkins($)
  const w = await read($, width)
  const box = { width: w, height: Math.round(w * BOX) }
  const art = all[skin] ? await svgFor($, skin, all[skin]!, mode) : null
  const was = destination(base)
  const fromArt = all[was.skin] ? await svgFor($, was.skin, all[was.skin]!, was.mode).catch(() => null) : null
  if (!art || !fromArt) throw new Error('no frames to fly between')
  const kind = was.skin !== skin ? 'avatar' : 'state'
  // it sets off once worked out, and never before the flight in the air has landed
  const landed = base.kind === 'flight' ? base.at + (base.flight.frames.length - 1) * base.flight.ms : 0
  const at = Math.max(started + estimate[kind] + LEAD, landed + REST_MS)
  const pose = await poseAt($, base, at, box)
  if (!pose) throw new Error('no pose to fly from')
  const place = placer(art, box)
  const start = closest(pose, art, place)
  const id = nextFlight++
  // the next figure, through its own current
  const style = figure(id)
  const count = Math.round(FLIGHT_S * FLIGHT_FPS) + 1
  // the new loop as it plays up to the landing, k frames of the flight before it, and the
  // old one as it plays on from the takeoff: the flock settles into a loop in motion and
  // lifts out of one, never from or into a frame held still
  const playing = (k: number) => place(art.frames[(((start + Math.floor((-k * 1000) / FLIGHT_FPS / art.ms + 1e-6)) % art.count) + art.count) % art.count]!)
  const onward: Placed[] = []
  for (let k = 0; k < count; k++) onward.push((await poseAt($, base, at + (k * 1000) / FLIGHT_FPS, box)) ?? pose)
  const steps = flight(pose, place(art.frames[start]!), count, style, box, playing, k => onward[k] ?? pose)
  let step = steps.next()
  while (!step.done) {
    await $.clock.sleep(0) // let the session's other work run between steps
    if (overtaken()) return
    step = steps.next()
  }
  const frames = step.value
  const ms = 1000 / FLIGHT_FPS
  // on the ground at either end, where the flight is the loops themselves
  const ground = Math.round(GROUND * (frames.length - 1)) * ms
  const worked = await $.clock.now()
  // It goes up LEAD before it sets off, or once it can be drawn if that is later. Then it starts that
  // much further into its run, never replaying what has shown: up to the liftoff the run is the
  // old loop, what is on screen anyway. A flight that could only come in once the flock is in
  // the air is worked out again, from where the avatar is by then (the estimate has learned to
  // allow longer).
  const upAt = Math.max(at, worked + drawTook + LEAD)
  const late = upAt - at > ground
  const look = lookOf(all[skin]!, mode)
  const parts = late
    ? []
    : stripSvgs(
        trimRun(frames.map(frame => ({ frame, ms })), upAt - at),
        // the loop under the drawings takes over at touchdown: from there the flight is that loop
        (frames.length - 1) * ms - ground - (upAt - at),
        { background: look.background, ink: look.ink, glow: look.glow, blur: [placer(fromArt, box).blur, place.blur] },
        box,
      )
  const done = await $.clock.now()
  // learn how long this takes here: up at once, down slowly
  const took = (done - started) * 1.4 + 60
  estimate[kind] = Math.round(took > estimate[kind] ? took : estimate[kind] * 0.8 + took * 0.2)
  if (!late) drawTook = Math.round(Math.max(drawTook * 0.8, (done - worked) * 1.3 + 30))
  if (late || overtaken()) return
  if (!parts.length) throw new Error('flight too large to draw')
  if (done < upAt - LEAD) await $.clock.sleep(upAt - LEAD - done)
  if (overtaken()) return
  await launch($, { id, frames, ms, parts, to: { skin, mode, start } }, upAt, at, base)
}

/** A run of frames without its first `cut` ms. */
function trimRun<T extends { ms: number }>(items: T[], cut: number): T[] {
  if (cut <= 0.5) return items
  let t = 0
  for (let i = 0; i < items.length; i++) {
    const next = t + items[i]!.ms
    if (next > cut + 0.5) return [{ ...items[i]!, ms: next - cut }, ...items.slice(i + 1)]
    t = next
  }
  return items.slice(-1)
}

/**
 * Sends a worked-out flight: the loop it lands in and, over it, its drawings, the first on top,
 * all in one change of the pane, so that they start together. It set off at `at`, and shows from
 * `upAt` (later, if it was late), LEAD from now.
 */
async function launch($: EngineInterface, f: Flight, upAt: number, at: number, base: Showing) {
  flights.set(f.id, f)
  // what showed before is wanted only for times before `at`, and only one step back
  showing = { kind: 'flight', flight: f, at, before: base.kind === 'flight' ? { ...base, before: undefined } : base }
  const end = at + (f.frames.length - 1) * f.ms
  const own = { skin: f.to.skin, mode: f.to.mode, start: f.to.start, at: end }
  const last = f.parts.length - 1
  let loop = 0
  await update($, stage, s => {
    loop = s.next
    const flying = f.parts.map((_, k) => ({ ...own, id: loop + 1 + k, flight: { id: f.id, part: last - k } }))
    return { next: loop + 1 + f.parts.length, layers: [...s.layers, { ...own, id: loop, lands: end - upAt + LEAD }, ...flying] }
  })
  $.clock.after(COVERED_MS, () => takeAway($, l => l.id < loop))
  $.clock.after(end - upAt + LEAD + DROP_MS, async () => {
    // if another flight has gone up since, what it covers goes with it
    if (showing?.kind !== 'flight' || showing.flight !== f) return
    showing = { kind: 'loop', ...f.to, at: end }
    await takeAway($, l => l.flight?.id === f.id)
  })
}

/** Takes away drawings that no longer show: covered ones, or a flight's once it is through. */
async function takeAway($: EngineInterface, done: (l: Layer) => boolean) {
  await update($, stage, s => (s.layers.some(done) ? { ...s, layers: s.layers.filter(l => !done(l)) } : s))
  const kept = new Set((await read($, stage)).layers.map(l => l.flight?.id))
  for (const k of flights.keys()) if (!kept.has(k) && !(showing?.kind === 'flight' && showing.flight.id === k)) flights.delete(k)
}

/**
 * The change without a flight: the new loop is mounted on top of the old one, which
 * stays mounted, and fades in from the pose the old one was showing, carried inside its
 * own drawing (see layerSvg), starting on its frame closest to that pose.
 */
async function crossFade($: EngineInterface, skin: string, mode: Mode) {
  const now = await $.clock.now()
  const base = showing ?? (await shownByStage($))
  const was = destination(base)
  if (was.skin === skin && was.mode === mode) return
  const all = await allSkins($)
  const art = all[skin] ? await svgFor($, skin, all[skin]!, mode).catch(() => null) : null
  const w = await read($, width)
  const box = { width: w, height: Math.round(w * BOX) }
  const pose = art ? await poseAt($, base, now, box).catch(() => null) : null
  const start = art && pose ? closest(pose, art, placer(art, box)) : 0
  const carry = base.kind === 'loop' ? await poseOf($, base, now).catch(() => null) : null
  showing = { kind: 'loop', skin, mode, start, at: now }
  let id = 0
  await update($, stage, s => {
    id = s.next
    return { next: id + 1, layers: [...s.layers.slice(-7), { id, skin, mode, start, at: now, ...(carry ? { carry } : {}) }] }
  })
  $.clock.after(DROP_MS, () => takeAway($, l => l.id < id))
}

/** What the layers on the stage show, when the flights behind them are not known (a reload). */
async function shownByStage($: EngineInterface): Promise<Showing> {
  const s: Stage = await read($, stage)
  const top = s.layers.filter(l => !l.flight).pop()
  if (top) return { kind: 'loop', skin: top.skin, mode: top.mode, start: top.start, at: top.at }
  return { kind: 'loop', skin: await currentSkin($), mode: (await read($, mood)).mode, start: 0, at: layer0At ?? (await $.clock.now()) }
}

/** Where what is showing ends up. */
const destination = (sh: Showing) => (sh.kind === 'loop' ? { skin: sh.skin, mode: sh.mode } : { skin: sh.flight.to.skin, mode: sh.flight.to.mode })

/** The frame on screen at time t, placed in the box. */
async function poseAt($: EngineInterface, sh: Showing, t: number, box: { width: number; height: number }): Promise<Placed | null> {
  if (sh.kind === 'flight') {
    const f = sh.flight
    if (t < sh.at) return sh.before ? poseAt($, sh.before, t, box) : f.frames[0]!
    const i = Math.floor((t - sh.at) / f.ms + 1e-6)
    if (i < f.frames.length - 1) return f.frames[i]!
    return poseAt($, { kind: 'loop', ...f.to, at: sh.at + (f.frames.length - 1) * f.ms }, t, box)
  }
  const all = await allSkins($)
  const art = all[sh.skin] ? await svgFor($, sh.skin, all[sh.skin]!, sh.mode) : null
  return art ? placer(art, box)(art.frames[frameAt(sh, art, t)]!) : null
}

/** When layer 0 (the one drawn before any change) first went up; module-level, so a reload forgets it. */
let layer0At: number | undefined

/** Which frame a loop that started on `start` at `at` is on at a time. */
function frameAt(l: { start: number; at: number }, art: Art, t: number) {
  return (((l.start + Math.floor(Math.max(0, t - l.at) / art.ms + 1e-6)) % art.count) + art.count) % art.count
}

/** Which frame of which loop a loop is showing at a time. */
async function poseOf($: EngineInterface, l: { skin: string; mode: Mode; start: number; at: number }, t: number): Promise<Layer['carry'] | null> {
  const all = await allSkins($)
  const ls = all[l.skin]
  const art = ls ? await svgFor($, l.skin, ls, l.mode) : null
  return art ? { skin: l.skin, mode: l.mode, frame: frameAt(l, art, t) } : null
}

/**
 * A layer's SVG: a flight's drawing; the loop a flight lands in, coming in under that flight
 * and in step with it; or a loop started on its own frame, over a carry, what the layer
 * under it was showing when it came in, for it to fade in over (see carryOver).
 */
async function layerSvg($: EngineInterface, l: Layer, art: Art, box: { width: number; height: number }, seeThrough: boolean): Promise<string> {
  // a flight forgotten in a reload draws nothing: the loop it was to land in is there under it
  if (l.flight) return flights.get(l.flight.id)?.parts[l.flight.part] ?? NOTHING
  if (l.lands !== undefined) {
    if (!seeThrough) return withoutFade(svgFrom(art, l.start))
    // so far into its loop as its clock starts that it is on its own frame as the flight ends
    // (and 1 ms more, so that rounding never leaves it a frame behind)
    const loop = art.count * art.ms
    return underFlight(art.svg, (((l.start * art.ms - l.lands + 1) % loop) + loop) % loop)
  }
  const own = svgFrom(art, l.start)
  if (!l.carry) return own
  const all = await allSkins($)
  const fs = all[l.carry.skin]
  const from = fs ? await svgFor($, l.carry.skin, fs, l.carry.mode).catch(() => null) : null
  if (!from) return own
  // the old loop runs on for the length of the fade, then holds
  const k = Math.min(from.count, Math.ceil(FADE_MS / from.ms) + 1)
  const frames = Array.from({ length: k }, (_, i) => from.frames[(l.carry!.frame + i) % from.count]!)
  return carryOver(own, from.svg, frames, from.ms, box) ?? own
}

/** A drawing of nothing. */
const NOTHING = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="100%" height="100%"/>'

const placers = new WeakMap<Art, { key: string; place: ReturnType<typeof placeLoop> }>()

/** Where a loop's frames are drawn in the box. */
function placer(art: Art, box: { width: number; height: number }) {
  const key = `${box.width}x${box.height}`
  let p = placers.get(art)
  if (!p || p.key !== key) {
    p = { key, place: placeLoop(art.frames, box) }
    placers.set(art, p)
  }
  return p.place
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
      const d = DENSITY.indexOf(line[c]!)
      target[y * cols + x] = d < 0 ? 6 : d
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
          const d = DENSITY.indexOf(line[x]!)
          cells[y * cols + x] = d < 0 ? 6 : d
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

async function currentSkin($: EngineInterface): Promise<string> {
  const all = await allSkins($)
  const chosen = await read($, skinName)
  if (chosen && all[chosen]) return chosen
  if (all[configured]) return configured
  return all[defaultSkin] ? defaultSkin : 'robot'
}

/** Forget every cached frame, skin and SVG: after a bake. */
function forget() {
  bakedList = null
  themeCache = null
  loaded.clear()
  built.clear()
  widths.clear()
}

// ---- frames and SVGs ----

const loaded = new Map<string, Promise<string[] | null>>()

function readFrames($: EngineInterface, path: string): Promise<string[] | null> {
  let reading = loaded.get(path)
  if (!reading) {
    reading = $.fs.read(path).then(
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
      MODES.map(async mode => {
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
      description: 'Open the avatar pane; /avatar <skin> switches its look; /avatar show <state> holds one state to watch it; /avatar tune opens the tuner',
    })
    const saved = await $.store.get(STORE_SKIN)
    if (typeof saved === 'string') await update($, skinName, () => saved)
    const w = Number(await $.store.get(STORE_WIDTH))
    if (w >= 240 && w <= 1600) await update($, width, () => w)
    // A flight that a reload of the mod cut short is over: the loop it was to land in stays.
    await update($, stage, s => {
      const loop = s.layers.filter(l => !l.flight).pop()
      return loop && s.layers.length > 1 ? { ...s, layers: [loop] } : s
    })
    // It also forgot what was to end the state it was in: "done", or one held to watch it.
    if ((await read($, mood)).mode !== 'idle') restSoon($)
    void $.ui.open({ id: PANE, title: TITLE, columns: 80 })

    return next(e)
  })

  on('command.run', { command: 'avatar' }, async ($, e) => {
    const want = e.args.trim().toLowerCase()
    await $.ui.open({ id: PANE, title: TITLE, columns: 80 })
    const all = await allSkins($)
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
      restSoon($)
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
      const label = (
        <Text color={look.color} weight="semibold" bold={e.surface === 'terminal'} wrap="truncate-end">
          {caption}
          {busy ? '…' : ''}
        </Text>
      )
      if (remote && 'Svg' in elements) {
        const { Svg } = elements
        const art = await svgFor($, skinKey, skin, mode).catch(() => null)
        if (art) {
          return (
            <Box flexDirection="column" alignItems="center" gap={1}>
              <Svg source={art.svg} alt={`Avatar: ${look.label}`} width={px} height={Math.round(px * BOX)} isInteractive />
              {label}
            </Box>
          )
        }
      }
      const sizes = await allSizes($, mode, look)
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
        // Every layer keeps its key, its place and all it is drawn with, so the app never loads
        // one again: only a new drawing loads, on top. Under them all, a plain sheet of the
        // background color sets the size and is never replaced, so the box is that color
        // at every moment, even while a layer is loading.
        const { Svg } = elements
        // A flight's drawings lie one over another and take turns, so they need to be drawn
        // see-through, as the desktop app draws them (seen in it). Whether VS Code and the phone apps
        // do is not known: there only the loops are drawn, each on its own background.
        const seeThrough = e.surface === 'desktop'
        if (seeThrough) flies = true
        const st: Stage = await read($, stage)
        let layers: Layer[] = st.layers
        // before the first change, layer 0: the state as it is
        if (!layers.length) {
          layer0At ??= await $.clock.now()
          layers = [{ id: 0, skin: name, mode: m.mode, start: 0, at: layer0At }]
        }
        if (!seeThrough) layers = layers.filter(l => !l.flight)
        const drawn = await Promise.all(
          layers.map(async l => {
            const ls: Skin = all[l.skin] ?? skin
            const art = await svgFor($, l.skin, ls, l.mode).catch(() => null)
            // The app loads a drawing again, from its first frame, when anything about it changes,
            // its `alt` included: so it says what this layer shows, never the caption of the moment.
            const alt = `Avatar: ${ls.modes[l.mode].label}`
            return { l, art, alt, svg: art ? await layerSvg($, l, art, { width: w, height: Math.round(w * BOX) }, seeThrough) : '' }
          }),
        )
        if (drawn.every(d => d.art)) {
          const look = skin.modes[m.mode]
          return (
            <Box paddingY={1} flexDirection="column" alignItems="center" gap={1}>
              <Box position="relative" backgroundColor={skin.background}>
                <Box key="sheet">
                  <Svg source={sheet(skin.background)} alt="Avatar background" width={w} height={Math.round(w * BOX)} />
                </Box>
                {drawn.map(({ l, svg, alt }) => (
                  <Box key={`layer-${l.id}`} position="absolute" top={0} left={0}>
                    <Svg source={svg} alt={alt} width={w} height={Math.round(w * BOX)} isInteractive />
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
    const tunable = Object.keys(await bakedSkins($)).sort()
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
            {select('loop', 'Loop (s)', [1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8, 10], pick('loop', 4), v => edit(x => setForMode(x, tMode, 'loop', num(v))))}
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
