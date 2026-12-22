import { expect, mock, test } from 'claude-code/testing'
import { chance, dance, twist } from '../hooks/dance'
import { flight, type End, type Flight, type Sprite } from '../hooks/flight'
import { along, cut, flockDrawings, groupAt, type Performance } from '../hooks/flock'
import { arrange, loopDrawings, type Placed } from '../hooks/svg'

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

// A small flock: eight leaders on circles of their own, two groups behind each, once round in 24 s.
const PERFORMANCE: Performance = (() => {
  const swing = (from: number, to: number, first: number) => [[0, (from + to) / 2, 0.36, 0.55, 0.64, 1], [first, to], [first + 12, from], [24, (from + to) / 2]]
  const leaders = Array.from({ length: 8 }, (_, i) => ({ x: swing(110 + i * 14, 440 - i * 9, 6), y: swing(90 + i * 8, 360 - i * 12, 5 + i / 4), z: swing(-0.8, 0.9, 4 + i / 3) }))
  const birds = [0, 1].map(g => leaders.map((_, i) => `<path d="M${g * 6} ${i - 4}q2-2 4 0M-7 5l1 2"/>`))
  return { seconds: 24, bar: 8 / 3, lag: 0.2, leaders, birds, moments: [2, 5, 9, 14, 20] }
})()
const FLOCK = { background: '#04110b', modes: Object.fromEntries(['idle', 'thinking', 'talking', 'tool', 'done'].map((m, i) => [m, { color: '#bdf7c8', label: ['Idle', 'Thinking', 'Writing', 'Running', 'Done'][i], frames: ['~ v ~'], flock: ['idle', 'thinking', 'writing', 'running', 'done'][i] }])) }

function disk(on: Parameters<Parameters<typeof test>[1]>[1], files: Record<string, string>) {
  on('fs.list', () => ({ value: [{ name: 'monkey', kind: 'dir', size: 0, mtimeMs: 0, isLink: false }] }))
  on('fs.read', (_, e) => {
    const path = String(e.path)
    if (path.endsWith('/ascii/monkey/skin.json')) return { value: JSON.stringify(SKIN) }
    if (path.endsWith('.txt')) return { value: FRAMES.join('\f') }
    if (path.endsWith('/flock/skin.json')) return { value: JSON.stringify(FLOCK) }
    if (/\/flock\/\w+\.json$/.test(path)) return { value: JSON.stringify(PERFORMANCE) }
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
    expect([...source.matchAll(/\{transform:translateY/g)].length).toBe(11)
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
const said = (css: string) => Number(/(-?[\d.]+)(?:px\))?;?$/.exec(css)![1])

/** A flight's drawing is laid out as a whole some ms after it starts, and all its animations start then. */
const laid = (svg: string) => (svg.includes('<g class="x a') ? Number(/animation:G 1ms ([\d.]+)ms/.exec(svg)![1]) : 0)

/** When something turns up or goes, in ms after its drawing starts: where what its animation says first changes. */
function turns(svg: string, name: string): number {
  const [, whole, how] = new RegExp(`\\{animation:${name} ([\\d.]+)ms (linear|step-end) both\\}`).exec(svg)!
  const k = keys(svg, name)
  const i = k.findIndex(([, css], n) => n > 0 && css !== k[n - 1]![1])
  return laid(svg) + (k[how === 'linear' ? i - 1 : i]![0] / 100) * Number(whole)
}

/** The edge that uncovers a flight, or takes it away: which way it goes, and when (ms after the drawing starts) it passes a place in the box. */
function edge(svg: string) {
  const whole = Number(/\{animation:o ([\d.]+)ms linear both\}/.exec(svg)![1])
  const marks = keys(svg, 'o').map(([at, css]) => [laid(svg) + (at / 100) * whole, said(css)] as [number, number])
  const passes = (px: number) => {
    // (the last time it does: one that is to uncover something is first out of the way, for that to be painted)
    for (let i = marks.length - 1; i > 0; i--) {
      const [[t0, a], [t1, b]] = [marks[i - 1]!, marks[i]!]
      if (a !== b && (px - a) * (px - b) <= 0) return t0 + ((px - a) / (b - a)) * (t1 - t0)
    }
    return NaN
  }
  return { across: keys(svg, 'o')[0]![1].includes('translateX'), passes }
}

/** The runs of a flight's drawing: which strip each is in, what it says, and where it starts and ends. */
function runs(svg: string) {
  const at = (cls: string) => /--a:(-?[\d.]+)px;--b:(-?[\d.]+)px/.exec(new RegExp(`\\.${cls}\\{([^}]*)\\}`).exec(svg)![1]!)!.slice(1).map(Number) as [number, number]
  return svg.split(/<g class="w(\d+)-\d+">/).slice(1).flatMap((part, i, all) =>
    i % 2 ? [...part.matchAll(/<g class="x (a\w+)"><g class="y (b\w+)"><g class="\w+"><text y="3">([^<]*)</g)].map(m => ({ strip: Number(all[i - 1]), x: at(m[1]!), y: at(m[2]!), text: m[3]! })) : [])
}

/** What a drawing may move or fade without the page: nothing else, and nothing that stays as it is. */
function lively(svg: string) {
  for (const [, name] of svg.matchAll(/@keyframes (\w+)\{/g)) {
    if (name === 'G' || name === 'I' || name === 'E') continue // when it is laid out, and when it leaves
    const says = keys(svg, name!).map(([, css]) => css)
    expect(new Set(says).size).toBeGreaterThan(1)
    for (const css of says) expect(css.replace(/animation-timing-function:[^;]*;?/, '')).toMatch(/^;?((transform:(translate[XY]|scale|rotate)\([^()]*(\(--[ab]\))?\)|opacity:[\d.]+);?)+$/)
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
    // what flies has its place in the style sheet, never on the element
    expect(l.svg.slice(300)).not.toContain('style="')
  }
  fresh.forEach(l => lively(l.svg))
  const loop = fresh[0]!.svg
  const [land, off] = [fresh[fresh.length - 2]!.svg, fresh[fresh.length - 1]!.svg]
  const begins = Number(/#r\{animation:r [\d.]+ms step-end ([\d.]+)ms infinite/.exec(loop)![1])

  // An edge crosses the idle loop: behind it are the same characters, of the frame that is on as it
  // passes. And one crosses the new loop as they land, once that has begun.
  const scale = 462 / 252 // 40 x 20 characters and their margin, fitted into the box
  const place = (across: boolean, cell: number) => (across ? (560 - 252 * scale) / 2 + 6 * scale + cell * 6 * scale : 6 * scale + cell * 12 * scale)
  const rowAt = (y: number) => Math.round((y - 6 * scale) / (12 * scale) - 0.5)
  const says = (frame: number, row: number) => '$#*!=;:~-,.'[((frame % COUNT) + row) % 11]!
  const strips = (svg: string, end: 0 | 1, since: number) => {
    const { across, passes } = edge(svg)
    const cells = across ? 40 : 20
    const at = Array.from({ length: 13 }, (_, i) => passes(place(across, Math.round((cells * i) / 12))))
    const all = runs(svg)
    for (let i = 0; i < 12; i++) {
      const t = (at[i]! + at[i + 1]!) / 2 - since
      const own = all.filter(q => q.strip === i)
      expect(own.length).toBeGreaterThan(3)
      const could = [t - 0.1, t + 0.1].map(x => Math.floor(x / (1000 / 30)))
      for (const q of own) expect(could.map(f => says(f, rowAt(q.y[end])))).toContain(q.text.replace(/&\w+;/g, '&')[0]!)
    }
    return at
  }
  const taken = strips(off, 0, -wentUp)
  expect(Math.min(...taken)).toBeGreaterThan(449) // the app has that long to load it
  const landed = strips(land, 1, begins)
  expect(Math.abs(Math.min(...landed) - begins)).toBeLessThan(0.1)
  // the loop is there, unseen, a while before it is needed; and what was up stays until it is covered
  expect(turns(loop, 'f')).toBeLessThan(begins - 300)
  expect(turns(loop, 'f')).toBeGreaterThan(Math.max(...taken))
  expect(turns(land, 'p')).toBeGreaterThan(Math.max(...taken))
  // characters keep their size as they fly, and once it is out of sight each part leaves
  for (const svg of [land, off]) {
    expect(svg).not.toMatch(/@keyframes s\w*\{[^@]*scale/)
    expect(svg).toContain('@container style(--g:1){#z{display:none}}')
  }

  // a file is read while it flies: the birds turn, and nothing already up is touched
  await until(wentUp + Math.min(...taken) + 800)
  const reading = $.tool.call({ tool: 'Read', file_path: '/a' })
  const before = await layersOf(ui)
  let next = before
  while (changes(next).every(c => changes(before).includes(c)) && t < wentUp + 6000) next = await until(t + 50)
  expect((await ui.find({ type: 'Text', text: /^Running/ }))?.text).toMatch(/^Running Read/)
  // the first loop is long covered: it goes as the new drawings come, and only the flight they set off from stays under them
  expect(changes(next).length).toBe(2)
  expect(changes(next)).not.toContain(changes(base)[0]!)

  // the file is read: back to "thinking"; once all is still only that loop is left
  await until(t + 4000)
  read()
  await reading
  await until(t + 7000)
  const still = await layersOf(ui)
  expect(changes(still).length).toBe(1)
  expect(still.every(l => !l.svg.includes('class="x '))).toBe(true)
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
        if (!drawn.has(l.id)) lively(l.svg)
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
  // the flock is birds on their way, not pictures: every group of them, each behind its leader
  const all = flock.last.map(l => l.svg).join('')
  expect([...all.matchAll(/<g class="x\d+">/g)].length).toBe(16)
  expect(all).toContain('.l1 g{animation-delay:-')

  // out of it into the cat, by way of its own birds: they are in the air already
  await avatar('cat')
  const cat = await settled()
  expect(cat.last.length).toBe(1)
  expect(cat.last[0]!.svg).toContain('#r{animation:r ')

  // from one avatar to another the flock itself flies in between
  await avatar('monkey')
  const monkey = await settled()
  expect(monkey.most).toBeGreaterThanOrEqual(cat.last.length + 4) // the loop, down, the birds, off
  expect(monkey.last.length).toBe(1)
  await ui.unmount()
})

test('a flight leaves from any frame and turns at any moment, without a jump', { timeoutMs: 20000 }, () => {
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  const fly = (from: End, to: End | null, seed: number, stay = 0): Flight => {
    const steps = flight(from, to, { through: { performance: PERFORMANCE, start: 3 }, stay, seed, look })
    for (;;) {
      const s = steps.next()
      if (s.done) return s.value
    }
  }
  const film = (at: number): End => ({ frame: ms => ring(Math.floor((at + ms) / 33)) })
  const far = (a: Sprite[], b: Sprite[]) => Math.max(...a.map((s, i) => Math.hypot(s.x - b[i]!.x, s.y - b[i]!.y)))
  for (let k = 0; k < 6; k++) {
    const f = fly(film(k * 190), film(0), k + 1, k % 2 ? 1300 : 0)
    // off: every run is a run of the frame its strip is taken from, in its place
    const taken = Array.from({ length: 20 }, (_, i) => ring(Math.floor((k * 190 + i * 33) / 33)))
    for (const s of f.at(0)) {
      const text = s.ink.replace(/<[^>]*>/g, '')
      const g = taken[0]!
      const row = Math.round((s.y - g.oy) / 12 - 0.5)
      const col = Math.round((s.x - g.ox) / 6 - text.length / 2)
      expect(taken.some(p => p.lines[row]?.slice(col, col + text.length) === text)).toBe(true)
    }
    // on its way nothing moves more than a few pixels from one picture to the next
    for (let t = 16; t < f.air[1]; t += 16) {
      const [a, b] = [f.at(t - 16), f.at(t)]
      if (a.length === b.length && a[0]!.ink === b[0]!.ink) expect(far(a, b)).toBeLessThan(12)
    }
    // turning in mid-air: each goes on from where it is, as fast as it is going
    for (let t = f.air[0]; t < f.air[1]; t += 370) {
      const was = f.at(t)
      const now = fly({ air: ms => f.at(t + ms) }, k % 2 ? film(0) : null, 50 + k).at(0)
      expect(now.length).toBe(was.length)
      expect(far(was, now)).toBeLessThan(0.01)
      expect(Math.max(...was.map((s, i) => Math.hypot(s.vx - now[i]!.vx, s.vy - now[i]!.vy)))).toBeLessThan(0.01)
    }
  }
})

test('a flock flies in smooth curves, and a stretch cut out of it is the same stretch', () => {
  // a path meets itself at each knot at the speed it had
  const { x } = PERFORMANCE.leaders[3]!
  for (const [at] of x.slice(1, -1) as [number][]) {
    expect(Math.abs(along(x, at - 0.001)[0] - along(x, at + 0.001)[0])).toBeLessThan(0.1)
    expect(Math.abs(along(x, at - 0.001)[1] - along(x, at + 0.001)[1])).toBeLessThan(2)
  }
  const part = cut(x, 4.3, 9.1)
  expect(part[0]![0]).toBe(4.3)
  expect(part[part.length - 1]![0]).toBe(9.1)
  for (let t = 4.3; t < 9.1; t += 0.13) expect(Math.abs(along(part, t)[0] - along(x, t)[0])).toBeLessThan(0.2)
  // the groups behind a leader come after it, on its path
  const [lead, behind] = [groupAt(PERFORMANCE, 2, 7), groupAt(PERFORMANCE, 2 + 8, 7.2)]
  expect(Math.hypot(lead.x - behind.x, lead.y - behind.y)).toBeLessThan(0.01)
  // the Flock avatar fits its drawings, and as much of it as one drawing holds is one
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  for (const d of flockDrawings(PERFORMANCE, 3, look, { begin: 0 }, 1, 9000)) expect(d(0).length).toBeLessThanOrEqual(9000)
  expect(flockDrawings(PERFORMANCE, 3, look, { begin: 0 }, 0.5).length).toBe(1)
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

test('a loop in several drawings shows the right frame at every moment, even when they are a picture apart', () => {
  const frames = Array.from({ length: 30 }, (_, i) => `${String.fromCharCode(97 + (i % 26))}${i}`.padEnd(40, 'x'))
  const play = dance({ clips: [10, 6, 14], round: 2 }, 3, 2, 3)
  const ms = 1000 / 30
  const look = { background: '#04110b', ink: '#bdf7c8', mid: '', faint: '', ramp: null, glow: 0.25 }
  const parts = loopDrawings(frames, play, ms, look, { begin: 200, on: 100 }, 5600).map(d => d(500))
  expect(parts.length).toBeGreaterThan(2)
  // each element's animation: how long, from when, and what it says when
  const timing = (svg: string, id: string) => {
    const m = new RegExp(`#${id}\\{animation:${id} ([\\d.]+)ms step-end ([\\d.]+)ms( infinite)?( both)?`).exec(svg)
    return m ? { whole: Number(m[1]), from: Number(m[2]), again: !!m[3], keys: keys(svg, id) } : null
  }
  const says = (a: ReturnType<typeof timing>, t: number, base: string, before: boolean) => {
    if (!a) return base
    let u = t - a.from
    if (u < 0) return before ? a.keys[0]![1] : base
    if (!a.again && u >= a.whole) return a.keys[a.keys.length - 1]![1]
    u %= a.whole
    return a.keys.filter(([at]) => at <= (u / a.whole) * 100 + 1e-7).pop()![1]
  }
  const drawn = parts.map(svg => ({
    svg,
    own: [...svg.matchAll(/<g transform="translate\(0 ([\d.]+)\)"><text[^>]*>(\w+)/g)].map(m => ({ y: Number(m[1]), text: m[2]! })),
    times: { i: timing(svg, 'i'), a: timing(svg, 'a'), r: timing(svg, 'r'), b: timing(svg, 'b') },
  }))
  const SHOWN = 'opacity:1;transform:translateX(0px)'
  const see = (t: number, apart: number) => {
    let top: string | undefined
    drawn.forEach((d, k) => {
      const at = t + (k % 2 ? apart : 0)
      if (['a', 'b'].some(id => says(d.times[id as 'a' | 'b'], at, SHOWN, id === 'a') !== SHOWN)) return
      const down = -said(says(d.times.i, at, 'translateY(0px)', true)) - said(says(d.times.r, at, 'translateY(0px)', false))
      top = d.own.find(o => Math.abs(o.y - down) < 0.01)?.text ?? 'none'
    })
    return top
  }
  const order = [...play.intro, ...play.loop, ...play.loop]
  for (let k = 1; k < order.length - 1; k += 1) {
    const t = 700 + k * ms + 12
    expect(see(t, 0)).toBe(frames[order[k]!]!)
    for (const apart of [-16, 16]) expect([order[k - 1], order[k], order[k + 1]].map(f => frames[f!]!)).toContain(see(t, apart))
  }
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
