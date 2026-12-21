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

// A baked "monkey" skin on disk: its skin.json, a turntable of 120 drawings, and its settings.
const FRAMES = Array.from({ length: 120 }, (_, i) =>
  Array.from({ length: 20 }, (_, y) => `${'$#*!=;:~-,.'[(i + y) % 11]!.repeat(30 + (i % 7))}`).join('\n'))
const SKIN = { background: '#04110b', turntable: { file: 'ascii/monkey/turntable.txt', count: 120 }, ramp: '.,-~:;=!*#$@', first: FRAMES[0] }
const SETTINGS = JSON.stringify({
  model: 'monkey.blend',
  defaults: { zoom: 1, ink: '#bdf7c8', ink2: '#2c6a43' },
  modes: {
    idle: { motion: 'float', label: 'Idle' },
    thinking: { motion: 'look', label: 'Thinking' },
    talking: { motion: 'talk', label: 'Writing' },
    tool: { motion: 'spin', label: 'Running' },
    done: { motion: 'hop', label: 'Done' },
  },
})

function disk(on: Parameters<Parameters<typeof test>[1]>[1], files: Record<string, string>) {
  files['monkey.json'] ??= SETTINGS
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
      if (await ui.find({ type: 'Text', text: /Running Bash/ })) seen++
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
    const source = /"source":"((?:[^"\\]|\\.)*)"/.exec(drawn)?.[1] ?? ''
    expect(source.length).toBeGreaterThan(1000)
    expect(source.length).toBeLessThanOrEqual(131072)
    // one loop of the idle motion (6 s at 30 fps), each frame a placed drawing of the turntable
    expect(source).toContain('steps(180)')
    expect(source).toContain('<use href=\\"#t')
    expect(drawn).toContain('"isInteractive":true')
    // an explicit width keeps the pane from shrinking to nothing
    expect(drawn).toContain('"width":560')
    expect(drawn).toMatch(/"height":\d+/)
    await ui.unmount()
  }
})

test('the tuner edits a skin\'s settings and re-bakes it', async ($, on) => {
  const files: Record<string, string> = {
    'monkey.json': JSON.stringify({ model: 'monkey.blend', defaults: { zoom: 1 }, modes: { done: { motion: 'hop' } } }),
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
  let leadIn = false
  on('tool.call', async () => {
    during = await layers()
    // the new layer eases out of the old motion (0.9 s, played once) before its own loop
    leadIn = JSON.stringify(await ui.drawn()).includes('steps(27) forwards')
    return { result: {} }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await layers()).toEqual(['0'])
  expect(JSON.stringify(await ui.drawn())).toContain('@keyframes f{from{opacity:0}')

  // idle -> tool: the idle layer stays under the new one while it fades in
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(during.length).toBe(2)
  expect(leadIn).toBe(true)
  const [under, over] = during
  // tool -> thinking straight after, mid-fade: still at most two layers, the oldest dropped
  const after = await layers()
  expect(after.length).toBe(2)
  expect(after).not.toContain(under)
  expect(after[0]).toBe(over)

  await clock.advance(1000)
  await clock.settle()
  expect((await layers()).length).toBe(1)
  await ui.unmount()
})
