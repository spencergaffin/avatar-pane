import { expect, mock, test } from 'claude-code/testing'
import { FIGURES, GROUND, figure, finish, flight, type Placed } from '../hooks/murmur'
import { LEAD, stripSvgs } from '../hooks/svg'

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

/** Each layer drawn, bottom to top: its key, its drawing, and everything it is drawn with. */
async function layersOf(ui: { drawn: () => Promise<unknown> }) {
  const out: { id: string; svg: string; all: string }[] = []
  const walk = (n: unknown): void => {
    const { props, children } = (n ?? {}) as { props?: Record<string, unknown>; children?: unknown[] }
    const id = /^layer-(\d+)$/.exec(String(props?.key ?? ''))?.[1]
    if (id) out.push({ id, svg: (children![0] as { props: { source: string } }).props.source, all: JSON.stringify(n) })
    else if (Array.isArray(children)) children.forEach(walk)
  }
  walk(await ui.drawn())
  return out
}

const ids = (layers: { id: string }[]) => layers.map(l => l.id)

/**
 * Holds each look at the pane against the one before: what is still up is in its place at the
 * bottom, drawn with exactly what it was. The app loads a drawing again, from its first frame,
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

/** A flight's drawing `ms` after its clock starts: how much of it shows, and which frame of its strip, by its first row. */
function shown(svg: string, ms: number) {
  const rules = (name: string, value: RegExp) =>
    [...new RegExp(`@keyframes ${name}\\{((?:[^{}]+\\{[^}]*\\})+)\\}`).exec(svg)![1]!.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .flatMap(m => m[1]!.split(',').map(at => [at === 'to' ? 100 : parseFloat(at), Number(value.exec(m[2]!)![1])] as const))
      .sort((x, y) => x[0] - y[0])
  const within = (n: number) => Math.min(100, Math.max(0, n))
  const [, end] = /#v\{animation:v ([\d.]+)ms linear both\}/.exec(svg)!
  const fade = rules('v', /opacity:([\d.]+)/)
  const p = within((ms / Number(end)) * 100)
  const i = Math.max(1, fade.findIndex(([at]) => at >= p))
  const [a, b] = [fade[i - 1]!, fade[i]!]
  const [, span, wait] = /#s\{animation:r ([\d.]+)ms step-end ([\d.]+)ms both\}/.exec(svg)!
  const y = rules('r', /translateY\(-([\d.]+)px\)/).filter(([at]) => at <= within(((ms - Number(wait)) / Number(span)) * 100) + 1e-6).at(-1)![1]
  const rows = [...svg.matchAll(/<g transform="matrix\([^)]*\)"><text[^>]*>([^<]*)<\/text>/g)]
  return { opacity: a[1] + ((b[1] - a[1]) * (p - a[0])) / (b[0] - a[0]), row: rows[y / 462]![1]! }
}

/** The frame a loop is on `ms` after its clock starts (75 frames, 30 a second, that repeat every 11). */
const loopFrame = (svg: string, ms: number) => Math.floor((ms / 1000 + Number(/step-end -([\d.]+)s infinite/.exec(svg)![1])) * 30 + 1e-6) % 75 % 11
const row = (i: number) => FRAMES[i]!.split('\n')[0]

test('a flight\'s drawings take turns by their own clocks, and nothing shows between or beside them', () => {
  const ms = 1000 / 30
  const frames = Array.from({ length: 79 }, (_, i) => ({ frame: { s: 1, ox: 0, oy: 0, lines: [`#${i}`] }, ms }))
  const until = 69 * ms // where the loop under them takes over
  const parts = stripSvgs(frames, until, { background: '#04110b', ink: '#bdf7c8', glow: 0.25, blur: [7, 9] }, { width: 560, height: 462 }, 4500)
  expect(parts.length).toBeGreaterThan(2)
  for (const svg of parts) {
    // see-through around what it draws, and it never says a color scheme: that would paint the frame it is in
    expect(svg).not.toContain('overflow:hidden;background')
    expect(svg).not.toContain('color-scheme')
    expect(svg.length).toBeLessThanOrEqual(4500)
  }
  for (let t = 1; t < LEAD + 2700; t += 4) {
    const due = [t - 0.5, t + 0.5].map(at => `#${Math.max(0, Math.min(78, Math.floor((at - LEAD) / ms)))}`)
    let under = 1 // how much of what is under them shows
    for (const svg of parts) {
      const { opacity, row } = shown(svg, t)
      if (opacity * under > 0.001) expect(due).toContain(row)
      under *= 1 - opacity
    }
    // nothing shows until the app has had time to draw them; then what was showing is covered
    // within a quarter second, and the loop is uncovered at touchdown
    if (t <= LEAD) expect(under).toBe(1)
    if (t >= LEAD + 250 && t <= LEAD + until + 100) expect(under).toBeLessThan(0.001)
    if (t >= LEAD + until + 200) expect(under).toBe(1)
  }
})

// works out full murmurations, which takes a few seconds in the hooks runtime
test('a change of state goes up whole, over what was showing, and nothing already up is touched', { timeoutMs: 20000 }, async ($, on) => {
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
  const first = same(await layersOf(ui))
  expect(ids(first)).toEqual(['0'])
  expect(first[0]!.svg).toContain('@keyframes f{from{opacity:0}')
  // a speck in the background's color never stops moving, so the app keeps showing every frame
  expect(first[0]!.svg).toContain('#w{animation:w 1s linear infinite alternate}')
  expect(first[0]!.svg).toContain('<rect id="w" width="2" height="2" fill="#04110b"/>')
  // every drawing has the one outline, the pane's, so the app scales them all alike
  expect(first[0]!.svg).toContain('viewBox="0 0 560 462"')

  // the time from here on
  let t = 0
  const until = async (end: number) => {
    while (t < end) {
      const step = Math.min(100, end - t)
      await clock.advance(step)
      t += step
      await clock.settle()
      same(await layersOf(ui))
    }
    return layersOf(ui)
  }
  // idle -> tool -> thinking at once: one flight, to "thinking", sent once worked out (as long as
  // that is expected to take, at first 2 s). The label says so at once; the drawing up stays as it is
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: /^Thinking/ }))?.text).toMatch(/^Thinking/)
  expect(ids(await until(1950))).toEqual(['0'])
  const off = await until(2000)
  // all of it in one go: the loop it lands in, and over that its drawings, the first on top
  expect(ids(off).slice(0, 2)).toEqual(['0', '1'])
  const loop = off[1]!.svg
  const parts = off.slice(2).map(l => l.svg).reverse()
  expect(parts.length).toBeGreaterThan(0)
  for (const svg of parts) {
    expect(svg).toContain('viewBox="0 0 560 462"')
    expect(svg.length).toBeLessThanOrEqual(131072)
  }
  // it waits unseen for 300 ms, then starts on the idle loop's frame on screen (frame 69 at 2.3 s, so frame 3)
  expect(shown(parts[0]!, 299)).toEqual({ opacity: 0, row: row(3) })
  expect(shown(parts[0]!, 550).opacity).toBeGreaterThan(0.99)
  // it plays the 2.6 s flight at 30 frames a second up to touchdown (69 frames) and 200 ms of
  // the loop as that takes over (6); each drawing plays 200 ms (6 frames) into the next one's turn
  const keys = parts.reduce((n, svg) => n + [...svg.matchAll(/%\{transform:translateY/g)].length, 0)
  expect(keys).toBeGreaterThanOrEqual(75 + 5 * (parts.length - 1))
  expect(keys).toBeLessThanOrEqual(75 + 7 * (parts.length - 1))
  // the loop comes in under it, on the page itself, and is in step: at 2.9 s it is on the frame
  // the flight lands on, the one closest to where it set off from (frame 3)
  expect(loop).not.toContain('overflow:hidden;background')
  expect(loop).toContain('infinite}')
  expect(loopFrame(loop, 2900)).toBe(3)
  for (const at of [2660, 2710, 2760]) expect(shown(parts.at(-1)!, at).row).toBe(row(loopFrame(loop, at)))

  // a file is read while it flies: the label changes, and the flight goes on untouched
  const reading = $.tool.call({ tool: 'Read', file_path: '/a' })
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: /^Running/ }))?.text).toMatch(/^Running Read/)
  expect(ids(await until(3950))).toEqual(ids(off))
  // what it covered goes two seconds after it was sent, and nothing else until the next flight
  expect(ids(await until(4050))).toEqual(ids(off).slice(1))
  // which sets off 300 ms after this one lands (at 4.9 s), and goes up as it lands, from the loop it landed in
  expect(ids(await until(4850))).toEqual(ids(off).slice(1))
  const next = await until(4900)
  expect(ids(next).slice(0, off.length - 1)).toEqual(ids(off).slice(1))
  const on2 = next.slice(off.length - 1)
  expect(shown(on2.at(-1)!.svg, 300).row).toBe(row(12 % 11)) // 300 ms on from frame 3
  expect(loopFrame(on2[0]!.svg, 2900)).toBe(1)
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('"key":"sheet"')

  // it covers all of that, which goes at 6.9 s; a second after it lands (at 7.8 s) only its loop is left
  expect(ids(await until(6850))).toEqual(ids(next))
  expect(ids(await until(6950))).toEqual(ids(on2))
  expect(ids(await until(8750))).toEqual(ids(on2))
  expect(ids(await until(11050))).toEqual([on2[0]!.id])

  // the file is read: back to "thinking"
  read()
  await reading
  await clock.settle()
  await ui.unmount()
})

// works out full murmurations, which takes a few seconds in the hooks runtime
test('a change of avatar flies as a flock into the other avatar\'s loop', { timeoutMs: 20000 }, async ($, on) => {
  const clock = pane($, on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await $.command.run({ command: 'avatar', args: 'cat', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } })
  await clock.settle()
  const same = steady()
  const seen = new Map<string, string>()
  let up: string[] = []
  for (let t = 0; t < 7000; t += 50) {
    await clock.advance(50)
    await clock.settle()
    const now = same(await layersOf(ui))
    // everything new comes at once
    const fresh = ids(now).filter(id => !seen.has(id))
    if (fresh.length && seen.size) up = [...up, ...fresh]
    for (const l of now) seen.set(l.id, l.svg)
    if (fresh.length && seen.size > 1) expect(up).toEqual(fresh)
  }
  // the cat's loop, and over it the flight, in drawings that each fit
  const [loop, ...parts] = up.map(id => seen.get(id)!)
  expect(loop).toContain('infinite')
  expect(parts.length).toBeGreaterThan(0)
  for (const svg of parts) {
    expect(svg).toContain('#v{animation:v ')
    expect(svg.length).toBeLessThanOrEqual(131072)
  }
  // in the end only that loop is left
  expect(ids(await layersOf(ui))).toEqual([up[0]!])
  await ui.unmount()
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
  await clock.advance(3900)
  await clock.settle()
  await label(/^Done/)
  await clock.advance(200)
  await clock.settle()
  await label(/^Idle/)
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
