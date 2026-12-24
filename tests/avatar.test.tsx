import { expect, mock, test } from 'claude-code/testing'
import { after, ahead, anyRound, between, choose, did, faces, FACES, GLIDE, glided, hunting, huntsOf, joined, leaves, whole, lengthOf, lively, mirror, shown, since, thrown, wander, resting, LANDS, type Clip, type Course, type Leg, stretch, pictures } from '../hooks/course'
import { chance, dance, storm, twist } from '../hooks/dance'
import { nextFace, wayBetween } from '../hooks/faces'
import type { Area } from '../hooks/skins'
import { COMES, DENSITY, finish, LONG as LONG_FLIGHT, murmuration, shadeOf, shift, WAYS, whirled, type End } from '../hooks/murmur'
import { apartStill, arrange, AWAY, flightDrawings, FRAME, asideDrawings, backdrop, loopDrawings, OVER, placeLoop, shiftDrawings, wayDrawings, type Drawing, type Placed } from '../hooks/svg'

const PANE = {
  plugin: 'avatar-pane',
  component: 'Pane',
  requestId: 'avatar',
  props: {
    title: 'Avatar',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const REMOTE = ['desktop', 'vscode', 'mobile'] as const

// A baked "monkey" skin on disk: its skin.json, 70 frames per state, and its settings file.
// (A flight lasts no whole number of these loops, so a frame taken at the wrong moment is another frame.)
const COUNT = 70
const FRAMES = Array.from({ length: COUNT }, (_, i) =>
  Array.from({ length: 20 }, (_, y) => `${'$#*!=;:~-,.'[(i + y) % 11]!.repeat(40)}`).join('\n'))
const LOOK = (label: string) => ({
  color: '#bdf7c8', label, ramp: '.,-~:;=!*#$@', ink: '#bdf7c8', ink2: '#2c6a43',
  msPerFrame: 1000 / 30, frames: [FRAMES[0]], stream: { dir: 'ascii/monkey', sizes: [[48, 40]], count: COUNT },
})
const SKIN = { background: '#04110b', modes: { idle: LOOK('Idle'), thinking: LOOK('Thinking'), talking: LOOK('Writing'), tool: LOOK('Running'), done: LOOK('Done') } }

// Flock, as it is baked: a loop for the desktop app, too long for one drawing, and a short one for elsewhere.
const CLOUD = (cols: number, n: number) => Array.from({ length: n }, (_, i) =>
  Array.from({ length: 20 }, (_, y) => ' '.repeat((i + y) % 9) + '.~!#@!~.'.repeat(cols / 10) + String(i)).join('\n').padEnd(cols))
const LONG = CLOUD(60, 300)
const FLOCK = { ...SKIN, draw: 64, modes: Object.fromEntries(Object.entries(SKIN.modes).map(([m, look]) => [m, { ...look, anywhere: true, stream: { dir: 'ascii/flock', sizes: [['48', 48]], count: 20 } }])) }

// The black hole's done: 300 frames, begun on the 250th as it opens, and all gone 130 frames later
const HOLE = { ...FLOCK, modes: { ...FLOCK.modes, done: { ...FLOCK.modes.done, anywhere: false, takes: 3, gone: { frame: 80, at: [0.5, 0.5], opens: 250 } } } }

// The octopus, half made: only idle and writing have a picture of their own
const OCTO = { ...FLOCK, modes: Object.fromEntries(Object.entries(FLOCK.modes).map(([m, look]) => [m, m === 'idle' || m === 'talking' ? look : { ...look, as: 'idle' }])) }

// Eris, just begun: only idle has a picture of its own, and that begins at its beginning. Her film is longer than one read, and has each picture
// once: what is shown is its first 200, then those again and the next 100, and never its last.
const FILM = [...LONG, '#'.repeat(4 * 1024 * 1024)]
const GODDESS = { ...FLOCK, modes: Object.fromEntries(Object.entries(FLOCK.modes).map(([m, look]) => [m, ({ ...look, stream: { dir: 'ascii/eris', sizes: [['48', 48]], count: 20 }, ...(m === 'idle' ? { anywhere: false, plays: [[0, 200], [0, 300]] } : { as: 'idle' }) })])) }

// One that swims a course: two rounds of 300 frames, a turn out of the first one into the other, and one back. It thinks just as it idles, frame for frame.
const COURSE: Course = { rounds: 2, clips: [{ kind: 'turn', n: 40, from: 0, at: 100, to: 1, into: 250 }, { kind: 'turn', n: 60, from: 1, at: 200, to: 0, into: 10 }] }
const SQUID = { ...FLOCK, modes: { ...FLOCK.modes, idle: { ...FLOCK.modes.idle, near: ['thinking'], course: COURSE, stream: { dir: 'ascii/squid', sizes: [['48', 48]], count: 20 } }, thinking: { ...FLOCK.modes.thinking, near: ['idle'], course: COURSE, stream: { dir: 'ascii/squid', sizes: [['48', 48]], count: 20 } }, done: { ...FLOCK.modes.done, anywhere: false, once: 200 } } }
/** The frames of its files: each says which it is, a letter for the file and a number, on every line. */
const SWIM = (file: number, { clips }: Course = COURSE) => Array.from({ length: file < 2 ? 300 : clips[file - 2]!.n }, (_, i) => Array.from({ length: 20 }, (_, y) => `${' '.repeat((i + y) % 9)}${'ABCDEFGH'[file]}${String(i).padStart(3, '0')}`.padEnd(y < 19 || i ? 0 : 64)).join('\n'))

// One with four faces: the second and the third have ways into each other. She stands still in each, somewhere else, and says which it is (P, Q, R, S), but for a strand that sways at the right.
const FACES_N = 4, ROUND_N = 60, WAY = { after: 10, lands: 40, opens: 30 }
const FACE_AT = [6, 14, 22, 30], STRAND: Area = [0, 20, 44, 64]
const FACE = (n: number) => Array.from({ length: ROUND_N }, (_, i) => Array.from({ length: 20 }, (_, y) => `${' '.repeat(FACE_AT[n]!)}${'PQRS'[n]!.repeat(4)}`.padEnd(46 + ((y + i) % 12)) + 'x').map((l, y) => (y ? l : l.padEnd(64))).join('\n'))
/** From the one to the other in thirty frames, after the last ten of the round it leaves, and then on in the round it comes to. */
const BETWEEN = (from: number, to: number) => [
  ...FACE(from).slice(-WAY.after),
  ...Array.from({ length: WAY.lands - WAY.after }, (_, i) => Array.from({ length: 20 }, (_, y) => `${' '.repeat(Math.round(FACE_AT[from]! + ((FACE_AT[to]! - FACE_AT[from]!) * i) / 30))}${'PQRS'[i < 15 ? from : to]!.repeat(4)}`.padEnd(46 + ((y + i) % 12)) + 'x').map((l, y) => (y ? l : l.padEnd(64))).join('\n')),
  ...FACE(to).slice(WAY.opens, WAY.opens + 4),
]
const facesOf = (path: string) => {
  const [, from, to] = /-64(?:-(\d))?(?:-(\d))?\.txt$/.exec(path) ?? []
  return to ? BETWEEN(Number(from) - 1, Number(to) - 1) : FACE(Number(from ?? 1) - 1)
}
const PLACES = (n: number) => ({ areas: [STRAND], water: { at: [280, 231] as [number, number], edge: Array.from({ length: 6 }, (_, i) => [250, i % 2 ? 250 : 180] as [number, number]), own: Array.from({ length: 20 }, (_, y) => [y, FACE_AT[n]!, 4] as [number, number, number]) } })
const NYMPH = { ...FLOCK, modes: { ...FLOCK.modes, idle: { ...FLOCK.modes.idle, anywhere: false, ...PLACES(0), faces: [1, 2, 3].map(PLACES), ways: { '2-3': WAY, '3-2': WAY }, stream: { dir: 'ascii/squid', sizes: [['48', 48]], count: 20 } } } }

/** Which files were read, in order. */
const reads: string[] = []

/** What a read answers with, as the real one does: a part of the text where one is asked for, and never more than 4 MiB of it at once. */
function answer(text: string, { offset = 0, length }: { offset?: number; length?: number }) {
  const got = text.slice(offset, length === undefined ? undefined : offset + length)
  if (got.length > 4 * 1024 * 1024) throw new Error('refused: the file is over the 4194304-byte limit')
  return { value: got }
}

function disk(on: Parameters<Parameters<typeof test>[1]>[1], files: Record<string, string>, squid: object = SQUID) {
  on('fs.list', () => ({ value: ['monkey', 'flock', 'black-hole', 'octopus', 'squid', 'eris'].map(name => ({ name, kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false })) }))
  const file = (path: string) => {
    if (path.endsWith('/ascii/monkey/skin.json')) return JSON.stringify(SKIN)
    if (/\/ascii\/(flock|black-hole|octopus|squid|eris)\//.test(path)) return path.endsWith('skin.json') ? JSON.stringify(path.includes('black-hole') ? HOLE : path.includes('octopus') ? OCTO : path.includes('/eris/') ? GODDESS : path.includes('squid') ? squid : FLOCK) : (/squid\/idle-64/.test(path) && 'faces' in (squid as typeof NYMPH).modes.idle ? facesOf(path) : /squid\/(idle|thinking)-64/.test(path) ? SWIM(Number(/-64-(\d)/.exec(path)?.[1] ?? 1) - 1, (squid as typeof SQUID).modes.idle.course) : /-64(-\d)?\.txt$/.test(path) ? (path.includes('/eris/') ? FILM : LONG) : CLOUD(40, 20)).join('\f')
    if (path.endsWith('.txt')) return FRAMES.join('\f')
    const name = Object.keys(files).find(f => path.endsWith(f))
    if (name) return files[name]!
    throw new Error(`no file ${path}`)
  }
  on('fs.read', (_, e) => {
    const path = String(e.path)
    reads.push(path)
    return answer(file(path), e)
  })
  on('fs.write', (_, e) => {
    const name = String(e.path).split('/ascii/').pop()!
    files[name] = String(e.text)
    return { value: undefined }
  })
}

test('the avatar reacts to tools and switches skins, on every surface', async ($, on) => {
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'avatar' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  const store: Record<string, unknown> = {}
  on('store.get', (_, e) => ({ value: store[e.key] }))
  on('store.set', (_, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  disk(on, {})
  let seen = 0
  on('tool.call', async () => {
    // the label waits a moment for a flight to go up with
    await clock.advance(400)
    await clock.settle()
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ ...PANE, surface })
      const running = await ui.find({ type: 'Text', text: /Running Bash/ })
      // every skin takes the one color scheme: the monkey's "running a tool" orange
      if (running && JSON.stringify(running).includes('#ffc48a')) seen++
      await ui.unmount()
    }
    return { result: {} }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const idle = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await idle.find({ type: 'Text', text: /^Idle/ }))?.text).toBe('Idle')
  await idle.unmount()

  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(seen).toBe(4)
  await clock.advance(400)
  await clock.settle()

  await $.command.run({ command: 'avatar', args: 'cat', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await term.find({ type: 'Text', text: /Pondering/ }))?.text).toMatch(/^Pondering/)
  expect(store.skin).toBe('cat')
  await term.unmount()
})

test('/avatar show holds one state to watch it, and letting go follows Claude again', async ($, on) => {
  mock.clock(on)
  on('command.register', () => ({ value: { command: 'avatar' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  disk(on, {})
  const caption = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    const t = (await ui.find({ type: 'Text', text: /^(Idle|Thinking|Writing|Running|Done)/ }))?.text
    await ui.unmount()
    return t?.replace(/[….]+$/, '') // a state in progress ends in "…"
  }
  let during: string | undefined
  on('tool.call', async () => {
    during = await caption()
    return { result: {} }
  })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect((await avatar('show writing')).text).toContain('"Writing"')
  expect(await caption()).toBe('Writing')
  // Claude runs a tool meanwhile: the pane stays on the state held
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(during).toBe('Writing')
  expect(await caption()).toBe('Writing')
  // letting go shows what Claude is doing now: back to thinking once the tool ended
  expect((await avatar('show off')).text).toContain('follows Claude again')
  expect(await caption()).toBe('Thinking')
  expect((await avatar('show dancing')).text).toContain('No state called "dancing"')
})

test('/avatar tour plays every state of each avatar in turn, then lets go; another command ends it', async ($, on) => {
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'avatar' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  disk(on, {})
  const caption = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    const t = (await ui.find({ type: 'Text', text: /^(Idle|Thinking|Writing|Running|Done)/ }))?.text
    await ui.unmount()
    return t?.replace(/[….]+$/, '')
  }
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  const pass = async (ms: number) => {
    await clock.advance(ms)
    await clock.settle()
  }
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await avatar('tour monkey > flock')).text).toContain('monkey > flock')
  await pass(4000)
  const seen: (string | undefined)[] = []
  for (let i = 0; i < 10; i++) {
    seen.push(await caption())
    await pass(8000)
  }
  const each = ['Idle', 'Thinking', 'Writing', 'Running', 'Done']
  expect(seen).toEqual([...each, ...each])
  expect(await caption()).toBe('Idle')

  // by itself: the usual route, less what isn't there (here the donut)
  expect((await avatar('tour')).text).toContain('Tour: black-hole > flock > flock > black-hole, every')
  await pass(12000)
  expect(await caption()).toBe('Thinking')
  await avatar('show writing')
  await pass(20000)
  expect(await caption()).toBe('Writing')
  expect((await avatar('black hole')).text).toContain('Avatar is now "black-hole"')
  expect((await avatar('tour black hole > monkey')).text).toContain('black-hole > monkey')
  expect((await avatar('tour nobody')).text).toContain('No skin called "nobody"')

  // a tour begun over another goes back to the avatar that was on before both; so does any other command
  await avatar('tour flock')
  await pass(4000)
  await avatar('tour monkey')
  await pass(60000)
  expect((await avatar('')).text).toContain('(now: black-hole)')
  await avatar('tour flock')
  await pass(4000)
  await avatar('show done')
  expect((await avatar('')).text).toContain('(now: black-hole)')
})

test('remote surfaces get the loop as one self-playing SVG at the chosen width', async ($, on) => {
  mock.clock(on)
  disk(on, {})
  for (const surface of REMOTE) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const drawn = JSON.stringify(await ui.drawn())
    // the loop's SVG (the other one is the plain background sheet under it)
    const sources = [...drawn.matchAll(/"source":"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]!)
    const source = sources.reduce((a, b) => (b.length > a.length ? b : a), '')
    expect(sources.some(x => x.includes('fill=\\"#04110b\\"') && x.length < 400)).toBe(true)
    expect(source.length).toBeGreaterThan(1000)
    expect(source.length).toBeLessThanOrEqual(131072)
    // a film strip played by one CSS animation: these 70 frames repeat every 11, so each of
    // the 11 is written once, and a keyframe for each of the 70 moves the strip to its frame
    expect(source).toMatch(/step-end( [\d.]+ms)? infinite/)
    expect([...source.matchAll(/%\{transform:translateY/g)].length).toBe(11)
    expect([...source.matchAll(/\d%[,{]/g)].length).toBe(COUNT)
    // it plays apart from the page at any screen scaling (see `apart`)
    expect(source).toContain('@media (resolution:1.25dppx)')
    // nothing is drawn through <use>: each copy slows the drawing's loading, and its clock
    expect(source).not.toContain('<use')
    expect(drawn).toContain('"isInteractive":true')
    // any font lays out on the grid: held to 0.6em, each run placed by its middle
    expect(source).toContain('font-size-adjust:ch-width .6')
    expect(source).toContain('text-anchor:middle')
    // an explicit width keeps the pane from shrinking to nothing
    expect(drawn).toContain('"width":560')
    // one box for every skin: 560 x 462
    expect(drawn).toContain('"height":462')
    await ui.unmount()
  }
})

test('the tuner edits a skin\'s settings and re-bakes it', async ($, on) => {
  const files: Record<string, string> = {
    'monkey.json': JSON.stringify({ model: 'monkey.blend', defaults: { zoom: 1 }, modes: { done: { motion: 'bounce', loop: 2.5 } } }),
  }
  disk(on, files)
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'avatar' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const ran: string[][] = []
  on('process.run', (_, e) => {
    ran.push([...e.argv])
    return { value: { exitCode: 0, stdout: 'done: /avatar monkey', stderr: '' } }
  })
  await $.command.run({ command: 'avatar', args: 'tune', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns: 70 } })
  expect(await ui.find({ type: 'Text', text: /Tune the avatar/ })).toBeDefined()
  await ui.select({ key: 'motion', value: 'spin' })
  await ui.select({ key: 'zoom', value: '1.35' })
  const saved = JSON.parse(files['monkey.json']!)
  expect(saved.modes.done.motion).toBe('spin')
  expect(saved.defaults.zoom).toBe(1.35)

  await ui.press({ key: 'apply' })
  await clock.advance(10)
  await clock.settle()
  expect(ran[0]?.some(a => a.endsWith('/tools/bake-ascii.mjs'))).toBe(true)
  expect(ran[0]).toContain('--no-manifest')
  expect((await ui.find({ type: 'Text', text: /Baked monkey/ }))?.text).toMatch(/^Baked monkey in/)
  await ui.unmount()
})

function pane($: Parameters<Parameters<typeof test>[1]>[0], on: Parameters<Parameters<typeof test>[1]>[1], squid?: object) {
  disk(on, {}, squid)
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'avatar' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  return clock
}

/** Each layer drawn, bottom to top: its key, its drawing, and everything it is drawn with. */
async function layersOf(ui: { drawn: () => Promise<unknown> }) {
  const out: { id: string; svg: string; all: string }[] = []
  const walk = (n: unknown): void => {
    const { props, children } = (n ?? {}) as { props?: Record<string, unknown>; children?: unknown[] }
    const id = /^layer-([\d-]+)$/.exec(String(props?.key ?? ''))?.[1]
    if (id) out.push({ id, svg: (children![0] as { props: { source: string } }).props.source, all: JSON.stringify(n) })
    else if (Array.isArray(children)) children.forEach(walk)
  }
  walk(await ui.drawn())
  return out
}

const ids = (layers: { id: string }[]) => layers.map(l => l.id)
/** Which changes the layers went up with, from the bottom up. */
const changes = (layers: { id: string }[]) => [...new Set(layers.map(l => l.id.split('-')[0]!))]

/**
 * Holds each look at the pane against the one before: what is still up is in its place at the
 * bottom, drawn with exactly what it was. The app loads a drawing again, from its beginning,
 * if anything about it changes.
 */
function steady() {
  let last: { id: string; all: string }[] = []
  return <T extends { id: string; all: string }>(now: T[]): T[] => {
    const kept = last.filter(l => now.some(n => n.id === l.id))
    expect(now.slice(0, kept.length).map(n => n.all === kept.find(l => l.id === n.id)?.all)).toEqual(kept.map(() => true))
    expect(ids(now).slice(0, kept.length)).toEqual(ids(kept))
    last = now
    return now
  }
}

// ---- reading a drawing as the browser plays it ----

/** An animation's keyframes, each time (%) with what it says. */
function keys(svg: string, name: string): [number, string][] {
  const body = new RegExp(`@keyframes ${name}\\{((?:[^{}]+\\{[^}]*\\})+)\\}`).exec(svg)?.[1] ?? ''
  return [...body.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .flatMap(m => m[1]!.split(',').map(at => [at === 'to' ? 100 : at === 'from' ? 0 : parseFloat(at), m[2]!] as [number, string]))
    .sort((a, b) => a[0] - b[0])
}
/** The one number a keyframe says: how far, or how much shows. */
const said = (css: string) => Number((/--y\)\*(-?\d+)px/.exec(css) ?? /(-?[\d.]+)(?:px\))?;?$/.exec(css))![1])

/** What a drawing may move or fade without the page: nothing else, and nothing that stays as it is. */
function sprightly(svg: string) {
  for (const [, name] of svg.matchAll(/@keyframes (\w+)\{/g)) {
    if (name === 'G' || name === 'I' || name === 'E') continue // when it is laid out, and when it leaves
    const says = keys(svg, name!).map(([, css]) => css)
    expect(new Set(says).size).toBeGreaterThan(1)
    for (const css of says) expect(css.replace(/animation-timing-function:[^;]*;?/, '')).toMatch(/^;?((transform:(translate[XY]|scale|rotate)\([^()]*(\(--[ab]\))?\)|transform:translateY\(calc\(var\(--y\)\*-?\d+px\)\)|transform:translate\(calc\((var\(--e\d+\)\*-?1|0px)\),calc\(var\(--y\)\*-?\d+px \+ (var\(--e\d+\)\*-?1|0px)\)\)|opacity:[\d.]+);?)+$/)
  }
}

test('a change of state goes up whole, takes off from the frame on screen, and touches nothing already up', { timeoutMs: 20000 }, async ($, on) => {
  const clock = pane($, on)
  // reading a file takes until the test lets it end; anything else is done at once
  let read!: () => void
  const fileRead = new Promise<void>(r => (read = r))
  on('tool.call', async (_, e) => {
    if (e.tool === 'Read') await fileRead
    return { result: {} }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const same = steady()
  let t = 0
  const until = async (end: number) => {
    while (t < end) {
      const step = Math.min(50, end - t)
      await clock.advance(step)
      t += step
      await clock.settle()
      same(await layersOf(ui))
    }
    return layersOf(ui)
  }
  const base = same(await layersOf(ui)) // the idle loop, from 0 on
  expect(changes(base).length).toBe(1)

  // idle -> tool -> thinking at once: over before it began, the tool is passed by
  await until(1000)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  let up = await until(1250)
  expect(ids(up)).toEqual(ids(base))
  while (ids(up).length === base.length && t < 5000) up = await until(t + 50)
  const wentUp = t // the app fetched it now, and its clocks start
  expect((await ui.find({ type: 'Text', text: /^Thinking/ }))?.text).toMatch(/^Thinking/)

  // all of it in one go: over what was up, the loop it ends in, and over that the flight
  expect(changes(up).length).toBe(2)
  const fresh = up.slice(base.length)
  for (const l of fresh) {
    expect(l.svg).toContain('viewBox="0 0 560 462"')
    expect(l.svg.length).toBeLessThanOrEqual(131072)
    // see-through around what it draws, and it never says a color scheme: that would paint the frame it is in
    expect(l.svg).not.toContain('overflow:hidden;background')
    expect(l.svg).not.toContain('color-scheme')
    // what flies has its place in the style sheet, never on the element: only a frame has its own there, on the strip
    expect(l.svg.slice(300).replace(/<g style="transform:translateY\(calc\(var\(--y\)\*\d+px\)\)">/g, '')).not.toContain('style="')
  }
  fresh.forEach(l => sprightly(l.svg))
  // the loop is under the flight, and begins where that touches down, before it is gone
  const flying = fresh.filter(l => l.svg.includes('style(--g:1)'))
  expect(flying.length).toBeGreaterThan(0)
  expect(fresh.slice(-flying.length)).toEqual(flying)
  const begins = Number(/#r\{animation:r [\d.]+ms step-end ([\d.]+)ms infinite/.exec(fresh[0]!.svg)![1])
  const zero = Number(/#i0\{animation:i0o? [\d.]+ms step-end ([\d.]+)ms both/.exec(flying[0]!.svg)![1])
  expect(zero).toBeGreaterThan(449) // the app has that long to load it
  expect(begins - zero).toBeGreaterThan(2000)
  // it takes off (that is the topmost of its drawings) from the idle loop's own frame, the one that is on just then, in its place and its size
  const first = /<g style="transform:translateY\(calc\(var\(--y\)\*0px\)\)"><g transform="matrix\(([\d.]+)[^"]*"><text[^>]*>\s*([^<\s])/.exec(flying[flying.length - 1]!.svg)!
  expect(Math.abs(Number(first[1]) - 462 / 252)).toBeLessThan(0.001) // 40 x 20 characters and their margin, fitted into the box
  const shown = Math.floor((wentUp + zero + 9) / (1000 / 30)) % COUNT
  expect('$#*!=;:~-,.'[shown % 11]).toBe(first[2])

  // a file is read while it flies: it lands all the same, and is seen there for a moment, and nothing already up is touched
  await until(wentUp + zero + 800)
  const reading = $.tool.call({ tool: 'Read', file_path: '/a' })
  const before = await layersOf(ui)
  let next = before
  while (changes(next).every(c => changes(before).includes(c)) && t < wentUp + 9000) next = await until(t + 50)
  const second = next.filter(l => !before.some(b => b.id === l.id))
  const off = t - wentUp + Math.min(...second.filter(l => l.svg.includes('style(--g:1)')).map(l => Number(/#i0\{animation:i0o? [\d.]+ms step-end ([\d.]+)ms both/.exec(l.svg)![1])))
  expect(off - begins).toBeGreaterThan(1500)
  expect((await ui.find({ type: 'Text', text: /^Running/ }))?.text).toMatch(/^Running Read/)
  // the first loop is long covered: it goes as the new drawings come, and only the flight they set off from stays under them
  expect(changes(next).length).toBe(2)
  expect(changes(next)).not.toContain(changes(base)[0]!)

  // the file is read: back to "thinking"; once all is still only that loop is left
  await until(t + 4000)
  read()
  await reading
  await until(t + 10000)
  const still = await layersOf(ui)
  expect(changes(still).length).toBe(1)
  expect(still.every(l => !l.svg.includes('style(--g:1)'))).toBe(true)
  await ui.unmount()
})

test('an avatar becomes the Flock avatar and another avatar, each change up in one go', { timeoutMs: 20000 }, async ($, on) => {
  const clock = pane($, on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const same = steady()
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  const drawn = new Set<string>()
  const settled = async () => {
    const seen: string[] = changes(same(await layersOf(ui)))
    let last = same(await layersOf(ui))
    let most = 0
    for (let i = 0; i < 180; i++) {
      await clock.advance(50)
      await clock.settle()
      const now = same(await layersOf(ui))
      // never two changes' worth of news at once, and never nothing at all
      expect(now.length).toBeGreaterThan(0)
      for (const c of changes(now)) if (!seen.includes(c)) seen.push(c)
      most = Math.max(most, now.length)
      for (const l of now) {
        expect(l.svg.length).toBeLessThanOrEqual(131072)
        if (!drawn.has(l.id)) sprightly(l.svg)
        drawn.add(l.id)
      }
      last = now
    }
    return { last, most, seen }
  }
  expect((await avatar('flock')).text).toContain('Avatar is now "flock"')
  const flock = await settled()
  expect(flock.seen.length).toBe(2)
  expect(changes(flock.last).length).toBe(1)
  // a long loop of characters, in as many drawings as it takes, those for later laid out later
  expect(flock.last.length).toBeGreaterThan(3)
  for (const l of flock.last) expect(l.svg).toMatch(/<text[^>]*>[^<]*~!#@!~/)

  // and out of it again
  await avatar('monkey')
  const monkey = await settled()
  expect(monkey.last.length).toBe(1)
  await ui.unmount()
})

test('a state that comes to an end of its own is seen through to it once, then "idle" takes off there', { timeoutMs: 30000 }, async ($, on) => {
  const clock = pane($, on)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  let t = 0
  const seen: { id: string; t: number }[] = []
  const pass = async (ms: number) => {
    for (const end = t + ms; t < end; t += 50) {
      await clock.advance(50)
      await clock.settle()
      for (const id of changes(await layersOf(ui))) if (!seen.some(s => s.id === id)) seen.push({ id, t })
    }
  }
  await pass(500)
  await avatar('black-hole')
  await pass(7000)
  const before = seen.length
  await $.turn.complete({ reason: 'answer', answer: 'Done.', durationMs: 1000, isAborted: false, turnId: 't1' })
  await pass(24000)
  const [done, idle, ...more] = seen.slice(before)
  expect(more).toEqual([])
  // up with it, a flight of some 2.3 s, and 130 frames to its end: the next goes up a little before that, not a round later
  const took = idle!.t - done!.t
  expect(took).toBeGreaterThan(5000)
  expect(took).toBeLessThan(900 + 2300 + 130 * 33.4 + 500)
  // the next time it is another take of it
  const takes = () => new Set(reads.filter(path => /\/done-64(-\d)?\.txt$/.test(path))).size
  const had = takes()
  await avatar('show done')
  await pass(4000)
  expect(takes()).toBe(had + 1)
  await ui.unmount()
})

test('a state seen once and then going round: "idle" waits until its first part has been, and takes off after that', { timeoutMs: 30000 }, async ($, on) => {
  const clock = pane($, on)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  let t = 0
  const seen: { id: string; t: number }[] = []
  const pass = async (ms: number) => {
    for (const end = t + ms; t < end; t += 50) {
      await clock.advance(50)
      await clock.settle()
      for (const id of changes(await layersOf(ui))) if (!seen.some(s => s.id === id)) seen.push({ id, t })
    }
  }
  await pass(500)
  await $.command.run({ command: 'avatar', args: 'squid', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  await pass(7000)
  const before = seen.length
  await $.turn.complete({ reason: 'answer', answer: 'Done.', durationMs: 1000, isAborted: false, turnId: 't1' })
  await pass(20000)
  const [done, idle, ...more] = seen.slice(before)
  expect(more).toEqual([])
  // up with it, a flight, and all the 200 frames that are seen once
  const took = idle!.t - done!.t
  expect(took).toBeGreaterThan(900 + 2600 + 200 * 33.4)
  expect(took).toBeLessThan(900 + 2600 + 200 * 33.4 + 800 + 3000 + 1200) // (done itself may have waited for a calm moment, and a whole rest takes a while longer to work out)
  await ui.unmount()
})

test('a state with no picture of its own goes on as another: the loop plays on, and only the label changes', { timeoutMs: 20000 }, async ($, on) => {
  const clock = pane($, on)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      await clock.advance(50)
      await clock.settle()
    }
  }
  const caption = async () => (await ui.find({ type: 'Text', text: /^(Idle|Thinking|Writing|Running|Done)/ }))?.text.replace(/[….]+$/, '')
  await pass(500)
  await avatar('octopus')
  await pass(9000)
  const idle = await layersOf(ui)
  for (const [show, label] of [['thinking', 'Thinking'], ['running', 'Running'], ['done', 'Done']] as const) {
    await avatar(`show ${show}`)
    await pass(4000)
    expect(await caption()).toBe(label)
    expect(changes(await layersOf(ui))).toEqual(changes(idle))
  }
  await avatar('show writing')
  await pass(5000)
  expect(await caption()).toBe('Writing')
  expect(changes(await layersOf(ui))).not.toEqual(changes(idle))
  // its files are never asked for, not even elsewhere; and a tour passes over it
  expect(reads.filter(path => /octopus\/(thinking|tool|done)-/.test(path))).toEqual([])
  expect((await avatar('tour octopus')).text).toContain('about 16 seconds')
  await pass(3000)
  expect(await caption()).toBe('Idle')
  await pass(8000)
  expect(await caption()).toBe('Writing')
  await ui.unmount()
})

test('an avatar with a picture for idle alone: that plays on through everything else, and a tour of it has one stop', async ($, on) => {
  const clock = pane($, on)
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      await clock.advance(50)
      await clock.settle()
    }
  }
  await pass(500)
  await avatar('eris')
  await pass(9000)
  const idle = changes(await layersOf(ui))
  for (const show of ['thinking', 'writing', 'running', 'done']) {
    await avatar(`show ${show}`)
    await pass(3000)
    expect(changes(await layersOf(ui))).toEqual(idle)
  }
  expect(reads.filter(path => /eris\/(thinking|talking|tool|done)-/.test(path))).toEqual([])
  // her film, read in parts, and not the small one that stands in for it where only one drawing can play
  const all = (await layersOf(ui)).map(l => l.svg).join('')
  expect([all.includes('!~.299'), all.includes('####')]).toEqual([true, false])
  expect((await avatar('tour eris')).text).toContain('about 8 seconds')
  await ui.unmount()
})

test('which face comes next: by a way while there is one, then by the flock to where she has not been for the longest, and each has its turn', () => {
  // ten, as Eris has them
  const ways = Object.fromEntries([[1, 2], [2, 3], [6, 7], [8, 9]].flatMap(([a, b]) => [[wayBetween(a!, b!), 1], [wayBetween(b!, a!), 1]]))
  expect(nextFace(10, ways, [], Math.random)).toBe(0)
  let state = 7
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  const seen = [0], times = new Array<number>(10).fill(0)
  let moves = 0, longest = 0
  for (let i = 0; i < 2000; i++) {
    const was = seen.at(-1)!, to = nextFace(10, ways, seen, random)
    expect(to).not.toBe(was)
    if (wayBetween(was, to) in ways) moves++
    longest = Math.max(longest, seen.length - 1 - seen.lastIndexOf(to))
    seen.push(to)
    times[to]!++
  }
  // four in ten of all changes are ways, none of them is seen much more or less than any other, and none stays away for long
  expect(moves / 2000).toBeGreaterThan(0.35)
  expect(Math.min(...times)).toBeGreaterThan(140)
  expect(Math.max(...times)).toBeLessThan(280)
  // from another state no way leads there: it is another one than she was in when she left
  for (let i = 0; i < 200; i++) expect(nextFace(10, ways, seen.slice(0, 40 + i), random, true)).not.toBe(seen[39 + i]!)
  expect(nextFace(2, {}, [0, 1], Math.random)).toBe(0)
})

test('an avatar with several faces goes from one to another by itself: by a way drawn beforehand where there is one, or as a flock', { timeoutMs: 60000 }, async ($, on) => {
  const clock = pane($, on, NYMPH)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      await clock.advance(50)
      await clock.settle()
    }
  }
  await pass(500)
  await avatar('squid')
  await pass(6000)
  const hold = steady()
  let up = hold(await layersOf(ui))
  const faceOf = (svg: string) => [...'PQRS'].filter(c => svg.includes(c.repeat(4))).join('')
  const been = [faceOf(up.map(l => l.svg).join(''))]
  expect(been).toEqual(['P'])
  const kinds: string[] = []
  for (let k = 0; k < 6; k++) {
    const before = changes(up)
    let t = 0
    for (; t < 40_000 && changes(up).every(c => before.includes(c)); t += 50) {
      await pass(50)
      up = hold(await layersOf(ui))
    }
    // it has been on for a while, and the next one does come
    expect([t > 3000, t < 26_000]).toEqual([true, true])
    const own = up.filter(l => !before.includes(l.id.split('-')[0]!)), flies = own.filter(l => l.svg.includes('style(--g:1)'))
    // (birds are signs of her shade; on a way there are none but hers)
    const birds = flies.some(l => [...l.svg.matchAll(/<text[^>]*>([^<]*)/g)].some(([, x]) => /[;:=!~]/.test(x!)))
    const lands = faceOf(own.filter(l => !flies.includes(l)).map(l => l.svg).join(''))
    expect(lands.length).toBe(1)
    kinds.push([been.at(-1), lands].sort().join('') === 'QR' ? 'way' : 'flock')
    // on a way she is there all the time, whole, and never away as birds
    expect(birds).toBe(kinds.at(-1) === 'flock')
    for (const l of own) expect(l.svg.length).toBeLessThan(131_072)
    been.push(lands)
    await pass(4000)
    up = hold(await layersOf(ui))
  }
  expect(new Set(been).size).toBe(4)
  expect(kinds.includes('way') && kinds.includes('flock')).toBe(true)
  // to another state from there, and back: another face again
  await avatar('show thinking')
  await pass(9000)
  await avatar('show off')
  await pass(9000)
  const now = await layersOf(ui)
  const back = faceOf(now.filter(l => l.id.split('-')[0] === changes(now).at(-1) && !l.svg.includes('style(--g:1)')).map(l => l.svg).join(''))
  expect(back.length).toBe(1)
  expect(back).not.toBe(been.at(-1))
  await ui.unmount()
})

test('a way from face to face: every frame of it is whole, written once, and the shade over the face it leaves goes with that', { timeoutMs: 20000 }, () => {
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  const frames = BETWEEN(1, 2), film = FACE(1)
  asideDrawings(film, [STRAND], { intro: [], loop: film.map((_, i) => i) }, 1000 / 30, look, { begin: 0 }, undefined, undefined, PLACES(1).water)
  const signs = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)/g)].reduce((n, [, s]) => n + s!.replace(/\s/g, '').length, 0)
  for (const limit of [130_000, 60_000]) {
    const all = wayDrawings(frames, 1000 / 30, look, 4000, WAY.after, { of: film, water: PLACES(1).water, since: 9000 }, limit).map(d => d(500))
    for (const svg of all) {
      expect(svg.length).toBeLessThanOrEqual(limit)
      expect(svg).toMatch(/^<svg/)
    }
    expect(all.reduce((n, s) => n + signs(s), 0)).toBeGreaterThan(0)
    // the shade is in one of them alone, and fades
    expect(all.filter(s => s.includes('id="v"')).length).toBe(1)
  }
})

test('a course: it goes on from round to clip to round without a break, now one way and now the other, also from idle to thinking', { timeoutMs: 60000 }, async ($, on) => {
  const clock = pane($, on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      await clock.advance(50)
      await clock.settle()
    }
  }
  // the frames a drawing has, by the names they give themselves; from the other side a name is read backwards
  const names = (svg: string) => [...new Set([...svg.matchAll(/>\s*([A-D]\d{3}|\d{3}[A-D])\s*</g)].map(m => m[1]!))]
  const right = (name: string) => (/^[A-D]/.test(name) ? name : [...name].reverse().join(''))
  const isFlight = (svg: string) => svg.includes('style(--g:1)')
  /** What comes up next, once it does: the frames of its flight, and all those it plays after that. */
  const comes = async (before: string[], most: number) => {
    let up = await layersOf(ui)
    for (let t = 0; t < most && changes(up).every(c => before.includes(c)); t += 50) {
      await pass(50)
      up = await layersOf(ui)
    }
    const own = up.filter(l => !before.includes(l.id.split('-')[0]!))
    return { flight: own.filter(l => isFlight(l.svg)).flatMap(l => names(l.svg)), loop: [...new Set(own.filter(l => !isFlight(l.svg)).flatMap(l => names(l.svg)))] } // (each once: drawings have some of the next one's as well)
  }
  await pass(500)
  await avatar('squid')
  await pass(8500)
  let up = await layersOf(ui)
  expect(changes(up).length).toBe(1)
  let on1 = names(up[0]!.svg)[0]!
  let turns = 0
  let held = 'idle', cut = false
  for (const state of ['idle', 'idle', 'thinking', 'thinking', 'idle']) {
    const before = changes(up)
    const same = state === held
    held = state
    if (!same) await avatar(`show ${state}`)
    const { flight, loop } = await comes(before, same ? 280_000 : 14_000)
    // a clip just takes over, with nothing in between; to another state it shifts
    expect(flight.length > 60 && flight.length < 80).toBe(!same)
    expect(flight.length === 0).toBe(same)
    const file = right(on1)[0]!
    const flipped = right(on1) !== on1
    if (same) {
      // all that comes next is there in one: the clip, the round after that, the clip back, and the round until it begins again
      const own = loop.filter(f => right(f)[0] === 'CD'['AB'.indexOf(file)])
      expect('CD'.split('').map(c => loop.filter(f => right(f)[0] === c).length)).toEqual([40, 60])
      expect(own.every(f => (right(f) !== f) === flipped)).toBe(true)
      for (const f of 'AB') expect(new Set(loop.filter(x => right(x)[0] === f).map(x => right(x) !== x))).toEqual(new Set([(f === file) === flipped]))
      // (of the rounds only what is seen, and that is never all of both)
      expect(loop.filter(f => 'AB'.includes(right(f)[0]!)).length).toBeLessThan(600)
      turns++
      cut = true
    } else if (cut) {
      // out of all that it goes on from where it is: at rest at most what it is just doing, and the round that this ends in;
      // busy, all that comes next is there with it as well, from the round it is in on and back to that
      cut = false
      const rounds = loop.filter(f => 'AB'.includes(right(f)[0]!)), files = new Set(loop.map(f => right(f)[0])).size
      if (state === 'thinking') expect(files).toBe(4)
      else expect(files).toBeLessThan(3)
      if (state !== 'thinking') expect(rounds.length).toBeGreaterThan(299)
      on1 = rounds.at(state === 'thinking' ? 0 : -1)!
    } else {
      expect(flight.concat(loop).every(f => (right(f) !== f) === flipped && right(f)[0] === file)).toBe(true)
    }
    await pass(6500)
    up = await layersOf(ui)
    expect(changes(up).length).toBe(1)
  }
  expect(turns).toBe(3)
  // only a turn changes which way it faces: it is the same after states with no course of their own
  for (const other of ['talking', 'done', 'talking']) {
    // (it may have turned since: which way it faces is what the last thing that came up ends in)
    up = await layersOf(ui)
    const ends = up.filter(l => l.id.split('-')[0] === changes(up).at(-1)).flatMap(l => names(l.svg)).filter(f => 'AB'.includes(right(f)[0]!)).at(-1)!
    const flipped = right(ends) !== ends
    await avatar(`show ${other}`)
    await pass(12_000)
    const before = changes(await layersOf(ui))
    await avatar('show idle')
    const { loop } = await comes(before, 14_000)
    expect(loop.length).toBeGreaterThan(200)
    expect(loop.every(f => (right(f) !== f) === flipped)).toBe(true)
    await pass(5000)
  }
  await ui.unmount()
})

test('a course, place by place: before a clip the round it sets out from, after it the one it ends in', () => {
  const leg: Leg = after(COURSE, { parts: [], round: 0, flip: false, into: 0 }, 0)
  expect(leg).toEqual({ parts: [{ file: 2, at: 0, n: 40, flip: false }], round: 1, flip: true, into: 250 })
  expect(shown(COURSE, leg, -1, 300)).toEqual({ file: 0, frame: 99, flip: false })
  expect(shown(COURSE, leg, 0, 300)).toEqual({ file: 2, frame: 0, flip: false })
  expect(shown(COURSE, leg, 39, 300)).toEqual({ file: 2, frame: 39, flip: false })
  expect(shown(COURSE, leg, 40, 300)).toEqual({ file: 1, frame: 250, flip: true })
  expect(shown(COURSE, leg, 95, 300)).toEqual({ file: 1, frame: 5, flip: true })
  expect(mirror(['  ab\n\n c   '], 6)).toEqual(['  ba\n\n    c'])
})

test('while it hunts, it lands with a hunt, and each time something new takes over it is out of sight', { timeoutMs: 20000 }, () => {
  const clip = (kind: Clip['kind'], from: number, at: number, to: number, into: number, n: number): Clip => ({ kind, n, from, at, to, into })
  const course: Course = { rounds: 2, clips: [clip('link', 0, 100, 1, 250, 80), clip('link', 1, 400, 0, 30, 80), ...[0, 1].flatMap(r => [clip('stalk', r, 200, r, 90, 490), clip('ambush', r, 340, 1 - r, 60, 490)])] }
  const random = chance(9), L = 600, ms = 1000 / 30, seen = new Set<string>()
  for (let k = 0; k < 60; k++) {
    let done = { turned: -Infinity, touched: -Infinity, worked: -Infinity, lunged: -Infinity, hid: -Infinity, last: null as number | null }
    const from: Leg = { parts: [], round: k % 2, flip: k % 3 === 0, into: Math.floor(random() * L) }
    let leg = whole(course, from, done, 0, L, ms, random)
    // it goes on again and again, from what it lands on on, without a break
    expect(shown(course, leg, 0, L)).toEqual({ file: from.round, frame: from.into, flip: from.flip })
    expect(shown(course, leg, lengthOf(leg) + 5, L)).toEqual(shown(course, leg, leg.again! + 5, L))
    for (let j = 0; j < 4; j++) {
      const hunts = huntsOf(course, leg), last = hunts.at(-1)!, { n, to, into } = course.clips[last.clip]!
      expect(shown(course, leg, last.begins, L)).toEqual({ file: course.rounds + last.clip, frame: 0, flip: last.flip })
      seen.add(leg.parts.map(p => `${p.file}:${p.n}`).join())
      // from there on what comes next has the rest of that hunt, and then other things up to the next
      done = did(course, done, last.clip, 0, ms)
      const on: Leg = { parts: [], round: to, into, flip: last.flip }, next = stretch(course, on, done, n * ms, n * ms, n * ms, false, 0, L, ms, random)!
      leg = joined(on, next.leg, Math.round((next.begins - n * ms) / ms))
      expect(shown(course, leg, 0, L)).toEqual({ file: to, frame: into, flip: last.flip })
      expect(shown(course, leg, lengthOf(leg) + 5, L)).toEqual(shown(course, leg, leg.again! + 5, L))
    }
  }
  expect(seen.size).toBeGreaterThan(60)
})

/** A course with all that it does at rest, one of each. */
const FAR: Course = {
  rounds: 2,
  clips: [
    { kind: 'turn', n: 40, from: 0, at: 100, to: 1, into: 50 },
    { kind: 'turn', n: 60, from: 1, at: 200, to: 0, into: 10 },
    { kind: 'touch', n: 80, from: 0, at: 60, to: 0, into: 150 },
    { kind: 'hide', n: 400, from: 0, at: 200, to: 0, into: 290 },
  ],
}

test('a course, at rest for long: a swim that hides, turns and feels the side over and over, and ends where it began', () => {
  const ms = 1000 / 30, random = chance(3)
  for (let k = 0; k < 50; k++) {
    const flip = k % 2 === 0
    const { leg, clips } = wander(FAR, 3, { parts: [], round: 0, flip, into: 290 }, 300, ms, random)
    expect([leg.round, leg.into, leg.flip, leg.again]).toEqual([0, 290, flip, 0])
    const kinds = clips.map(c => FAR.clips[c.clip]!.kind), n = lengthOf(leg)
    expect(kinds.at(-1)).toBe('hide')
    expect(kinds.filter(x => x === 'turn').length % 2).toBe(0)
    // some minutes; and in any five minutes of it, wherever it is, all of them
    expect(n * ms).toBeGreaterThan(6 * 60_000)
    const all = [...clips, ...clips.map(c => ({ ...c, at: c.at + n }))]
    for (const kind of ['hide', 'touch', 'turn']) {
      const at = all.filter(c => FAR.clips[c.clip]!.kind === kind).map(c => c.at * ms)
      expect(Math.max(...at.slice(1).map((t, i) => t - at[i]!))).toBeLessThan(kind === 'touch' ? 540_000 : 330_000)
    }
    // each frame leads on to the next, also from its end to its beginning, and it goes on for ever
    let last = shown(FAR, leg, 0, 300)
    for (let i = 1; k % 5 === 0 && i <= n + 50; i++) { // (all of it takes a while)
      const next = shown(FAR, leg, i, 300), clip = FAR.clips[last.file - 2], begins = FAR.clips[next.file - 2]
      const leads = next.file === last.file ? next.frame === (last.file < 2 ? (last.frame + 1) % 300 : last.frame + 1) : clip ? next.file === clip.to && next.frame === clip.into : begins!.from === last.file && next.frame === 0 && (last.frame + 1) % 300 === begins!.at
      if (!leads) throw new Error(`${JSON.stringify(last)} to ${JSON.stringify(next)}`)
      last = next
    }
    expect(shown(FAR, leg, n * 7 + 1234, 300)).toEqual(shown(FAR, leg, 1234, 300))
    // out of it at any moment something else goes on from the very picture it shows
    for (const place of [0, 777, n - 1, n, n * 3 + 4321]) {
      const left = leaves(FAR, leg, place)
      expect(shown(FAR, left.leg, left.from, 300)).toEqual(shown(FAR, leg, place, 300))
      expect(left.leg.again).toBe(undefined)
      expect(left.leg.parts.length).toBeLessThan(2)
    }
  }
})

test('a rest, for it to land with: it hides when that is due, goes on again and again from there, and is not too much', () => {
  const ms = 1000 / 30, random = chance(5), course: Course = { ...FAR, clips: [...FAR.clips, { kind: 'face', n: 50, from: 0, at: 30, to: 1, into: 20 }, { kind: 'link', n: 50, from: 1, at: 90, to: 0, into: 40 }] }
  const kinds = new Set<string>()
  for (let k = 0; k < 60; k++) {
    const { leg, clips, n } = resting(course, { parts: [], round: k % 2, flip: k % 3 === 0, into: (k * 37) % 300 }, 300, ms, random)!
    const long = lengthOf(leg), what = clips.map(c => course.clips[c.clip]!.kind)
    what.forEach(kind => kinds.add(kind))
    expect(what.filter(kind => kind === 'hide').length).toBe(1)
    expect(what.at(-1)).toBe('hide')
    expect(clips.at(-1)!.at * ms).toBeGreaterThan(209_000)
    expect(clips.at(-1)!.at * ms).toBeLessThan(300_000)
    expect(n).toBeLessThan(LANDS + 1)
    // it lands where it was to, and from its end it goes on as it did the first time, in one flow, also the same way round
    expect(shown(course, leg, 0, 300)).toEqual({ file: k % 2, frame: (k * 37) % 300, flip: k % 3 === 0 })
    expect(shown(course, leg, long, 300)).toEqual(shown(course, leg, leg.again!, 300))
    expect([leg.round, leg.into, leg.flip]).toEqual(Object.values(shown(course, leg, leg.again!, 300)))
    for (const { clip, at } of clips) expect([shown(course, leg, at, 300).file, shown(course, leg, at, 300).frame, (shown(course, leg, at - 1, 300).frame + 1) % 300]).toEqual([2 + clip, 0, course.clips[clip]!.at])
  }
  expect([...kinds].sort()).toEqual(['face', 'hide', 'link', 'touch', 'turn'])
})

test('at rest for long, it is sent a swim that goes on by itself: hiding, turning and feeling the side, with nothing more from here', { timeoutMs: 60000 }, async ($, on) => {
  const clock = pane($, on, { ...SQUID, modes: Object.fromEntries(Object.entries(SQUID.modes).map(([k, m]) => [k, 'course' in m ? { ...m, course: FAR } : m])) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  await avatar('squid')
  const updates: { t: number; svg: string }[] = []
  let was = ''
  for (let t = 0; t < 20 * 60_000; t += 250) {
    await clock.advance(250)
    if (t % 1000) continue
    const up = await layersOf(ui), id = changes(up).at(-1)!
    if (id !== was) updates.push({ t, svg: up.filter(l => l.id.startsWith(`${id}-`)).map(l => l.svg).join('') })
    was = id
  }
  // (the files of its course: A and B the rounds, C and D the turns there and back, E the touch, F where it hides)
  const has = (svg: string) => [...new Set([...svg.matchAll(/>\s*(?:([A-F])\d{3}|\d{3}([A-F]))/g)].map(m => (m[1] ?? m[2])!))].sort().join('')
  // it lands with all that it does until it has hidden for the first time: until then nothing takes over from anything, as that might show
  const landed = updates.findIndex(u => /[A-F]/.test(has(u.svg)))
  const far = updates.slice(landed + 1).filter(u => has(u.svg) === 'ABCDEF') // (by chance what it lands with may have some of each, too)
  expect(has(updates[landed]!.svg)).toContain('F')
  expect(updates[landed + 1]!.t - updates[landed]!.t).toBeGreaterThan(200_000)
  expect(updates[landed + 1]).toBe(far[0]!)
  // by the time the machine this runs on may go to sleep it has one, and one after another comes for as long as it doesn't
  expect(far[0]!.t).toBeLessThan(330_000)
  expect(far.length).toBeGreaterThan(1)
  expect(updates.indexOf(far.at(-1)!) - updates.indexOf(far[0]!)).toBe(far.length - 1)
  expect(far[1]!.t - far[0]!.t).toBeGreaterThan(5 * 60_000)
  // and it takes no longer than ever to be off to something else from there
  await avatar('show thinking')
  for (let t = 0; t < 8000; t += 50) {
    await clock.advance(50)
    await clock.settle()
  }
  expect(has((await layersOf(ui)).filter(l => !l.id.startsWith(`${was}-`)).map(l => l.svg).join(''))).not.toBe('')
  await ui.unmount()
})

test('a stretch of its course comes in one update, one clip after another, at rest as well as while it is busy', { timeoutMs: 60000 }, async ($, on) => {
  const links: Course = { rounds: 2, clips: [{ kind: 'link', n: 40, from: 0, at: 100, to: 1, into: 250 }, { kind: 'link', n: 60, from: 1, at: 200, to: 0, into: 10 }] }
  const clock = pane($, on, { ...SQUID, modes: Object.fromEntries(Object.entries(SQUID.modes).map(([k, m]) => [k, 'course' in m ? { ...m, course: links } : m])) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  const pass = async (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      await clock.advance(50)
      await clock.settle()
    }
  }
  const clips = (svg: string) => [...svg.matchAll(/>\s*([CD])\d{3}\s*</g)].map(m => m[1]!)
  await pass(500)
  await avatar('squid')
  await pass(8500)
  for (const state of ['idle', 'thinking']) {
    await avatar(`show ${state}`)
    await pass(8000)
    const before = changes(await layersOf(ui))
    let up = await layersOf(ui)
    if (state === 'thinking') {
      // that is there as it lands, and nothing takes over from it for the first minute
      expect(new Set(up.flatMap(l => clips(l.svg))).size).toBe(2)
      await pass(50_000)
      expect(changes(await layersOf(ui)).at(-1)).toBe(before.at(-1))
      continue
    }
    for (let t = 0; t < 90_000 && changes(up).every(c => before.includes(c)); t += 50) {
      await pass(50)
      up = await layersOf(ui)
    }
    const now = up.filter(l => !before.includes(l.id.split('-')[0]!))
    expect(new Set(now.flatMap(l => clips(l.svg))).size).toBe(2)
  }
  await ui.unmount()
})

test('a course, one thing after another: cut anywhere, it shows the very same from there on', () => {
  let leg: Leg = after(COURSE, { parts: [], round: 0, flip: false, into: 280 }, 0)
  // (on into the round that ends in, past its end, until it comes to where the next one sets out)
  const next = COURSE.clips.findIndex(c => c.from === leg.round)
  const waits = (COURSE.clips[next]!.at - leg.into + 300) % 300 + 300
  leg = after(COURSE, leg, next, waits)
  const n = lengthOf(leg)
  expect(n).toBe(40 + waits + COURSE.clips[next]!.n)
  const all = Array.from({ length: n + 400 }, (_, k) => shown(COURSE, leg, k, 300))
  // each part begins with what would have come next
  const { from, at } = COURSE.clips[next]!
  expect(shown(COURSE, leg, 40 + waits - 1, 300)).toEqual({ file: from, frame: (at + 299) % 300, flip: true })
  for (const a of [0, 7, 40, 55, 40 + waits + 3, n, n + 350]) {
    const rest = since(leg, a, 300)
    expect(Array.from({ length: 50 }, (_, k) => shown(COURSE, rest, k, 300))).toEqual(all.slice(a, a + 50))
    const parts = between(leg, a, a + 50, 300)
    expect(Array.from({ length: 50 }, (_, k) => shown(COURSE, { ...leg, parts }, k, 300))).toEqual(all.slice(a, a + 50))
  }
})

test('what comes next on a course: by chance, turns and touches only now and then, and touches only at rest', () => {
  const clip = (kind: Clip['kind']) => ({ kind, n: 100, from: 0, at: 0, to: 0, into: 0 })
  const course: Course = { rounds: 1, clips: [clip('link'), clip('turn'), clip('touch'), clip('push'), clip('tread')] }
  const leg: Leg = { parts: [], round: 0, flip: false, into: 0 }
  const worked: number[] = []
  for (const calm of [true, false]) {
    const random = chance(7)
    const past = { turned: -Infinity, touched: -Infinity, worked: -Infinity, lunged: -Infinity, hid: -Infinity, last: null as number | null }
    const at: Record<string, number[]> = { link: [], turn: [], touch: [], push: [], tread: [] }
    const waits: number[] = []
    for (let t = 0; t < 3600_000; ) {
      const { clip: k, wait } = choose(course, leg, past, t, calm, 0, random)!
      waits.push(wait)
      t += wait
      const { kind } = course.clips[k]!
      at[kind]!.push(t)
      past.last = k
      if (kind === 'turn') past.turned = t
      if (kind === 'touch') past.touched = t
      if (kind === 'push' || kind === 'tread') past.worked = t
    }
    const apart = (ts: number[]) => ts.slice(1).map((t, i) => t - ts[i]!)
    expect(Math.min(...waits)).toBeGreaterThan(calm ? 9_900 : 1_900)
    expect(Math.min(...apart(at.turn!))).toBeGreaterThan(16_000)
    expect(at.turn!.length).toBeGreaterThan(20)
    if (calm) {
      expect(at.touch!.length).toBeGreaterThan(5)
      expect(Math.min(...apart(at.touch!))).toBeGreaterThan(70_000)
    } else expect(at.touch!.length).toBe(0)
    // it works its arms at both, but more often while it thinks
    const works = [...at.push!, ...at.tread!].sort((a, b) => a - b)
    expect(Math.min(...apart(works))).toBeGreaterThan(calm ? 30_000 : 11_000)
    worked.push(works.length)
    // no beat to it: how far apart the turns are is seldom twice the same
    expect(new Set(apart(at.turn!).map(t => Math.round(t / 1000))).size).toBeGreaterThan(at.turn!.length * 0.12)
  }
  expect(worked[0]!).toBeGreaterThan(10)
  expect(worked[1]!).toBeGreaterThan(worked[0]! * 2)
  // while it thinks, what comes round soon is likelier than what would be long in coming; at rest that is no matter
  const early = (calm: boolean) => {
    const random = chance(5), past = { turned: 0, touched: 0, worked: 0, lunged: 0, hid: 0, last: null }
    return Array.from({ length: 1000 }, () => choose({ rounds: 1, clips: [clip('link'), { ...clip('link'), at: 9 }] }, leg, past, 0, calm, 0, random, c => (c.at ? 15_000 : 0))).filter(n => n!.clip === 0).length
  }
  expect(early(false)).toBeGreaterThan(900)
  expect(early(true)).toBeLessThan(600)
  // it faces us now and then: it comes to that round only by a clip of its own, stays for a while, and does not often begin there
  const front: Course = { rounds: 2, clips: [clip('link'), { ...clip('face'), to: 1 }, { ...clip('turn'), from: 1 }] }
  expect([faces(front, 0), faces(front, 1)]).toEqual([false, true])
  const random = chance(3)
  const begins = Array.from({ length: 2000 }, () => anyRound(front, random))
  expect(begins.filter(k => k === 1).length / 2000).toBeGreaterThan(0.16)
  expect(begins.filter(k => k === 1).length / 2000).toBeLessThan(0.24)
  // back from where it went when it was done it mostly faces us, but not always
  const back = Array.from({ length: 2000 }, () => anyRound(front, random, FACES.back)).filter(k => k === 1).length / 2000
  expect(back).toBeGreaterThan(0.7)
  expect(back).toBeLessThan(0.8)
  expect(anyRound(course, random)).toBe(0)
  for (const calm of [true, false]) {
    const next = choose(front, { ...leg, round: 1 }, { turned: -Infinity, touched: 0, worked: 0, lunged: 0, hid: 0, last: null }, 0, calm, 0, random)!
    expect(next.clip).toBe(2)
    expect(next.wait).toBeGreaterThan(8_999)
    expect(next.wait).toBeLessThan(20_001)
  }
  // after an hour at rest it does as much as ever
  expect(choose(course, leg, { turned: 0, touched: 0, worked: 0, lunged: 0, hid: 0, last: null }, 0, true, 3600_000, () => 0.5)!.wait).toBe(21_000)
})

test('on a tour it hides and hunts as soon as it has landed, all in one update, and is seen through to the end of that', { timeoutMs: 60000 }, async ($, on) => {
  const hunts: Course = { rounds: 2, clips: [{ kind: 'link', n: 40, from: 0, at: 100, to: 1, into: 250 }, { kind: 'link', n: 60, from: 1, at: 200, to: 0, into: 10 }, { kind: 'stalk', n: 300, from: 1, at: 5, to: 1, into: 5 }] }
  // where it sets out from, a little before the clip, whichever way it faces; with one arm twice as often as with two
  for (const flip of [false, true]) {
    const leg = hunting(hunts, flip, () => 0.9)!
    expect(shown(hunts, leg, 0, 300)).toEqual({ file: 1, frame: 285, flip })
    expect(shown(hunts, leg, 20, 300)).toEqual({ file: 4, frame: 0, flip })
    expect(shown(hunts, leg, 320, 300)).toEqual({ file: 1, frame: 5, flip })
  }
  expect(hunting(COURSE, false, () => 0)).toBe(null)
  const both: Course = { rounds: 1, clips: (['stalk', 'ambush', 'ambush', 'link'] as const).map(kind => ({ kind, n: 50, from: 0, at: 9, to: 0, into: 9 })) }
  const random = chance(5), which = Array.from({ length: 2000 }, () => hunting(both, false, random)!.parts.at(-1)!.file)
  expect(which.includes(4)).toBe(false)
  expect(Math.abs(which.filter(f => f === 1).length / 2000 - 2 / 3)).toBeLessThan(0.05)

  const clock = pane($, on, { ...SQUID, modes: Object.fromEntries(Object.entries(SQUID.modes).map(([k, m]) => [k, 'course' in m ? { ...m, near: [], course: hunts } : m])) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const avatar = (args: string) => $.command.run({ command: 'avatar', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  let t = 0
  /** Until something new comes up: that, and when. */
  const comes = async (most: number) => {
    const before = changes(await layersOf(ui))
    for (const end = t + most; t < end; t += 50) {
      await clock.advance(50)
      await clock.settle()
      const own = (await layersOf(ui)).filter(l => !before.includes(l.id.split('-')[0]!))
      if (own.length) return { at: t, clip: new Set(own.flatMap(l => [...l.svg.matchAll(/>\s*(E\d{3}|\d{3}E)\s*</g)].map(m => m[1]!))).size }
    }
    return null
  }
  await comes(3000)
  await avatar('show thinking')
  await comes(9000)
  // (held, it hunts when it comes to that: what it lands in has nothing of it)
  expect((await comes(1))?.clip ?? 0).toBe(0)
  await avatar('tour squid')
  const seen = []
  for (let i = 0; i < 3; i++) seen.push((await comes(30_000))!)
  // each of the two is there with all of the clip, and the next comes only once that is over
  const hunted = seen.filter(s => s.clip)
  expect(hunted.map(s => s.clip)).toEqual([300, 300])
  expect(seen[2]!.at - seen[1]!.at).toBeGreaterThan(9_000)
  await avatar('show idle')
  await ui.unmount()
})

test('while it is busy, what comes next is a while that ends right where it began, whatever it holds, and is not too much', { timeoutMs: 20000 }, () => {
  const link = (from: number, at: number, to: number, into: number, kind: Clip['kind'] = 'link', n = 100): Clip => ({ kind, n, from, at, to, into })
  const course: Course = { rounds: 3, clips: [link(0, 100, 1, 250), link(1, 400, 2, 30), link(2, 200, 0, 10), link(0, 300, 0, 420, 'turn'), link(1, 90, 1, 200, 'push'), link(2, 500, 2, 40, 'tread')] }
  const random = chance(23), L = 600, ms = 1000 / 30
  let leg: Leg = { parts: [], round: 0, flip: false, into: 40 }, past = { turned: -Infinity, touched: -Infinity, worked: -Infinity, lunged: -Infinity, hid: -Infinity, last: null as number | null }
  let now = 0, ends = 0
  for (let i = 0; i < 200; i++) {
    const s = stretch(course, leg, past, now, ends, now + 3000, false, 0, L, ms, random)!
    expect(s.begins).toBeGreaterThan(now + 2999)
    // it sets out from the round that is on, just as that comes to it
    const first = shown(course, s.leg, 0, L), clip = course.clips[first.file - course.rounds]!
    expect([clip.from, first.frame, first.flip]).toEqual([leg.round, 0, leg.flip])
    expect(Math.round((s.begins - ends) / ms + leg.into - clip.at + 100 * L) % L).toBe(0)
    // each part goes on where the last one came out, and after the last of them comes the first again
    const n = lengthOf(s.leg)
    expect(s.leg.again).toBe(0)
    expect(n * ms).toBeGreaterThan(14_900)
    const out = (p: (typeof s.leg.parts)[number]) => {
      const c = course.clips[p.file - course.rounds]
      return c ? [c.to, c.into, c.kind === 'turn' ? !p.flip : p.flip] : [p.file, (p.at + p.n) % L, p.flip]
    }
    const into = (p: (typeof s.leg.parts)[number]) => {
      const c = course.clips[p.file - course.rounds]
      return c ? [c.from, c.at, p.flip] : [p.file, p.at % L, p.flip]
    }
    s.leg.parts.forEach((p, k) => expect(into(s.leg.parts[(k + 1) % s.leg.parts.length]!)).toEqual(out(p)))
    expect(shown(course, s.leg, n + 7, L)).toEqual(shown(course, s.leg, 7, L))
    // no more than fits into some thirty drawings
    expect(pictures(s.leg, course, L)).toBeLessThan(1700)
    // each clip is told of when it comes, also those on the way back
    expect(s.marks.length).toBe(s.leg.parts.filter(p => p.file >= course.rounds).length)
    expect(s.marks.at(-1)!.flip).toBe(leg.flip)
    past = s.marks.at(-1)!.past
    leg = { ...s.leg, parts: [], again: undefined }
    ends = s.begins + n * ms
    now = ends - 9000
  }
  // at rest, too; and it never feels the side right after something new has come up, where that might show as a skip
  const rests: Course = { rounds: 3, clips: [...course.clips, link(0, 10, 0, 110, 'touch'), link(1, 10, 1, 110, 'touch'), link(2, 10, 2, 110, 'touch'), link(0, 180, 0, 300, 'hide')] }
  let touches = 0
  for (let i = 0; i < 200; i++) {
    // (at rest for just a while: it is not to hide for long)
    const s = stretch(rests, leg, { ...past, touched: -Infinity, hid: -Infinity }, 0, 0, 3000, true, 0, L, ms, random)!
    const kinds = s.marks.map(m => rests.clips[m.past.last!]!.kind)
    expect(kinds[0]).not.toBe('touch')
    expect(kinds).not.toContain('hide')
    expect(s.begins + lengthOf(s.leg) * ms).toBeLessThan(220_001)
    touches += kinds.filter(k => k === 'touch').length
    expect(s.leg.again === 0 || s.marks.length === 1).toBe(true)
  }
  expect(touches).toBeGreaterThan(40)
  // when it is to hide soon, one thing at a time; and then just that, with its round after it
  for (const [long, kind] of [[185_000, null], [212_000, 'hide']] as const) {
    const s = stretch(rests, { parts: [], round: 0, flip: false, into: 0 }, { ...past, hid: -Infinity }, 0, 0, 3000, true, long, L, ms, random)!
    expect([s.marks.length, s.leg.parts.length, s.leg.again]).toEqual([1, 1, undefined])
    if (kind) expect(rests.clips[s.marks[0]!.past.last!]!.kind).toBe(kind)
  }
})

test('what comes next on a course: it hides only once it has been at rest for three and a half minutes, and lunges only now and then', () => {
  const clip = (kind: Clip['kind'], at = 0) => ({ kind, n: 100, from: 0, at, to: 0, into: 0 })
  const course: Course = { rounds: 1, clips: [clip('link'), clip('turn'), clip('hide', 9), clip('hide', 3), clip('stalk'), clip('stalk'), clip('ambush'), clip('ambush')] } // (as many of each as a round has)
  const leg: Leg = { parts: [], round: 0, flip: false, into: 0 }
  for (const calm of [true, false]) {
    const random = chance(11), past = { turned: -Infinity, touched: -Infinity, worked: -Infinity, lunged: -Infinity, hid: -Infinity, last: null as number | null }
    const hides: number[] = [], hunts: number[] = [], ways: Record<string, number> = {}
    for (let t = 0; t < 4 * 3600_000; ) {
      const { clip: k, wait } = choose(course, leg, past, t, calm, t, random, c => c.at * 1000)!
      t += wait
      past.last = k
      const { kind } = course.clips[k]!
      if (kind === 'turn') past.turned = t
      if (kind === 'stalk' || kind === 'ambush') {
        hunts.push((past.lunged = t))
        ways[kind] = (ways[kind] ?? 0) + 1
      }
      if (kind === 'hide') {
        // the first time, the one that is soonest
        if (!hides.length) expect(k).toBe(3)
        hides.push((past.hid = t))
      }
    }
    const apart = (ts: number[]) => ts.slice(1).map((t, i) => t - ts[i]!)
    expect(Math.min(...apart(hunts))).toBeGreaterThan(8_000)
    // with two arms half as often as with one
    expect(Math.abs(ways.ambush! / ways.stalk! - 0.5)).toBeLessThan(0.12)
    if (!calm) {
      expect(hides).toEqual([])
      continue
    }
    expect(hides[0]!).toBeGreaterThan(209_000)
    expect(hides[0]!).toBeLessThan(216_000)
    expect(hides.length).toBeGreaterThan(3)
    // and for as long as it rests, again and again
    expect(Math.min(...apart(hides))).toBeGreaterThan(195_000)
    expect(Math.max(...apart(hides))).toBeLessThan(260_000)
    // where some set out from the same frame, and differ only in how long it stays hidden, it is any of them
    const alike: Course = { rounds: 1, clips: [clip('link'), clip('hide', 3), clip('hide', 9), clip('hide', 3), clip('hide', 3)] }
    const first = Array.from({ length: 300 }, () => choose(alike, leg, { ...past, hid: -Infinity }, 205_000, true, 205_000, random, c => c.at * 1000)!.clip)
    expect([1, 2, 3, 4].map(k => first.filter(c => c === k).length > 60)).toEqual([true, false, true, true])
    // at rest again after something else, it is the full time again
    expect(choose(course, leg, { ...past, hid: 0 }, 500_000, true, 205_000, random, c => c.at * 1000)).toEqual({ clip: 3, wait: 5_000 })
  }
})

test('a flight comes out of the loop it leaves and glides into the one it lands in: no lurch at either end', { timeoutMs: 20000 }, async () => {
  const cols = 60
  const rows = 24
  // a bright disc that swims about, small or big
  const disc = (big: number, x0: number) => (ms: number) => {
    const x = x0 + 4 * Math.sin(ms / 900)
    return { s: 1, ox: 80, oy: 60, lines: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => ' .,-~:;=!*#$@'[Math.max(0, Math.round(12 * (1 - ((c - x) / big) ** 2 - ((r - 12) / (big / 2)) ** 2)))]).join('')) }
  }
  for (const id of [0, 1, 2]) {
    const f = finish(murmuration(disc(20, 26), disc(14, 34), id, { width: 560, height: 462 }))
    const shades = f.frames.map(p => {
      const g = new Map<string, number>()
      p.lines.forEach((l, r) => [...l].forEach((ch, c) => ch !== ' ' && g.set(`${Math.round((p.ox + 6 * c) / 6)},${Math.round((p.oy + 12 * r) / 12)}`, ' .,-~:;=!*#$@'.indexOf(ch))))
      return g
    })
    const moves = shades.slice(1).map((g, k) => [...new Set([...g.keys(), ...shades[k]!.keys()])].reduce((n, q) => n + Math.abs((g.get(q) ?? 0) - (shades[k]!.get(q) ?? 0)), 0))
    const touch = Math.round(f.lands / f.ms)
    const mean = (a: number, b: number) => moves.slice(a, b).reduce((p, q) => p + q, 0) / (b - a)
    const aloft = mean(30, touch - 30)
    // it slows down all the way in: just before it lands, it hardly moves any more
    expect(mean(touch - 5, touch)).toBeLessThan(0.55 * aloft)
    expect(mean(12, 17)).toBeLessThan(0.8 * aloft)
    // and no single picture jumps
    for (let k = 2; k < moves.length - 2; k++) expect(moves[k]!).toBeLessThan(1.8 * mean(k - 2, k + 3) + 60)
  }
})

test('it lands in the middle of a stroke, quick at first, and slows down to its own pace without a jolt', () => {
  for (const quick of [undefined, 0.7]) {
    const course: Course = { rounds: 1, clips: [], ...(quick ? { quick } : {}) }
    const steps = Array.from({ length: 160 }, (_, i) => glided(course, i - 29) - glided(course, i - 30))
    const pace = (from: number) => steps.slice(from, from + 10).reduce((a, b) => a + b, 0) / 10
    expect(glided(course, 0)).toBe(0)
    expect(Math.abs(pace(20) - 1 - (quick ?? 2))).toBeLessThan(0.15)
    for (let k = 20; k < 140; k += 10) expect(pace(k + 10)).toBeLessThanOrEqual(pace(k) + 0.11)
    expect(steps.slice(125).every(n => n === 1)).toBe(true)
    expect(glided(course, GLIDE)).toBe(GLIDE + ahead(course))
  }
  // thrown a little by the flock it comes out of: nearly as far as that goes as it lands, a little farther, and back without a jolt
  const way = Array.from({ length: 160 }, (_, i) => thrown([20, -9], i - 40)), at = (k: number) => way[k + 40]!
  expect(Math.abs(Math.max(...way.map(([x]) => x)) - 20)).toBeLessThan(0.5)
  expect(at(0)[0]).toBeGreaterThan(14)
  expect(at(5)[0]).toBeGreaterThan(at(0)[0])
  expect(at(-12).map(Math.abs)).toEqual([0, 0])
  expect(at(GLIDE - 12).map(Math.abs)).toEqual([0, 0])
  way.slice(2).forEach(([x], i) => expect(Math.abs(x - 2 * way[i + 1]![0] + way[i]![0])).toBeLessThan(0.3))
  // and where it moves the most
  const round = Array.from({ length: 100 }, (_, f) => ' '.repeat(f > 40 && f < 70 ? f : 40) + '@@')
  const random = chance(2)
  expect(Array.from({ length: 20 }, () => lively(round, random)).filter(f => f > 5 && f < 90).length).toBeGreaterThan(17)
})

test('a murmuration leaves from any frame and lands on the loop as it plays', { timeoutMs: 20000 }, () => {
  const film = (at: number): End => ms => ring(Math.floor((at + ms) / 33.34) + 100)
  const same = (p: Placed, q: Placed) => expect(p.lines).toEqual(q.lines)
  const box = { width: 560, height: 462 }
  let was: End = film(0)
  for (let k = 0; k < 4; k++) {
    const [from, to] = [was, film(3000 * k)]
    const f = finish(murmuration(ms => from(700 * k + ms), to, k, box))
    // off from what is on, a while as that plays on; down on the loop's own frame, and on with it
    same(f.at(0), from(700 * k + 9))
    same(f.at(100), from(700 * k + 109))
    same(f.at(f.lands + 5), to(9))
    same(f.at(f.length + 200), to(f.length + 200 - f.lands))
    // in between nothing but characters, faint to heavy, and never past the box
    for (const p of f.frames) {
      p.lines.forEach((l, r) => {
        expect([...l].every(c => DENSITY.includes(c))).toBe(true)
        if (l.trim()) expect(p.oy + (r + 1) * 12 * p.s).toBeLessThanOrEqual(462 + 12)
      })
    }
    was = f.at // the next sets off from the middle of this one
  }
})

test('the dance: twists with one, two or three turns, the other way round first, each frame following on the last', () => {
  const d = { clips: [10, 6, 14] as [number, number, number], round: 2 }
  const forward = twist(d, 2)
  expect(forward.length).toBe(10 + 6 * 4 + 14)
  expect(twist(d, 2, true)).toEqual([...forward].reverse())
  const counts = new Set<number>()
  for (let seed = 1; seed < 40; seed++) {
    const { intro, loop } = dance(d, seed, 2)
    // it starts at the ring and turns there: the way back to it and the way on from it are the same frame
    expect(intro[0]).toBe(29)
    expect(intro[intro.length - 1]).toBe(0)
    expect(loop[0]).toBe(0)
    expect(loop[loop.length - 1]).toBe(29)
    // one frame after another: the next one, or round again within the spin, or on from ring to ring
    loop.forEach((f, i) => {
      const next = loop[(i + 1) % loop.length]!
      expect(next === f + 1 || (f === 15 && next === 10) || (f === 29 && next === 0)).toBe(true)
    })
    const turns = loop.join().split(/(?:^|,)29(?:,|$)/).filter(Boolean).map(t => (t.split(',').length - 10 - 13) / 12)
    turns.forEach(n => counts.add(n))
    expect(turns.some((n, i) => n === turns[i + 1] && n === turns[i + 2])).toBe(false)
    expect(dance(d, seed, 0).intro).toEqual([])
  }
  expect([...counts].sort()).toEqual([1, 2, 3])
  const r = chance(7)
  expect([r(), r(), r()]).not.toEqual([chance(8)(), chance(8)(), chance(8)()])
})

/** An element's animation in a drawing: how long, from when, and what it says when. */
function timing(svg: string, id: string) {
  const m = new RegExp(`#${id}\\{animation:${id} ([\\d.]+)ms step-end ([\\d.]+)ms( infinite)?( both)?`).exec(svg)
  return m ? { whole: Number(m[1]), from: Number(m[2]), again: !!m[3], keys: keys(svg, id) } : null
}

/** What it says at `t`; `base` is what the element says without it, also `before` it begins if it doesn't say so itself then. */
function at(a: ReturnType<typeof timing>, t: number, base: string, before: boolean): { css: string; to?: string; part?: number } {
  if (!a) return { css: base }
  let u = t - a.from
  if (u < 0) return { css: before ? a.keys[0]![1] : base }
  // (without a last keyframe of its own it goes back to what it is without the animation)
  if (!a.again && u >= a.whole) return { css: a.keys[a.keys.length - 1]![0] === 100 ? a.keys[a.keys.length - 1]![1] : base }
  u = ((u % a.whole) / a.whole) * 100
  const n = a.keys.filter(([k]) => k <= u + 1e-5).length - 1
  return { css: a.keys[n]![1], to: a.keys[n + 1]?.[1], part: a.keys[n + 1] ? (u - a.keys[n]![0]) / (a.keys[n + 1]![0] - a.keys[n]![0]) : 0 }
}

const opacity = (css: string) => (/translateX\(0px\)/.test(css) ? Number(/opacity:([\d.]+)/.exec(css)![1]) : 0)

test('a loop in several drawings goes on without a hop or a gap, though the clock of each may be a few tenths of a second off', { timeoutMs: 20000 }, () => {
  const frames = Array.from({ length: 90 }, (_, i) => `${String.fromCharCode(97 + (i % 26))}${i}`.padEnd(400, i % 2 ? 'x' : 'y'))
  const all = Array.from({ length: 64 }, (_, i) => i)
  const plays = [
    dance({ clips: [30, 18, 42], round: 6 }, 3, 2, 3),
    { intro: all.slice(0, 20), loop: all.slice(20) }, // some are seen once, and only the others go round (see `once` in skins.ts)
    { intro: [40, 42, 44, 46, 48, 50, 51], loop: [...all.slice(52), ...all.slice(0, 52)] }, // it lands quick at first, in the midst of a round
    { intro: [], loop: all },
    { intro: all, loop: [63] }, // as a flight is
  ]
  plays.forEach((play, which) => {
    const some = which ? frames.slice(0, 64) : frames
    const ms = 1000 / 30
    const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
    // (and one that a flock has thrown to the side a little, on its way back from there in its first pictures, is as far off in all of them)
    const thrown = Array.from({ length: Math.min(40, play.intro.length) }, (_, k) => [0.75 * Math.round((40 - k) / 3), -3] as [number, number])
    const parts = loopDrawings(some, play, ms, look, { begin: 200, on: 100, thrown }, which ? 20000 : 33000).map(d => d(500))
    expect(parts.length).toBeGreaterThan(2)
    const drawn = parts.map(svg => ({
      own: new Map([...svg.matchAll(/<g style="transform:translateY\(calc\(var\(--y\)\*(\d+)px\)\)"><text[^>]*>(\w+)/g)].map(m => [Number(m[1]), m[2]!])),
      still: (id: string) => new RegExp(`#${id}\\{(opacity:[^}]*)\\}`).exec(svg)?.[1],
      times: { i: timing(svg, 'i'), a: timing(svg, 'a'), r: timing(svg, 'r'), b: timing(svg, 'b') },
    }))
    const SHOWN = 'opacity:1;transform:translateX(0px)'
    /** What each drawing shows, and how much of it is to be seen, with their clocks behind by so much; and how much of what is under them all. */
    const see = (t: number, behind: number[]) => {
      let under = 1
      const seen: { frame: string; much: number; clock: number; side: number }[] = []
      for (let k = drawn.length - 1; k >= 0; k--) {
        const d = drawn[k]!, clock = t - behind[k]!
        const much = (['a', 'b'] as const).reduce((n, id) => {
          const now = at(d.times[id], clock, d.still(id) ?? SHOWN, id === 'a'), here = opacity(now.css)
          return n * (/linear/.test(now.css) && now.to !== undefined ? here + (opacity(now.to) - here) * now.part! : here)
        }, 1)
        const down = -said(at(d.times.i, clock, 'translateY(0px)', true).css) - said(at(d.times.r, clock, 'translateY(0px)', false).css)
        if (much * under > 0.01) seen.push({ frame: d.own.get(Math.round(down)) ?? 'none', much: much * under, clock, side: Number(/translate\(calc\(var\(--e(\d+)/.exec(at(d.times.i, clock, '', true).css)?.[1] ?? 0) })
        under *= 1 - much
      }
      return { seen, under }
    }
    const order = [...play.intro, ...play.loop, ...play.loop, ...play.loop]
    const aside = (clock: number) => (thrown[Math.floor((clock - 700) / ms + 1e-6)]?.[0] ?? 0) / 0.75
    const right = (clock: number) => frames[order[Math.min(order.length - 1, Math.max(0, Math.floor((clock - 700) / ms + 1e-6)))]!]!
    const until = play.intro.length + (play.loop.length > 1 ? 2 * play.loop.length : 10)
    for (const most of [0, 125, 200]) {
      const r = chance(32 + which)
      for (let round = 0; round < (most ? 2 : 1); round++) {
        // the ones above are mostly the later ones; and once any may be
        const behind = drawn.map(() => r() * most)
        if (round) behind.sort((a, b) => a - b)
        for (let k = 0; k < until; k++) {
          const t = 700 + most + k * ms + 12
          const { seen, under } = see(t, behind)
          expect(under).toBeLessThan(0.02)
          // up to what they have to spare each goes on moving for as long as any of it can be seen
          if (most <= 125) for (const { frame, clock, side } of seen) if (Math.abs(((clock - 700) / ms) % 1 - 0.5) < 0.49) expect([frame, side]).toEqual([right(clock), aside(clock)])
        }
      }
    }
  })
})

test('a film so dense that a drawing holds but few pictures still fits, each picture in as few drawings as will do', { timeoutMs: 20000 }, () => {
  // a round of 60 seen twice, then something else, and all of that again and again: each picture a full 100 characters by 40
  const frames = Array.from({ length: 110 }, (_, i) => Array.from({ length: 40 }, (_, r) => `${i}/${r}`.padEnd(100, 'xo#'[i % 3]!)).join('\n'))
  const loop = [...frames.keys()].slice(0, 60).concat([...frames.keys()])
  const all = loopDrawings(frames, { intro: [], loop }, 1000 / 30, { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }, { begin: 200, on: 100 }).map(d => d(500))
  expect(all.length).toBeGreaterThan(4)
  expect(all.length).toBeLessThan(9)
  for (const svg of all) expect(svg.length).toBeLessThan(130_001)
  for (const i of frames.keys()) expect(all.some(svg => svg.includes(`>${i}/0x`) || svg.includes(`>${i}/0o`) || svg.includes(`>${i}/0#`))).toBe(true)
})

test('the pane opens on a loop that has not been round yet: nothing shows before its own turn', { timeoutMs: 20000 }, () => {
  const frames = Array.from({ length: 240 }, (_, i) => `${i}`.padEnd(3000, i % 2 ? 'x' : 'y')), ms = 1000 / 30
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25, fade: 300 }
  const loop = [...frames.keys(), ...frames.keys()].slice(120), all = loopDrawings(frames, { intro: [], loop }, ms, look, { begin: 0 })
  expect(all.length).toBeGreaterThan(8)
  let left = 0
  for (const d of all) {
    const due = loop.findIndex((_, k) => d.seen!(k * ms + 1, (k + 1) * ms - 1)) * ms, svg = d(0), b = timing(svg, 'b')
    // what is seen first fades in
    if (!due) {
      expect(svg).toContain('#f{animation:f 300ms ease-out both}')
      continue
    }
    const comes = Number(/#f\{animation:f \d+ms step-end ([\d.]+)ms both\}@keyframes f\{0%\{opacity:0\}0\.1%,to\{opacity:1\}\}/.exec(svg)![1])
    // the others are there by their first turn, mostly a little before it, to be painted, and by then what they had of the end of a round is over
    expect(comes).toBeLessThan(due + 0.1)
    expect(due - comes).toBeLessThan(651)
    const on = (t: number) => opacity(at(b, t, '', true).css) > 0
    expect(on(comes - 1)).toBe(false)
    expect(on(due + 150)).toBe(true)
    if (on(0)) left++
  }
  expect(left).toBeGreaterThan(0)
})

test('of many drawings, those that hand over to each other load right after one another, and next to the flight what it lands in', { timeoutMs: 20000 }, () => {
  // (the app starts the clock of each as it loads it, from the bottom of the pile up: the last of forty most of a second after the first)
  const frames = Array.from({ length: 90 }, (_, i) => `${i}`.padEnd(400, i % 2 ? 'x' : 'y')), ms = 40, look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  /** Which of the drawings is on, one after another, over the first `n` pictures. */
  const on = (all: Drawing[], n: number) => Array.from({ length: n }, (_, k) => all.findIndex(d => d.seen!(k * ms + 1, (k + 1) * ms - 1))).filter((p, k, list) => p !== list[k - 1])
  const most = (list: number[]) => Math.max(...list.slice(1).map((p, k) => Math.abs(p - list[k]!)))
  for (const [from, at] of [[0, 0], [83, 0], [40, 1200]] as const) {
    // round and round, from anywhere in it
    const all = loopDrawings(frames, { intro: [], loop: frames.map((_, i) => (i + from) % 90) }, ms, look, { begin: 0, on: at }, 14000), order = on(all, 200)
    expect(all.length).toBeGreaterThan(7)
    expect([...new Set(order)].sort((a, b) => a - b)).toEqual(all.map((_, p) => p))
    expect(most(order)).toBeLessThanOrEqual(2)
    expect(all.findIndex(d => d.seen!(at + 1, at + ms - 1))).toBe(all.length - 1)
  }
  const placed: Placed[] = frames.map(f => ({ s: 1, ox: 0, oy: 0, lines: [f.slice(0, 80)], c2: 80 }) as Placed), flight = flightDrawings(placed, ms, look, 0, 90 * ms, undefined, 9000), order = on(flight, 90)
  expect(flight.length).toBeGreaterThan(2)
  expect(order).toEqual(flight.map((_, p) => flight.length - 1 - p))
})

test('a picture that fills the box and hardly moves: each drawing has what stands still in its own frames once, and nothing is lost', { timeoutMs: 20000 }, () => {
  const COLS = 100, ROWS = 40, look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  const grid = (f: (r: number, c: number) => string) => Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => f(r, c)).join('')).join('\n')
  // a strand that sways over water
  const frames = Array.from({ length: 120 }, (_, i) => grid((r, c) => (c === 30 + ((r + i) % 40) ? 'x' : c === 31 + ((r + i) % 40) ? ' ' : '.:;'[(r * 7 + c * 3) % 3]!)))
  const c2 = Math.round(frames.reduce((n, f) => n + f.split('\n').reduce((m, l) => m + l.search(/\S/) + l.trimEnd().length, 0), 0) / (120 * ROWS))
  const put = (cells: string[][], svg: string) => {
    for (const [, x, y, text] of svg.matchAll(/<text(?: x="([-\d.]+)")? y="([\d.]+)">([^<]*)/g)) {
      const from = (Number(x ?? 0) / 3 + c2 - text!.length) / 2, r = (Number(y) - 6 + 3) / 12 - 1
      ;[...text!].forEach((ch, k) => { if (ch !== ' ') cells[r]![Math.round(from + k)] = ch })
    }
    return cells
  }
  const all = loopDrawings(frames, { intro: [], loop: frames.map((_, i) => i) }, 1000 / 30, look, {}, 90_000)
  expect(all.length).toBeGreaterThan(1)
  const found = new Set<string>()
  for (const draw of all) {
    const svg = draw(500), [before, after] = svg.split('<g id="i">') as [string, string]
    expect(svg.length).toBeLessThanOrEqual(90_000)
    for (const strip of after.split('<g style="transform:translateY(calc(var(--y)*').slice(1)) {
      const cells = put(put(Array.from({ length: ROWS }, () => new Array<string>(COLS).fill(' ')), before), strip)
      found.add(cells.map(l => l.join('')).join('\n'))
    }
  }
  expect(found.size).toBe(new Set(frames).size)
  expect(frames.every(f => found.has(f))).toBe(true)
})

/** What an animation of a drawing does, by when, in percent. */
const values = (svg: string, name: string) => {
  const all = new Map<number, string>()
  for (const [, times, css] of (svg.split(`@keyframes ${name}{`)[1]?.split('}}')[0] + '}').matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const t of times!.split(',')) all.set(t === 'to' ? 100 : parseFloat(t), css!)
  return all
}

test('a loop most of which stands still: its moving pieces lie side by side, all on show all the time, and make up every frame', { timeoutMs: 20000 }, () => {
  const COLS = 100, ROWS = 40, look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  // two strands that sway over water, each at its own pace
  const frames = Array.from({ length: 60 }, (_, i) => Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => {
    const left = 20 + ((r + i) % 20), right = 70 + ((r + 2 * i) % 20)
    return c === left || c === right ? 'x' : c === left + 1 ? ' ' : '.:;'[(r * 7 + c * 3) % 3]!
  }).join('')).join('\n'))
  const areas: [number, number, number, number][] = [[0, 20, 0, 50], [20, 40, 0, 50], [0, 40, 50, 100]]
  const all = asideDrawings(frames, areas, { intro: [], loop: frames.map((_, i) => i) }, 1000 / 30, look, { begin: 0 })
  expect(all.length).toBe(4)
  const svgs = all.map(d => d(500))
  // only the lowest has a background, and none has a turn to wait for or to end
  expect(svgs.map(s => s.includes(backdrop(look.background)))).toEqual([true, false, false, false])
  const signs = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)/g)].reduce((n, [, s]) => n + s!.replace(/\s/g, '').length, 0)
  // (each has its pictures on three strips, which take turns: how often each comes on, and how often it moves on out of sight)
  const strips = svgs.slice(1).map(s => {
    const sheets = [0, 1, 2].map(k => s.split(`<g id="i${k}">`)[1]!.split('<g id="i')[0]!.split('<g style="transform:translateY(calc(var(--y)*').slice(1))
    const [lies, seen] = ['', 'o'].map(o => [0, 1, 2].map(k => values(s, `r${k}${o}`)))
    frames.forEach((_, i) => {
      const at = (of: Map<number, string>) => of.get(Math.max(...[...of.keys()].filter(t => t <= (i / frames.length) * 100 + 0.01)))!
      const on = [0, 1, 2].filter(k => at(seen![k]!) === 'opacity:1')
      // one of them is on at a time, and the two others already lie where they are next to be seen
      expect(on.length).toBe(1)
      for (const k of [0, 1, 2]) {
        const next = [0, 1, 2].map(j => (i + j) % frames.length).find(j => [...seen![k]!].filter(([t]) => t <= (j / frames.length) * 100 + 0.01).sort((a, b) => b[0] - a[0])[0]![1] === 'opacity:1')
        const then = next === undefined ? undefined : [...lies![k]!].filter(([t]) => t <= (next / frames.length) * 100 + 0.01).sort((a, b) => b[0] - a[0])[0]![1]
        if (then) expect(at(lies![k]!)).toBe(then)
      }
    })
    return sheets.flat()
  })
  // what is written in all of them together is all there is in each frame: the right strand is back after ten frames, and is written ten times
  expect(strips.map(s => s.length)).toEqual([20, 20, 10])
  const still = signs(svgs[0]!)
  expect(still + strips.reduce((n, s) => n + s.reduce((m, x) => m + signs(x), 0) / s.length, 0)).toBe(frames.reduce((n, f) => n + f.replace(/\s/g, '').length, 0) / frames.length)
  // a piece too long for one drawing: then it goes as any other loop does
  const play = { intro: [], loop: frames.map((_, i) => i) }
  const sizes = (of: Drawing[]) => of.map(d => d(500).length), whole = sizes(asideDrawings(frames, [[0, ROWS, 0, COLS]], play, 1000 / 30, look, { begin: 0 }))
  const turns = sizes(loopDrawings(frames, play, 1000 / 30, look, { begin: 0 }, 70_000))
  expect([whole.length, whole[1]! > 70_000 ? 'long' : whole[1], turns.length > 1 ? 'turns' : turns.length]).toEqual([2, 'long', 'turns'])
  expect(sizes(asideDrawings(frames, [[0, ROWS, 0, COLS]], play, 1000 / 30, look, { begin: 0 }, 70_000))).toEqual(turns)
})

test('a whirl into a much brighter picture does not rush at the end, as its light comes together', { timeoutMs: 40000 }, () => {
  const box = { width: 560, height: 462 }, of = (r0: number, r1: number, c0: number, c1: number, ch: string): Placed => ({ s: 1, ox: 10, oy: 10, c2: 90, lines: Array.from({ length: 36 }, (_, r) => Array.from({ length: 90 }, (_, c) => (r >= r0 && r < r1 && c >= c0 && c < c1 ? ch : ' ')).join('')) })
  const [faint, bright] = [of(6, 30, 38, 52, '+'), of(8, 32, 20, 70, '#')]
  const light = (p: Placed) => {
    const g = new Float64Array(35 * 29)
    p.lines.forEach((l, r) => [...l].forEach((ch, c) => { const x = Math.floor((p.ox + (c + 0.5) * 6 * p.s) / 16), y = Math.floor((p.oy + (r + 0.5) * 12 * p.s) / 16); if (ch !== ' ' && x >= 0 && y >= 0 && x < 35 && y < 29) g[y * 35 + x]! += shadeOf(ch) }))
    return g
  }
  for (const id of [0, 1]) {
    const f = finish(murmuration(() => faint, () => bright, id, box, id, LONG_FLIGHT, {}, 1)), parts = f.frames.map(light)
    expect(f.frames[Math.round(f.lands / f.ms)]!.lines).toEqual(bright.lines)
    const d = parts.slice(1).map((g, i) => g.reduce((n, x, k) => n + Math.abs(x - parts[i]![k]!), 0)), most = (from: number, to: number) => Math.max(...d.slice(Math.round(d.length * from), Math.round(d.length * to)))
    expect(most(0.6, 1)).toBeLessThan(most(0, 0.6) * 1.9)
  }
})

test('what flares up now and then is one drawing more, on top, on the places it is given, and out of sight in between', () => {
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }, [COLS, ROWS] = [60, 25]
  const frames = Array.from({ length: 30 }, (_, i) => Array.from({ length: ROWS }, (_, r) => (r === 20 ? '#'.repeat(20 + (i % 5)).padEnd(COLS, ' ') : 'o'.repeat(COLS))).join('\n'))
  const go = (flares?: Parameters<typeof asideDrawings>[7]) => asideDrawings(frames, [[20, 21, 0, COLS]], { intro: [], loop: frames.map((_, i) => i) }, 1000 / 30, look, { begin: 0 }, undefined, flares).map(d => d(500))
  const plain = go(), lit = go({ at: [[7, 10, 3], [7, 20, 4]], round: 10000, when: [[1000, 500, 500, 1000]] })
  expect(lit.slice(0, -1)).toEqual(plain)
  const top = lit[lit.length - 1]!
  expect([...top.matchAll(/>(@+)</g)].map(m => m[1])).toEqual(['@@@', '@@@@'])
  expect(top).toContain('@keyframes e{0%,to{opacity:0}10%{opacity:0}15%{opacity:1}20%{opacity:1}30%{opacity:0}}')
  expect(top).toContain('#e{animation:e 10000ms ease-in-out 500ms infinite both}')
  // (it lies over the others: it has no background)
  expect(top.includes('fill-opacity')).toBe(false)
})

test('water that shifts lies under the avatar and over all else, and is made up of the same pictures', { timeoutMs: 20000 }, () => {
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }, [COLS, ROWS] = [60, 25], ms = 1000 / 30
  const frames = Array.from({ length: 30 }, (_, i) => Array.from({ length: ROWS }, (_, r) => (r === 20 ? 'x'.repeat(20 + (i % 5)).padEnd(COLS, ':') : ':'.repeat(20) + '#'.repeat(20) + ':'.repeat(20))).join('\n'))
  const own: [number, number, number][] = Array.from({ length: 18 }, (_, r) => [r, 20, 20])
  const water = { own, at: [280, 231] as [number, number], edge: Array.from({ length: 6 }, (_, i) => [250, i % 2 ? 250 : 180] as [number, number]) }
  const go = (water?: { own: typeof own; at: [number, number]; edge: [number, number][] }) => asideDrawings(frames, [[20, 21, 0, COLS]], { intro: [], loop: frames.map((_, i) => i) }, ms, look, { begin: 0 }, undefined, undefined, water).map(d => d(500))
  const signs = (svg: string, ch: string) => [...svg.matchAll(/<text[^>]*>([^<]*)/g)].reduce((n, [, t]) => n + t!.split(ch).length - 1, 0)
  const plain = go(), all = go(water)
  expect(plain.length).toBe(2)
  // what stands still but for the avatar, what moves, the water, the avatar
  expect(all.length).toBe(4)
  expect(all[1]).toBe(plain[1])
  expect(all.map(s => s.includes('<circle'))).toEqual([false, false, true, false])
  expect([signs(all[0]!, '#') + signs(all[3]!, '#'), signs(all[3]!, '#'), signs(all[3]!, ':')]).toEqual([signs(plain[0]!, '#'), 18 * 20, 0])
  expect(signs(all[0]!, ':')).toBe(signs(plain[0]!, ':'))
  expect(all[2]).toMatch(/#j\{animation:j 3000ms ease-in-out 500ms backwards\}#k\{animation:k \d+s steps\(\d+\) 500ms infinite both\}/)
  // all around it its edge comes in and goes out again, half of it here, from where it is at its widest
  // (where it has no way to go, there is nothing to draw)
  expect([...all[2]!.matchAll(/<g id="m(\d+)">/g)].map(m => m[1])).toEqual(['0', '1', '2'])
  for (const i of [0, 1, 2]) {
    const d = [...values(all[2]!, `m${i}`).values()].map(v => Math.hypot(...v.match(/-?[\d.]+(?=px)/g)!.map(Number)))
    expect([d.length, Math.max(...d) > 45, Math.max(...d) <= 70, Math.min(...d) < 12]).toEqual([25, true, true, true])
  }
  // as the flock takes off it is there just as it was, under what is the avatar's own; and not if there was none
  const at = (ch: string): Placed => ({ s: 1, ox: 0, oy: 0, c2: COLS, lines: Array.from({ length: ROWS }, () => ch.repeat(COLS)) }), flight = Array.from({ length: 94 }, () => at('o'))
  const flown = (water?: { own: typeof own; at: [number, number]; edge: [number, number][]; since: number }) => flightDrawings(flight, ms, look, 0, 94 * ms, undefined, undefined, { from: at(':'), into: at(':'), lifts: 11, lands: 80 * ms, water }).map(d => d(500))
  const first = flown({ ...water, since: 9000 }).find(d => d.includes('<circle'))!
  const [shade, veil] = [first.indexOf('<circle'), first.indexOf('<g id="v">')]
  expect(shade).toBeGreaterThan(veil)
  expect(first.indexOf('oooo')).toBeGreaterThan(first.lastIndexOf('<circle'))
  expect(first.slice(first.lastIndexOf('<circle')).split('oooo')[0]).toContain(':'.repeat(20))
  expect(flown().some(d => d.includes('<circle'))).toBe(false)
  expect(flown({ ...water, since: 0 }).some(d => d.includes('<circle'))).toBe(false)
})

test('on each of its ways out a whirl goes round once more, lands on the very picture it comes to, and swells and dies away without a jolt', { timeoutMs: 40000 }, () => {
  const box = { width: 560, height: 462 }, of = (r0: number, r1: number, c0: number, c1: number): Placed => ({ s: 1, ox: 10, oy: 10, c2: 90, lines: Array.from({ length: 36 }, (_, r) => Array.from({ length: 90 }, (_, c) => (r >= r0 && r < r1 && c >= c0 && c < c1 ? '#' : ' ')).join('')) })
  const [a, b] = [of(8, 20, 10, 30), of(8, 20, 60, 80)]
  // how light it is in each part of the box
  const light = (p: Placed) => {
    const g = new Float64Array(35 * 29)
    p.lines.forEach((l, r) => [...l].forEach((ch, c) => { const x = Math.floor((p.ox + (c + 0.5) * 6 * p.s) / 16), y = Math.floor((p.oy + (r + 0.5) * 12 * p.s) / 16); if (ch !== ' ' && x >= 0 && y >= 0 && x < 35 && y < 29) g[y * 35 + x]! += shadeOf(ch) }))
    return g
  }
  const ways: Float64Array[] = []
  const went = [0, 1, 2, 3].map(id => [0, 1].map(times => {
    const f = finish(murmuration(() => a, () => b, id, box, id, LONG_FLIGHT, {}, times))
    expect(f.frames[Math.round(f.lands / f.ms)]!.lines).toEqual(b.lines)
    expect(f.frames[0]!.lines).toEqual(a.lines)
    const parts = f.frames.map(light), d = parts.slice(1).map((g, i) => g.reduce((n, x, k) => n + Math.abs(x - parts[i]![k]!), 0))
    const most = Math.max(...d)
    if (times) ways.push(parts[Math.round(parts.length * 0.5)]!)
    // from one picture to the next it never moves much more or less than just before
    d.slice(2).forEach((x, i) => expect(Math.abs(x - d[i + 1]!)).toBeLessThan(most * 0.3))
    return d.reduce((n, x) => n + x, 0)
  }))
  for (const [usual, whirl] of went) expect(whirl!).toBeGreaterThan(usual! * 1.1)
  // half way there, no two of them look alike; and they come in turn
  const apart = (p: Float64Array, q: Float64Array) => p.reduce((n, x, k) => n + Math.abs(x - q[k]!), 0) / (p.reduce((n, x) => n + x, 0) + q.reduce((n, x) => n + x, 0))
  ways.forEach((p, i) => ways.slice(i + 1).forEach(q => expect(apart(p, q)).toBeGreaterThan(0.35)))
  expect(Array.from({ length: 8 }, (_, id) => whirled(id, 1).drawn ?? 'whirl')).toEqual([...WAYS, ...WAYS])
})

test('a flight between two very full pictures goes up, too, and no drawing of it is over the limit', { timeoutMs: 20000 }, () => {
  const ms = 1000 / 30, look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  const full = (i: number) => Array.from({ length: 40 }, (_, y) => Array.from({ length: 110 }, (_, x) => 'xo#%$@'[(x * 7 + y * 13 + i * 5 + x * y) % 6]!).join(''))
  const at = (lines: string[]): Placed => ({ s: 1, ox: 0, oy: 0, lines, c2: 110 }), frames = Array.from({ length: 94 }, (_, i) => at(full(i))), veil = at(full(0).map(l => l.replace(/./g, ':')))
  for (const limit of [130_000, 92_500, 70_000]) {
    const all = flightDrawings(frames, ms, look, 0, 94 * ms, undefined, limit, { from: veil, into: veil, lifts: 11, lands: 80 * ms }).map(d => d(500).length)
    expect(all.length).toBeGreaterThan(1)
    expect(Math.max(...all)).toBeLessThanOrEqual(limit)
  }
})

test('what is behind an avatar does not fly: it fades as the flock takes off, and is all there as it lands', { timeoutMs: 20000 }, () => {
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  const her = Array.from({ length: 50 }, (_, r) => Array.from({ length: 120 }, (_, c) => (Math.hypot(c - 60, 2 * (r - 25)) < 30 ? '#' : ';')).join('')).join('\n')
  const ball = Array.from({ length: 30 }, (_, r) => Array.from({ length: 70 }, (_, c) => (Math.hypot(c - 35, 2 * (r - 15)) < 20 ? '@' : ' ')).join('')).join('\n')
  const a = placeLoop([her], FRAME)(her), b = placeLoop([ball], FRAME)(ball)
  for (const [from, into, signs] of [[a, b, { from: ';' }], [b, a, { into: ';' }]] as const) {
    const f = finish(murmuration(() => from, () => into, 1, FRAME, 1, undefined, signs))
    const [first, last] = [f.frames[0]!, f.frames[f.frames.length - 1]!].map(p => p.lines.join(''))
    expect(first).not.toContain(';')
    expect(last).not.toContain(';')
    expect(first!.replace(/ /g, '')).toBe(from.lines.join('').replace(/[; ]/g, ''))
    const all = flightDrawings(f.frames, f.ms, look, 0, f.length, undefined, undefined, { ...f.behind!, lands: f.lands }).map(d => d(500))
    expect(all.length).toBeGreaterThan(1)
    for (const svg of all) expect(svg.length).toBeLessThanOrEqual(131072)
    // (the first is the topmost)
    const [lifts, lands] = [all[all.length - 1]!, all[0]!]
    expect([lifts, lands].map(svg => [svg.includes('<g id="v">'), svg.includes('<g id="w">')])).toEqual(from === a ? [[true, false], [false, false]] : [[false, false], [false, true]])
    if (into === a) expect(lands).toContain(`#w{animation:w 1000ms ease-in-out ${(500 + f.lands - 1000).toFixed(1).replace(/\.0$/, '')}ms both}`)
  }
})

test('the glow works on all of the box, wherever a loop\'s grid lies in it: what is outside of its area is not drawn', () => {
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  for (const [cols, rows] of [[88, 36], [72, 30], [48, 20], [30, 40], [120, 12]] as const)
    for (const middle of [undefined, cols, 0]) {
      const frames = Array.from({ length: 40 }, (_, i) => Array.from({ length: rows }, () => '#'.repeat(cols - (i % 7))).join('\n'))
      for (const draw of loopDrawings(frames, { intro: [], loop: frames.map((_, i) => i) }, 1000 / 30, look, {}, 60000, undefined, middle)) {
        const svg = draw(500), scale = Number(/<g transform="scale\(([\d.]+)\)"><g filter="url\(#g\)">/.exec(svg)![1])
        const [x, y, w, h] = /<filter id="g" filterUnits="userSpaceOnUse" x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg)!.slice(1).map(n => Number(n) * scale) as [number, number, number, number]
        expect(x).toBeLessThan(0.1)
        expect(x + w).toBeGreaterThan(559.9)
        expect(y).toBeLessThan(0.1)
        expect(y + h).toBeGreaterThan(461.8)
      }
    }
})

test('what stands still in a loop is drawn once, and nothing is lost', () => {
  const { moving, still } = apartStill(['.  a\n:', '.  b\n:', '. cb\n:'])
  expect(still).toBe('.\n:')
  expect(moving).toEqual(['   a\n ', '   b\n ', '  cb\n '])
  // a speck that something passes over stays under it; one that goes out does not
  expect(apartStill(['. .', '. .', '@  '])).toEqual({ moving: ['  .', '  .', '@  '], still: '.' })
})

test('the storm: calm rounds of varying number, and a burst after each', () => {
  const at = { calm: 4, burst: 3 }
  const orders = [1, 2, 3, 4, 5, 6].map(seed => storm(at, seed, 5).loop)
  expect(new Set(orders.map(o => o.join())).size).toBeGreaterThan(1)
  for (const order of orders) {
    const parts = order.join('').split('456')
    expect(parts.pop()).toBe('')
    const rounds = parts.map(p => {
      expect(p).toMatch(/^(0123)+$/)
      return p.length / 4
    })
    expect(rounds[0]!).toBeLessThanOrEqual(2)
    rounds.slice(1).forEach((n, i) => {
      expect(n).toBeGreaterThanOrEqual(2)
      expect(n).not.toBe(rounds[i])
    })
  }
})

test('out of the hole: a flock is born at one point, never the same way twice running, and lands on the loop', { timeoutMs: 20000 }, () => {
  const box = { width: 560, height: 462 }
  const s = 1
  const place = (text: string): Placed => ({ lines: text.split('\n'), s, ox: 100, oy: 100 })
  const speck = `.${' '.repeat(39)}\n${`${' '.repeat(40)}\n`.repeat(18)}${' '.repeat(39)}.`
  const full = Array.from({ length: 20 }, (_, y) => (y === 0 ? `.${' '.repeat(39)}` : y === 19 ? `${' '.repeat(39)}.` : `${' '.repeat(6)}${'#'.repeat(28)}${' '.repeat(6)}`)).join('\n')
  const hole = { x: 220, y: 220 }
  const from: End = () => ({ ...place(speck), hole })
  const to: End = () => place(full)
  const flights = [0, 1, 2, 3, 4].map(n => finish(murmuration(from, to, 3, box, n)))
  const up = Math.round(COMES / (1000 / 30))
  const text = (p: Placed) => p.lines.map(l => l.trimEnd()).join('\n').trimEnd()
  for (const { frames } of flights) {
    expect(text(frames[0]!)).toBe(text(place(speck)))
    expect(text(frames[frames.length - 1]!)).toBe(text(place(full)))
    // the first of it is all close to the hole
    const early = frames.slice(up, up + 6).find(p => p.lines.some(l => /[^\s.]/.test(l)))
    early?.lines.forEach((l, r) => [...l].forEach((ch, c) => {
      if (ch === ' ' || ch === '.') return
      const x = early.ox + (c + 0.5) * 6 * early.s
      const y = early.oy + (r + 0.5) * 12 * early.s
      expect(Math.hypot(x - hole.x, y - hole.y)).toBeLessThan(110)
    }))
  }
  expect(new Set(flights.map(f => text(f.frames[35]!))).size).toBe(5)
  // the longer one, back to idle, is as long on the ground, and all of the rest in the air
  const long = finish(murmuration(from, to, 3, box, 0, LONG_FLIGHT))
  expect(Math.abs(long.length - flights[0]!.length - ((LONG_FLIGHT - 91) * 1000) / 30)).toBeLessThan(1)
  expect(Math.abs(long.length - long.lands - (flights[0]!.length - flights[0]!.lands))).toBeLessThan(1)
  expect(text(long.frames[long.frames.length - 1]!)).toBe(text(place(full)))
})

test('out of the hole: the stars stay where they are, drawn once, and one that is not to stay goes out for good', { timeoutMs: 20000 }, () => {
  const box = { width: 560, height: 462 }
  const s = 1.25
  const place = (text: string): Placed => ({ lines: text.split('\n'), s, ox: (560 - 60 * 6 * s) / 2, oy: (462 - 26 * 12 * s) / 2 })
  const grid = (put: [number, number, string][]) => Array.from({ length: 26 }, (_, r) => Array.from({ length: 60 }, (_, c) => put.find(([y, x]) => y === r && x === c)?.[2] ?? ' ').join('')).join('\n')
  const disc = Array.from({ length: 10 }, (_, r) => Array.from({ length: 40 }, (_, c): [number, number, string] => [r + 8, c + 10, '#'])).flat()
  // one that is seen in both, one with a speck passing over it as the flock lands, one that is hidden then, and one that is not there
  const stays: [number, number, string][] = [[2, 5, '.'], [3, 50, ',']]
  const empty = { ...place(grid([...stays, [12, 20, '.'], [22, 30, ',']])), hole: { x: 280, y: 231 } }
  const full = place(grid([[2, 5, '.'], [3, 50, ':'], ...disc]))
  const from: End = () => empty
  const to: End = () => full
  const f = finish(murmuration(from, to, 3, box, 1, LONG_FLIGHT))
  const shade = (p: Placed, r: number, c: number) => shadeOf(p.lines[r + Math.round((empty.oy - p.oy) / (12 * s))]?.[c + Math.round((empty.ox - p.ox) / (6 * s))] ?? ' ')
  for (const p of f.frames) for (const [r, c, ch] of stays) expect(shade(p, r, c)).toBeGreaterThan(shadeOf(ch) - 1)
  expect(f.still!.lines.map((l, r) => [...l].flatMap((ch, c) => (ch === ' ' ? [] : [`${r},${c},${ch}`]))).flat()).toEqual(['2,5,.', '3,50,,', '12,20,.'])
  expect(shade(f.frames[f.frames.length - 1]!, 22, 30)).toBe(0)
  const look = { background: '#04110b', ink: '#bdf7c8', glow: 0 } as Parameters<typeof flightDrawings>[2]
  // each of them once in a drawing, at a place of its own, and not in its frames
  for (const drawing of flightDrawings(f.frames, f.ms, look, 4, f.length, f.still)) {
    const still = drawing(0).match(/<g class="H"[^>]*>((?:<text[^>]*>[^<]*<\/text>)+)<\/g><g id="i0">/)![1]!
    expect([...still.matchAll(/<text x="[-\d.]+" y="[\d.]+">([^<]*)</g)].map(m => m[1])).toEqual(['.', ',', '.'])
  }
})

test('a flight has its pictures on three strips in turn, each in its place before it is seen, and stays on the last', () => {
  const look = { background: '#04110b', ink: '#bdf7c8', glow: 0 } as Parameters<typeof flightDrawings>[2]
  const n = 24, ms = 1000 / 30, frames = Array.from({ length: n }, (_, i): Placed => ({ s: 1, ox: 100, oy: 100, lines: ['#'.repeat(10 + i)] }))
  const all = flightDrawings(frames, ms, look, 4, n * ms)
  expect(all.length).toBe(1)
  const svg = all[0]!(500), took = Number(/#i0\{animation:i0o? ([\d.]+)ms/.exec(svg)![1])
  const strips = [0, 1, 2].map(k => [...svg.split(`<g id="i${k}">`)[1]!.split('<g id="i')[0]!.matchAll(/translateY\(calc\(var\(--y\)\*(\d+)px\)\)">.*?<text[^>]*>([^<]*)</g)].map(m => [Number(m[1]), m[2]!.length] as const))
  expect(strips.map(s => s.length)).toEqual([8, 8, 8])
  const [lies, seen] = ['', 'o'].map(o => [0, 1, 2].map(k => [...values(svg, `i${k}${o}`)].sort((a, b) => a[0] - b[0])))
  const at = (of: [number, string][], t: number) => of.filter(([p]) => p <= (t / took) * 100 + 0.001).pop()![1]
  // what a strip would show at a time: the signs of the frame that lies there
  const shows = (k: number, t: number) => { const y = -Number(/\*(-?\d+)px/.exec(at(lies![k]!, t))![1]); return strips[k]!.find(([p]) => p === (y || 0))?.[1] }
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * ms, on = [0, 1, 2].filter(k => at(seen![k]!, t) === 'opacity:1')
    expect(on.length).toBe(1)
    expect(shows(on[0]!, t)).toBe(10 + i)
    // the two that come next are where they are to be seen already
    for (const next of [i + 1, i + 2]) if (next < n) expect([0, 1, 2].some(k => k !== on[0] && shows(k, t) === 10 + next)).toBe(true)
  }
  expect([0, 1, 2].filter(k => at(seen![k]!, took) === 'opacity:1').map(k => shows(k, took))).toEqual([10 + n - 1])
})

test('a drawing covers what is under it only once its letters are in', () => {
  const look = { background: '#04110b', ink: '#bdf7c8', glow: 0 } as Parameters<typeof flightDrawings>[2]
  const frames = Array.from({ length: 6 }, (_, i): Placed => ({ s: 1, ox: 100, oy: 100, lines: [`${'#'.repeat(10 + i)}`] }))
  for (const svg of [flightDrawings(frames, 33, look, 4, 200)[0]!(900), loopDrawings(FRAMES, { intro: [], loop: FRAMES.map((_, i) => i) }, 33, look, { begin: 0, on: 60 })[0]!(900)]) {
    // the letters come after the drawing has begun, and the background is told to wait with them
    expect(svg).toContain('@container style(--h:1){.H,.H *{display:none}}')
    const grounds = [...svg.matchAll(/<g ([^>]*)><rect [^>]*fill="#04110b"\/>/g)].map(m => m[1])
    // (the last: what covers the edges, above and below)
    expect(grounds).toEqual(['fill-opacity="0.001"', 'class="H"', 'class="H"'])
    expect(svg.match(/<rect [^>]*fill="#04110b"/g)!.length).toBe(4)
  }
})

test('what takes over from something else comes in over it, and at its end goes as softly', () => {
  const look = { background: '#000', ink: '#fff', mid: '#fff', faint: '#fff', ramp: null, glow: 0, fade: 0 }
  const frames = Array.from({ length: 6 }, (_, f) => ring(f))
  const shows = (svg: string) => keys(svg, 'f').map(([at, css]) => [at, css.replace(/animation-timing-function:linear/, '~')])
  const [loop] = loopDrawings(['ab', 'cd', 'ef'], { intro: [], loop: [0, 1, 2] }, 100, look, { begin: 0, on: 0 })
  const [flown] = flightDrawings(frames, 100, look, 0, 600)
  for (const [svg, end] of [[loop!(1000), null], [flown!(1000), 1600]] as const) {
    const whole = Number(/#f\{animation:f ([\d.]+)ms/.exec(svg)![1])
    const list = shows(svg).map(([at, css]) => [Math.round((Number(at) / 100) * whole), css])
    // (until shortly before that it waits off to the side, where it costs nothing)
    expect(list[0]).toEqual([0, 'opacity:0.001;transform:translateX(1160px)'])
    expect(list[1]).toEqual([400, 'opacity:0.001;transform:translateX(0px)'])
    expect(list).toContainEqual([1000, 'opacity:0.001;transform:translateX(0px);~'])
    expect(list).toContainEqual([1000 + OVER, 'opacity:1;transform:translateX(0px)'])
    if (end) {
      expect(list).toContainEqual([end - AWAY, 'opacity:1;transform:translateX(0px);~'])
      expect(list).toContainEqual([end, 'opacity:0;transform:translateX(0px)'])
    }
  }
  // under a flight it is there all at once: what covers it hides that
  const [under] = loopDrawings(['ab', 'cd', 'ef'], { intro: [], loop: [0, 1, 2] }, 100, look, { begin: 700, on: 300 })
  expect(under!(1000)).not.toContain('timing-function')
})

test('nothing that plays once leaves what it comes to for its very end: the browser may stop a hair short of that', () => {
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25, fade: 300 }, ms = 1000 / 30
  const frames = Array.from({ length: 64 }, (_, i) => `${i}`.padEnd(400, i % 2 ? 'x' : 'y')), all = [...frames.keys()], flown = Array.from({ length: 40 }, (_, f) => ring(f))
  const drawings = [
    // what the pane opens on, what a flight lands in, slow and quick at first, and what is shown but once
    loopDrawings(frames, { intro: [], loop: all }, ms, look, { begin: 0 }, 20000),
    ...[9, 18, 30].map(n => loopDrawings(frames, { intro: all.slice(0, n), loop: all.slice(n) }, ms, look, { begin: 200, on: 100 }, 20000)),
    loopDrawings(frames, { intro: all, loop: [63] }, ms, look, { begin: 200, on: 100, thrown: all.slice(0, 30).map(k => [(30 - k) * 0.75, 0]) }, 20000),
    flightDrawings(flown, ms, look, 4, 1300, undefined, 20000),
    shiftDrawings(flown, ms, look, 1300),
  ].flat()
  expect(drawings.length).toBeGreaterThan(12)
  let once = 0
  for (const svg of drawings.map(d => d(500))) {
    const css = svg.slice(0, svg.indexOf('<defs>'))
    for (const [, id, times] of css.matchAll(/(?:animation:|,)(\w+) ([\d.]+ms [^;,}]*)/g)) {
      if (/infinite|ease-out/.test(times!)) continue
      const says = keys(css, id!).map(([k, css]) => [k, css.replace(/;?animation-timing-function:[^;]*/, '')] as const), [last, before] = [says[says.length - 1]!, says[says.length - 2]!]
      expect(last[0]).toBe(100)
      expect([id, before[1]]).toEqual([id, last[1]])
      once++
    }
  }
  expect(once).toBeGreaterThan(30)
})

test('on a film strip the next frame is always near', () => {
  // round and round; there and back; and a dance, whose spin goes round within it
  const far = (n: number, shown: number[]) => {
    const at = arrange(n, [shown])
    expect([...at].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i))
    return Math.max(...shown.slice(1).map((f, i) => Math.abs(at[f]! - at[shown[i]!]!)))
  }
  const up = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i)
  expect(far(60, [...up(0, 60), 0])).toBeLessThanOrEqual(2)
  expect(far(45, [...up(22, 45), ...up(0, 45).reverse(), ...up(0, 23)])).toBe(1)
  expect(far(70, [...up(0, 30), ...up(30, 50), ...up(30, 50), ...up(50, 70)])).toBeLessThanOrEqual(3)
  // one that is never shown has a place, too
  expect(far(5, [0, 1, 3, 4])).toBeLessThanOrEqual(2)
})

test('a shift: from one loop to a like one in place, each character by way of the shades in between', () => {
  const box = (n: number, dx = 0): End => ms => ({ s: 1, ox: 10 + dx, oy: 10, lines: Array.from({ length: 20 }, (_, r) => Array.from({ length: 40 }, (_, c) => DENSITY[(n + (Math.floor(ms / 400) % 2) + (c + r) % 3) % 13]!).join('')) })
  const from = box(2)
  const to = box(8)
  const f = finish(shift(from, to))!
  expect(f.at(0).lines).toEqual(from(9).lines)
  expect(f.at(f.lands + 5).lines).toEqual(to(9).lines)
  expect(f.at(f.length + 200).lines).toEqual(to(f.length + 200 - f.lands).lines)
  f.frames.forEach((p, k) => {
    if (!k) return
    p.lines.forEach((l, r) => [...l].forEach((ch, c) => {
      expect(Math.abs(shadeOf(ch) - shadeOf(f.frames[k - 1]!.lines[r]![c]!))).toBeLessThanOrEqual(3)
    }))
  })
  // it is laid out as the loops are, also when what it shows never comes to their right or bottom edge while it lasts
  const wide = (text: string, r: number) => Array.from({ length: 20 }, (_, y) => (y === r ? text : '')).join('\n')
  const loop = [wide('@@'.padStart(8), 3), wide('@@'.padStart(8), 4), wide('@'.repeat(40), 19)]
  const place = placeLoop(loop, FRAME)
  const still: End = () => place(loop[0]!)
  const other: End = () => place(loop[1]!)
  const g = finish(shift(still, other))!
  const look = { background: '#000000', ink: '#ffffff', mid: '#ffffff', faint: '#ffffff', ramp: null, glow: 0 } as Parameters<typeof shiftDrawings>[2]
  // where on the pane the first letters written are: their middle, by the drawing's scale and offset
  const layout = (svg: string) => {
    const [, k, x0] = svg.match(/transform="scale\(([\d.]+)\)".*?<g class="H" transform="translate\(([-\d.]+) /)!
    const [, x, y, text] = svg.match(/<text(?: x="([-\d.]+)")? y="([-\d.]+)">([^<]*@)/)!
    const all = svg.match(/<text[^>]*>([^<]*@[^<]*)</)![1]!
    return [Number(k), Math.round(Number(k) * (Number(x0) + Number(x ?? 0) + (text!.length - 1 - all.length / 2) * 6)), Number(y)]
  }
  expect(layout(shiftDrawings(g.frames, g.ms, look, g.length)[0]!(0))).toEqual(layout(loopDrawings(loop, { intro: [], loop: [0, 1, 2] }, 33, look, { begin: 0, on: 0 })[0]!(0)))
  // what lies on other cells can't be shifted to
  expect(finish(shift(from, box(8, 3)))).toBe(null)
})

// whether these draw a flight's drawings see-through is not known
for (const surface of ['vscode', 'mobile'] as const) {
  test(`${surface} gets the loops alone, each fading in over the last on its own background`, async ($, on) => {
    const clock = pane($, on)
    on('tool.call', () => ({ result: {} }))
    await $.session.start({ cwd: '/', surface, isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface })
    await $.tool.call({ tool: 'Bash', command: 'ls' })
    await clock.settle()
    // idle -> tool -> thinking
    const now = await layersOf(ui)
    expect(ids(now)).toEqual(['0', '1', '2'])
    for (const l of now) {
      expect(l.svg).toContain('overflow:hidden;background:#04110b')
      expect(l.svg).not.toContain('#v{')
    }
    expect(now[2]!.svg).toContain('<g id="k">')
    await clock.advance(1100)
    await clock.settle()
    expect(ids(await layersOf(ui))).toEqual(['2'])
    await ui.unmount()
  })
}

test('when tools run side by side, the pane shows one until the last ends; "done" gives way to "idle"', async ($, on) => {
  const clock = pane($, on)
  const ends = new Map<string, () => void>()
  on('tool.call', async (_, e) => {
    await new Promise<void>(r => ends.set(e.tool, r))
    return { result: {} }
  })
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'mobile', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'mobile' })
  const label = async (is: RegExp) => expect((await ui.find({ type: 'Text', text: is }))?.text).toMatch(is)
  const bash = $.tool.call({ tool: 'Bash', command: 'sleep 9' })
  await clock.settle()
  const read = $.tool.call({ tool: 'Read', file_path: '/a' })
  await clock.settle()
  await label(/^Running Read/)
  ends.get('Read')!()
  await read
  await clock.settle()
  await label(/^Running Bash/)
  ends.get('Bash')!()
  await bash
  await clock.settle()
  await label(/^Thinking/)

  await $.turn.complete({ reason: 'answer', answer: 'Done.', durationMs: 1000, isAborted: false, turnId: 't1' })
  await clock.settle()
  await label(/^Done/)
  await clock.advance(7900)
  await clock.settle()
  await label(/^Done/)
  await clock.advance(200)
  await clock.settle()
  await label(/^Idle/)
  await ui.unmount()
})

for (const [mode, ago, shows] of [['talking', 5000, 'Done'], ['done', 200, 'Done'], ['idle', 200, 'Idle'], ['thinking', 600_000, 'Idle']] as const) {
  test(`loaded again with "${mode}" begun ${ago / 1000} s before: the pane shows "${shows}", and then "Idle"`, { timeoutMs: 20000 }, async ($, on) => {
    const clock = pane($, on)
    // what the copy of the mod before this one had written down
    let kept: { shape: string; value: { mode: string; at: number; flip: boolean } } | null = { shape: 'doing-1', value: { mode, at: clock.now() - ago, flip: true } }
    on('state.get', ($, e, next) => {
      if (e.key !== 'doing' || !kept) return next(e)
      const value = kept
      kept = null
      return { value: { value, version: 0 } }
    })
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const label = async () => (await ui.find({ type: 'Text', text: /^(Idle|Done|Writing|Thinking)/ }))?.text
    for (let t = 0; t < 16_000; t += 500) {
      await ui.drawn()
      if (t < 6000) expect([t, await label()]).toEqual([t, shows])
      await clock.advance(500)
      await clock.settle()
    }
    expect(await label()).toBe('Idle')
    await ui.unmount()
  })
}

// A ring of shaded characters, its shading turned `k` steps: a loop in motion, frame by frame.
function ring(k: number): Placed {
  const ramp = ' .,-~:;=!*#$@'
  const lines = Array.from({ length: 24 }, (_, r) => {
    let line = ''
    for (let c = 0; c < 48; c++) {
      const x = (c - 23.5) / 24, y = (r - 11.5) / 12
      const d = Math.hypot(x, y)
      line += d > 0.45 && d < 0.95 ? ramp[1 + Math.floor((Math.atan2(y, x) / Math.PI + 1 + k * 0.03) * 6) % 12]! : ' '
    }
    return line.trimEnd()
  })
  return { s: 1, ox: 136, oy: 87, lines }
}
