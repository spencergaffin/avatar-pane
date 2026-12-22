import { expect, mock, test } from 'claude-code/testing'
import { FIGURES, GROUND, figure, finish, flight, type Placed } from '../hooks/murmur'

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

// A baked "monkey" skin on disk: its skin.json, 75 frames per state, and its settings file.
const FRAMES = Array.from({ length: 75 }, (_, i) =>
  Array.from({ length: 20 }, (_, y) => `${'$#*!=;:~-,.'[(i + y) % 11]!.repeat(40)}`).join('\n'))
const LOOK = (label: string) => ({
  color: '#bdf7c8', label, ramp: '.,-~:;=!*#$@', ink: '#bdf7c8', ink2: '#2c6a43',
  msPerFrame: 1000 / 30, frames: [FRAMES[0]], stream: { dir: 'ascii/monkey', sizes: [[48, 40]], count: 75 },
})
const SKIN = { background: '#04110b', modes: { idle: LOOK('Idle'), thinking: LOOK('Thinking'), talking: LOOK('Writing'), tool: LOOK('Running'), done: LOOK('Done') } }

function disk(on: Parameters<Parameters<typeof test>[1]>[1], files: Record<string, string>) {
  on('fs.list', () => ({ value: [{ name: 'monkey', kind: 'dir', size: 0, mtimeMs: 0, isLink: false }] }))
  on('fs.read', (_, e) => {
    const path = String(e.path)
    if (path.endsWith('/ascii/monkey/skin.json')) return { value: JSON.stringify(SKIN) }
    if (path.endsWith('.txt')) return { value: FRAMES.join('\f') }
    const name = Object.keys(files).find(f => path.endsWith(f))
    if (name) return { value: files[name]! }
    throw new Error(`no file ${path}`)
  })
  on('fs.write', (_, e) => {
    const name = String(e.path).split('/ascii/').pop()!
    files[name] = String(e.text)
    return { value: undefined }
  })
}

test('the avatar reacts to tools and switches skins, on every surface', async ($, on) => {
  mock.clock(on)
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
    // a film strip played by one CSS animation: these 75 frames repeat every 11, so each of
    // the 11 is written once, and a keyframe for each of the 75 moves the strip to its frame
    expect(source).toContain('step-end infinite')
    expect([...source.matchAll(/\{transform:translateY/g)].length).toBe(11)
    expect([...source.matchAll(/\d%[,{]/g)].length).toBe(75)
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

function pane($: Parameters<Parameters<typeof test>[1]>[0], on: Parameters<Parameters<typeof test>[1]>[1]) {
  disk(on, {})
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'avatar' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  return clock
}

/** Each layer drawn, bottom to top: its key and its drawing. */
async function layersOf(ui: { drawn: () => Promise<unknown> }) {
  const drawn = JSON.stringify(await ui.drawn())
  return [...drawn.matchAll(/"key":"layer-(\d+)"[^]*?"source":"((?:[^"\\]|\\.)*)"/g)].map(x => ({ id: x[1]!, svg: JSON.parse(`"${x[2]!}"`) as string }))
}

// works out full murmurations, which takes a few seconds in the hooks runtime
test('a change of state flies from the pose on screen into the new loop, and nothing is remounted', { timeoutMs: 20000 }, async ($, on) => {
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
  const first = await layersOf(ui)
  expect(first.map(l => l.id)).toEqual(['0'])
  expect(first[0]!.svg).toContain('@keyframes f{from{opacity:0}')
  // every drawing has the one outline, the pane's, so the app scales them all alike
  expect(first[0]!.svg).toContain('viewBox="0 0 560 462"')

  // idle -> tool -> thinking at once: one flight, to "thinking"
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.settle()
  expect((await layersOf(ui)).map(l => l.id)).toEqual(['0'])
  // the time from here on
  let t = 0
  const until = async (end: number) => {
    while (t < end) {
      const step = Math.min(500, end - t)
      await clock.advance(step)
      t += step
      await clock.settle()
    }
    return layersOf(ui)
  }
  const ids = (layers: { id: string }[]) => layers.map(l => l.id)
  // it is sent once worked out: as long as it is expected to take, at first 2 s
  expect(ids(await until(1950))).toEqual(['0'])
  const off = await until(2000)
  expect(ids(off)).toEqual(['0', '1'])
  const fl = off[1]!.svg
  expect(fl).toContain('viewBox="0 0 560 462"')
  // played once, each frame for its own time, holding its last frame
  expect(fl).toContain('step-end forwards')
  // its first frame is the idle loop's frame on screen as it comes in (frame 60 at 2 s; these
  // frames repeat every 11, so frame 5), drawn as the loop draws it, on a page in the
  // background color from the first paint
  expect(/<g id="s"><g transform="matrix\([^)]*\)"><text y="9">([^<]*)<\/text>/.exec(fl)?.[1]).toBe(FRAMES[5]!.split('\n')[0])
  expect(fl).toContain('overflow:hidden;background:#04110b')
  expect(fl).not.toContain('opacity:0')

  // a file is read while it flies: the flight is not cut short, and only its own drawings go up
  const reading = $.tool.call({ tool: 'Read', file_path: '/a' })
  await clock.settle()
  const inAir = await until(4550)
  const parts = inAir.slice(1).map(l => l.svg)
  for (const svg of parts) {
    expect(svg).toContain('step-end forwards')
    expect(svg.length).toBeLessThanOrEqual(131072)
  }
  // together they play 300 ms of what was on screen (9 frames), the 2.6 s flight at 30 frames a
  // second (78) and 300 ms of the loop it lands in (9), as a change of avatar does; each drawing
  // runs 300 ms into the next
  const keys = parts.reduce((n, svg) => n + [...svg.matchAll(/%\{transform:translateY/g)].length, 0)
  expect(keys).toBeGreaterThanOrEqual(96)
  expect(keys).toBeLessThanOrEqual(96 + 10 * (parts.length - 1))
  // the flight to "tool" sets off as the one to "thinking" lands (at 4.9 s), its first drawing
  // going up 300 ms before then
  const next = await until(4650)
  expect(ids(next).slice(0, inAir.length)).toEqual(ids(inAir))
  expect(next.length).toBe(inAir.length + 1)

  // it lands (at 7.5 s); the "thinking" loop never went up, only flights
  const flying = await until(7450)
  for (const l of flying.slice(1)) expect(l.svg).toContain('step-end forwards')
  // the new loop goes on top at once (no fade), on the frame it landed on, the one closest to
  // where it set off from (frame 3: the idle loop's frame 69 at 2.3 s)
  const landed = await until(7550)
  // nothing was taken away while it flew: the idle loop is still under the flights
  expect(ids(landed).slice(0, flying.length)).toEqual(ids(flying))
  expect(landed.length).toBe(flying.length + 1)
  const loop = landed.at(-1)!.svg
  expect(loop).toContain('step-end -0.1167s infinite')
  expect(loop).not.toContain('animation:f ')
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('"key":"sheet"')

  // what is under the loop goes once it has been up a second (at 8.5 s)
  expect(ids(await until(8050))).toEqual(ids(landed))
  expect(ids(await until(11050))).toEqual([landed.at(-1)!.id])

  // the file is read: back to "thinking"
  read()
  await reading
  await clock.settle()
  await ui.unmount()
})

// works out full murmurations, which takes a few seconds in the hooks runtime
test('a change of avatar flies as a flock, in drawings played one after another', { timeoutMs: 20000 }, async ($, on) => {
  const clock = pane($, on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await $.command.run({ command: 'avatar', args: 'cat', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  await clock.settle()
  const seen = new Map<string, string>()
  const order: string[][] = []
  for (let t = 0; t < 7000; t += 50) {
    await clock.advance(50)
    await clock.settle()
    const now = await layersOf(ui)
    order.push(now.map(l => l.id))
    for (const l of now) seen.set(l.id, l.svg)
  }
  // the flight: drawings that each fit, each played once
  const parts = [...seen.entries()].filter(([, svg]) => svg.includes('step-end forwards'))
  expect(parts.length).toBeGreaterThan(0)
  for (const [, svg] of parts) expect(svg.length).toBeLessThanOrEqual(131072)
  // together they play 300 ms of the robot as it was, the 2.6 s flight (78 frames) and 300 ms of
  // the cat's loop, and each runs 300 ms into the next
  const keys = parts.map(([, svg]) => [...svg.matchAll(/%\{transform:translateY/g)].length)
  expect(keys.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(78 + 2 + 2 * (parts.length - 1))
  // then the cat's loop, on top of the last drawing
  const last = [...seen.keys()].at(-1)!
  expect(seen.get(last)).toContain('infinite')
  expect(order.at(-1)).toEqual([last])
  // layers only ever go on top or come off the bottom
  for (let i = 1; i < order.length; i++) {
    const before = order[i - 1]!
    const now = order[i]!
    const kept = before.filter(id => now.includes(id))
    expect(now.slice(0, kept.length)).toEqual(kept)
  }
  await ui.unmount()
})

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

// Each character's shade by its cell in the box, wherever the frame's grid starts.
function shades(p: Placed) {
  const out = new Map<string, number>()
  p.lines.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) {
      if (line[c] === ' ') continue
      const col = Math.round((p.ox + (c + 0.5) * 6 * p.s) / (6 * p.s))
      const row = Math.round((p.oy + (r + 0.5) * 12 * p.s) / (12 * p.s))
      out.set(`${row},${col}`, Math.max(1, ' .,-~:;=!*#$@'.indexOf(line[c]!)))
    }
  })
  return out
}

// The share of cells that two frames shade differently (by more than two steps of shade).
function apart(p: Placed, q: Placed) {
  const a = shades(p), b = shades(q)
  let differ = 0
  for (const key of new Set([...a.keys(), ...b.keys()])) if (Math.abs((a.get(key) ?? 0) - (b.get(key) ?? 0)) > 2) differ++
  return differ / Math.max(a.size, b.size)
}

test('every flight flies the next figure, leaves the old loop\'s own frame and lands on the new one\'s', { timeoutMs: 20000 }, async () => {
  // the figures in turn, no two flights in a row alike, and each pass round them turns the other way
  const names = Object.keys(FIGURES)
  expect(names.length).toBe(6)
  for (let id = 0; id < 24; id++) expect(JSON.stringify(figure(id)) === JSON.stringify(figure(id + 1))).toBe(false)
  expect(Math.sign(figure(0).turn)).toBe(-Math.sign(figure(names.length).turn))

  const box = { width: 560, height: 462 }
  const leaving = (k: number) => ring(k)
  const playing = (k: number) => ring(40 - k)
  for (let id = 0; id < names.length; id++) {
    const frames = finish(flight(leaving(0), playing(0), 79, figure(id), box, playing, leaving))
    expect(frames.length).toBe(79)
    const T = 78, up = Math.round(GROUND * T)
    // on the ground at either end, the loops themselves, frame for frame
    for (let f = 0; f <= up; f++) expect(frames[f]!.lines).toEqual(leaving(f).lines)
    for (let f = T - up; f <= T; f++) expect(frames[f]!.lines).toEqual(playing(T - f).lines)
    // the flock leaves from the loop's frame and comes down onto the new one's, in shape
    expect(apart(frames[up + 1]!, frames[up]!)).toBeLessThan(0.2)
    expect(apart(frames[T - up - 1]!, frames[T - up]!)).toBeLessThan(0.2)
    // and in between it flies
    expect(apart(frames[39]!, frames[up]!)).toBeGreaterThan(0.3)
  }
})
