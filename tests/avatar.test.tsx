import { expect, mock, test } from 'claude-code/testing'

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
    // a film strip of all 75 frames, slid one frame at a time by one CSS animation
    expect(source).toContain('steps(75)')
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

test('a change of state fades the new loop in over the old one, which is never remounted', async ($, on) => {
  disk(on, {})
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'avatar' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  let during: string[] = []
  let ui: Awaited<ReturnType<typeof $.ui.mount>>
  const layers = async () => [...JSON.stringify(await ui.drawn()).matchAll(/"key":"layer-(\d+)"/g)].map(x => x[1]!)
  on('tool.call', async () => {
    during = await layers()
    return { result: {} }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await layers()).toEqual(['0'])
  expect(JSON.stringify(await ui.drawn())).toContain('@keyframes f{from{opacity:0}')

  // idle -> tool: the idle layer stays under the new one while it fades in
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(during.length).toBe(2)
  const [under, over] = during
  // tool -> thinking straight after, mid-fade: nothing is pulled out from under a fade,
  // the new layer goes on top of both, and no layer is remounted or reordered
  const after = await layers()
  expect(after.length).toBe(3)
  expect(after.slice(0, 2)).toEqual([under!, over!])
  // the background sheet stays under them all
  const drawn = JSON.stringify(await ui.drawn())
  expect(drawn).toContain('"key":"sheet"')
  // a new layer carries the pose it came in over and fades in over that, inside its own
  // drawing, on a page that is the skin's background color from the first paint
  expect(drawn).toContain('<g id=\\"k\\">')
  expect(drawn).toContain('overflow:hidden;background:#04110b')

  await clock.advance(1000)
  await clock.settle()
  expect((await layers()).length).toBe(1)
  await ui.unmount()
})
