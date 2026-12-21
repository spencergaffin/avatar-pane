import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { Layer, Mode, Mood, MotionSpec, Stage, Tune } from '../types'
import { DEFAULT_MOTION, MOTIONS, framesOf, startFrom } from './motion'
import { bestSvg, buildTurntable } from './svg'
import type { SvgLook } from './svg'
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

const FPS = 30
const BLEND_S = 0.9 // how long one state's motion takes to ease into the next
const FADE_MS = 160 // the new layer's fade-in over the old (same pose, so barely visible)
const GLOW = 0.35 // glow blur, in character widths
const SHAPES = ['donut', 'sphere', 'cube', 'knot', 'gem', 'heart', 'star', 'helix', 'mug', 'rocket', 'robot']
const RAMPS = ['donut', 'fine', 'blocks', 'digits', 'binary', 'custom']

// Module-level: reset on reload, which is fine (state lives in atoms).
let configured = defaultSkin
let speed = 350
let doneTimer: { cancel: () => void } | undefined

const seconds = async ($: EngineInterface) => (await $.clock.now()) / 1000

async function setMood($: EngineInterface, mode: Mode, tool: string | null = null) {
  doneTimer?.cancel()
  doneTimer = undefined
  const now: Mood = await read($, mood)
  if (now.mode === mode && now.tool === tool) return
  const before = { skin: await currentSkin($), mode: now.mode }
  await update($, mood, () => ({ mode, tool }))
  await advance($, { before })
}

// ---- moving from one state to the next ----
//
// A turntable skin is one sequence, the model at every angle of a turn; each state is a
// motion through it. A change of state starts a new segment of motion from the exact pose
// and speed the model has at that moment and eases into the new motion, so it reads as
// one body changing what it does. The new segment is drawn as a new layer on top of the
// old one (which stays mounted, so nothing ever reloads or blanks); its first frame is the
// old layer's current pose, so the short fade between the two shows nothing. Then the old
// layer is dropped. Never more than two layers.

/** When layer 0 (drawn before any change) went up; module-level, so a reload forgets it. */
let layer0At: number | undefined

async function firstLayer($: EngineInterface, skin: string, mode: Mode): Promise<Layer> {
  layer0At ??= await seconds($)
  const table = (await tables($))[skin]
  return { id: 0, skin, mode, seg: table ? startFrom(null, table.motions[mode], layer0At) : null }
}

/**
 * Bring the stage up to date with the skin and state. `before` is what the pane showed
 * until now, for the first change after a load (when it is showing layer 0).
 */
async function advance($: EngineInterface, opts: { force?: boolean; before?: { skin: string; mode: Mode } } = {}) {
  const skin = await currentSkin($)
  const { mode } = await read($, mood)
  const table = (await tables($))[skin]
  const t = await seconds($)
  const s0: Stage = await read($, stage)
  const top0 = s0.layers[s0.layers.length - 1]
  const spec = table?.motions[mode]
  const same = (l: Layer | undefined) =>
    !!l && l.skin === skin && l.mode === mode && JSON.stringify(l.seg?.to ?? null) === JSON.stringify(spec ?? null)
  if (same(top0) && !opts.force) return
  // the pane is showing layer 0 until the first change
  const under = top0 ?? (await firstLayer($, opts.before?.skin ?? skin, opts.before?.mode ?? mode))
  const from = under.skin === skin ? under.seg : null
  const seg = table && spec ? startFrom(from, spec, t, from ? BLEND_S : 0) : null
  let added = 0
  await update($, stage, s => {
    const top = s.layers[s.layers.length - 1] ?? under
    added = s.next
    return { next: s.next + 1, layers: [top, { id: s.next, skin, mode, seg }] }
  })
  const id = added
  $.clock.after(FADE_MS + 400, async () => {
    await update($, stage, s => {
      const top = s.layers[s.layers.length - 1]
      return top && top.id === id && s.layers.length > 1 ? { ...s, layers: [top] } : s
    })
  })
}

// ---- skins: hand-drawn ones, and turntables baked from 3D models ----

/** A baked skin: its turntable, its look and labels, and each state's motion. */
type Table = Skin & { file: string; count: number; motions: Record<Mode, MotionSpec>; look: SvgLook }

let tableList: Promise<Record<string, Table>> | null = null

function tables($: EngineInterface): Promise<Record<string, Table>> {
  if (!tableList) {
    tableList = (async () => {
      const found: Record<string, Table> = {}
      const entries = await $.fs.list(`${$.plugin.root}/ascii`).catch(() => [])
      for (const entry of entries) {
        if (entry.kind !== 'dir') continue
        const text = await $.fs.read(`${$.plugin.root}/ascii/${entry.name}/skin.json`).catch(() => null)
        if (!text) continue
        try {
          const baked = JSON.parse(text) as { background: string; turntable?: { file: string; count: number }; ramp: string; first: string }
          if (!baked.turntable) continue
          const s = (await readSettings($, entry.name)) ?? {}
          found[entry.name] = tableSkin(baked as Required<typeof baked>, s)
        } catch {
          // a skin being written right now; it shows on the next look
        }
      }
      return found
    })()
  }
  return tableList
}

function tableSkin(baked: { background: string; turntable: { file: string; count: number }; ramp: string; first: string }, s: SkinSettings): Table {
  const d = s.defaults ?? {}
  const ink = String(d.ink ?? '#e8ecf2')
  const faint = String(d.ink2 ?? '#3a414d')
  const mid = '#' + rgb(faint).map((v, i) => hex((v + (rgb(ink)[i] ?? v)) / 2)).join('')
  const background = s.background ?? baked.background
  const modes = {} as Record<Mode, SkinMode>
  const motions = {} as Record<Mode, MotionSpec>
  for (const m of MODES) {
    const v = (key: string, fallback: string | number) => s.modes?.[m]?.[key] ?? d[key] ?? fallback
    const named = String(v('motion', DEFAULT_MOTION[m]))
    motions[m] = {
      name: (MOTIONS as readonly string[]).includes(named) ? named : DEFAULT_MOTION[m],
      speed: Number(v('speed', 1)) || 1,
      amount: Number(v('amount', 1)) || 1,
      facing: Number(v('facing', 0)) || 0,
    }
    modes[m] = {
      color: String(v('color', '#e8ecf2')),
      label: String(v('label', m[0]!.toUpperCase() + m.slice(1))),
      frames: [baked.first],
      ink,
      ink2: faint,
      ramp: baked.ramp,
    }
  }
  return {
    background,
    modes,
    file: baked.turntable.file,
    count: baked.turntable.count,
    motions,
    look: { background, ink, mid, faint, ramp: baked.ramp, glow: GLOW, fade: FADE_MS },
  }
}

async function allSkins($: EngineInterface): Promise<Record<string, Skin>> {
  return { ...drawnSkins, ...(await tables($)) }
}

async function currentSkin($: EngineInterface): Promise<string> {
  const all = await allSkins($)
  const chosen = await read($, skinName)
  if (chosen && all[chosen]) return chosen
  if (all[configured]) return configured
  return all[defaultSkin] ? defaultSkin : 'robot'
}

/** Forget every cached skin, turntable and SVG: after a bake or a settings change. */
function forget(opts: { frames?: boolean } = { frames: true }) {
  tableList = null
  drawnSvgs.clear()
  layerSvgs.clear()
  if (opts.frames) loaded.clear()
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

/** A layer's SVG: its segment of motion, played through the skin's turntable. Cached per layer. */
const layerSvgs = new Map<string, Promise<string | null>>()

function layerSvg($: EngineInterface, table: Table, seg: NonNullable<Layer['seg']>, key: string): Promise<string | null> {
  let svg = layerSvgs.get(key)
  if (!svg) {
    svg = readFrames($, `${$.plugin.root}/${table.file}`).then(frames => {
      if (!frames) return null
      const f = framesOf(seg, frames.length, FPS)
      return buildTurntable(frames, f.lead, f.leadSeconds, f.loop, f.loopSeconds, table.look)
    })
    layerSvgs.set(key, svg)
    if (layerSvgs.size > 24) layerSvgs.delete(layerSvgs.keys().next().value!)
  }
  return svg
}

/** A hand-drawn skin's state: its frames as one looping SVG. */
const drawnSvgs = new Map<string, string | null>()

function drawnSvg(name: string, skin: Skin, mode: Mode): string | null {
  const key = `${name}/${mode}`
  if (!drawnSvgs.has(key)) {
    const look = skin.modes[mode]
    const sizes = [{ width: 0, frames: look.frames }, ...Object.entries(look.sizes ?? {}).map(([k, frames]) => ({ width: Number(k), frames }))]
    const ink = look.ink ?? look.color
    const best = bestSvg(sizes, look.msPerFrame ?? speed, { background: skin.background, ink, mid: ink, faint: ink, ramp: null, glow: 0, fade: FADE_MS })
    drawnSvgs.set(key, best?.svg ?? null)
  }
  return drawnSvgs.get(key) ?? null
}

async function svgOf($: EngineInterface, l: Layer): Promise<string | null> {
  const table = (await tables($))[l.skin]
  if (table && l.seg) return layerSvg($, table, l.seg, `${l.skin}#${l.id}#${JSON.stringify(l.seg)}`)
  const skin = drawnSkins[l.skin]
  return skin ? drawnSvg(l.skin, skin, l.mode) : null
}

const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) || 0)

/** The drawn height for a width, from the SVG's viewBox, so the frame is sized on both sides. */
const heightAt = (svg: string, px: number) => {
  const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)
  return m ? Math.round((px * Number(m[2])) / Number(m[1])) : px
}

// ---- tuning: the skin's settings file, ascii/<name>.json ----

type ModeSettings = Record<string, string | number | boolean | undefined>
type SkinSettings = {
  model?: string
  shape?: string
  background?: string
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

/** Save a change; motions, colors and labels take effect at once (no bake needed). */
async function editSettings($: EngineInterface, skin: string, change: (s: SkinSettings) => void) {
  const settings = (await readSettings($, skin)) ?? {}
  change(settings)
  await $.fs.write(`${$.plugin.root}/ascii/${skin}.json`, JSON.stringify(settings, null, 2) + '\n')
  forget({ frames: false })
  await update($, rev, n => n + 1)
  await advance($)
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

/** Re-bakes a skin's turntable in the background, then swaps it in. */
function bake($: EngineInterface, skin: string) {
  $.clock.after(0, async () => {
    const started = await $.clock.now()
    await update($, tune, t => ({ ...t, busy: true, status: `Baking ${skin} with Charlight…` }))
    const ran = await $.process
      .run(['node', `${$.plugin.root}/tools/bake-ascii.mjs`, `${$.plugin.root}/ascii/${skin}.json`, '--no-manifest'], {
        timeoutMs: 600_000,
      })
      .catch((err: unknown) => ({ exitCode: -1, stdout: '', stderr: String(err) }))
    const took = Math.round(((await $.clock.now()) - started) / 1000)
    forget()
    await update($, rev, n => n + 1)
    await advance($, { force: true })
    const tail = (ran.stderr || ran.stdout).trim().split('\n').slice(-2).join(' ')
    await update($, tune, t => ({
      ...t,
      busy: false,
      status: ran.exitCode === 0 ? `Baked ${skin} in ${took}s.` : `Bake failed: ${tail.slice(0, 300)}`,
    }))
  })
}

// A shape named like a hand-drawn skin (robot) gets its own name so it doesn't hide that skin.
const shapeSkin = (shape: string) => (shape in drawnSkins ? `${shape}-3d` : shape)

const NEW_SKIN_TEMPLATE = (shape: string): SkinSettings => ({
  shape,
  background: '#04110b',
  defaults: { ramp: 'donut', light: -25, lightY: 30, zoom: 1, ink: '#bdf7c8', ink2: '#2c6a43' },
  modes: {
    idle: { motion: 'float', color: '#bdf7c8', label: 'Idle' },
    thinking: { motion: 'look', color: '#c9b3ff', label: 'Thinking' },
    talking: { motion: 'talk', color: '#9eecc8', label: 'Writing' },
    tool: { motion: 'spin', color: '#ffc48a', label: 'Running' },
    done: { motion: 'hop', color: '#b5ef9a', label: 'Done' },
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
      description: 'Open the avatar pane; /avatar <skin> switches its look; /avatar tune opens the tuner',
    })
    const saved = await $.store.get(STORE_SKIN)
    if (typeof saved === 'string') await update($, skinName, () => saved)
    const w = Number(await $.store.get(STORE_WIDTH))
    if (w >= 240 && w <= 1600) await update($, width, () => w)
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
    if (!want) {
      return { text: `Avatar pane opened. Skins: ${Object.keys(all).join(', ')} (now: ${await currentSkin($)}). /avatar tune to tune one.` }
    }
    if (!all[want]) {
      return { text: `No skin called "${want}". Try one of: ${Object.keys(all).join(', ')}.` }
    }
    const before = { skin: await currentSkin($), mode: (await read($, mood)).mode }
    await update($, skinName, () => want)
    await advance($, { before })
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

  // A tool runs: show it, then go back to "thinking" while the model reads the result.
  on('tool.call', async ($, e, next) => {
    await setMood($, 'tool', e.tool)
    try {
      return await next(e)
    } finally {
      const now = await read($, mood)
      if (now.mode === 'tool' && now.tool === e.tool) await setMood($, 'thinking')
    }
  }).catch(($, e, next) => next(e)) // never get in the way of a tool call

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) {
      await setMood($, 'done')
      const timer = $.clock.after(4000, () => {
        void setMood($, 'idle')
      })
      doneTimer = timer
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

    const caption = (skin: Skin, mode: Mode, tool: string | null, busy: boolean) => (
      <Text color={skin.modes[mode].color} weight="semibold" bold={e.surface === 'terminal'} wrap="truncate-end">
        {mode === 'tool' && tool ? `${skin.modes[mode].label} ${tool}` : skin.modes[mode].label}
        {busy ? '…' : ''}
      </Text>
    )

    /** The terminal draws no SVG: one still frame, in characters. */
    const still = (skin: Skin, mode: Mode) => {
      const look = skin.modes[mode]
      const room = Math.max(8, (e.props.bodyColumns ?? e.viewport?.columns ?? 40) - 2)
      const frames = [look.frames, ...Object.values(look.sizes ?? {})]
      const fit = frames.filter(f => (f[0] ?? '').split('\n').every(l => l.length <= room)).pop() ?? look.frames
      const lines = (fit[0] ?? '').split('\n').map(line => (line.length > 0 ? line : ' '))
      return (
        <Box mono flexDirection="column">
          {lines.map(line => (
            <Text color={look.ink ?? look.color} wrap="clip">
              {line}
            </Text>
          ))}
        </Box>
      )
    }

    /** Layers of the avatar, the newest on top; each keyed, so the one beneath never remounts. */
    const drawLayers = async (layers: Layer[], px: number, alt: string) => {
      if (!(remote && 'Svg' in elements)) return null
      const { Svg } = elements
      const drawn = await Promise.all(layers.map(async l => ({ l, svg: await svgOf($, l).catch(() => null) })))
      if (!drawn.every(d => d.svg)) return null
      return (
        <Box position="relative">
          {drawn.map(({ l, svg }, i) => (
            <Box key={`layer-${l.id}`} {...(i > 0 ? { position: 'absolute' as const, top: 0, left: 0 } : {})}>
              <Svg source={svg!} alt={alt} width={px} height={heightAt(svg!, px)} isInteractive />
            </Box>
          ))}
        </Box>
      )
    }

    if ((await read($, view)) !== 'tune') {
      const skin = all[name] ?? drawnSkins.robot!
      const busy = m.mode === 'thinking' || m.mode === 'talking' || m.mode === 'tool'
      const st: Stage = await read($, stage)
      const top = st.layers[st.layers.length - 1]
      const layers = top && top.skin === name && top.mode === m.mode ? st.layers : [await firstLayer($, name, m.mode)]
      const art = await drawLayers(layers, w, `Avatar: ${skin.modes[m.mode].label}`)
      return (
        <Box paddingY={1} flexDirection="column" alignItems="center" gap={1}>
          {art ?? still(skin, m.mode)}
          {caption(skin, m.mode, m.tool, busy)}
        </Box>
      )
    }

    // ---- the tuner ----
    const { Button, Select, Input } = elements
    const t: Tune = await read($, tune)
    const baked = await tables($)
    const tunable = Object.keys(baked).sort()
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
    const table = baked[tSkin]
    const preview = table
      ? await drawLayers([{ id: -1, skin: tSkin, mode: tMode, seg: startFrom(null, table.motions[tMode], 0) }], Math.min(w, 420), `Preview: ${tSkin}, ${tMode}`)
      : null

    return (
      <Box flexDirection="column" gap={1} paddingY={1} paddingX={1}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Text weight="semibold" bold>
            Tune the avatar
          </Text>
          <Button key="back" label="Back to avatar" onPress={() => void update($, view, () => 'avatar')} />
        </Box>

        {tSkin && table ? (
          <Box flexDirection="column" gap={1}>
            {select('skin', 'Skin', tunable, tSkin, v => void update($, tune, x => ({ ...x, skin: v })))}
            {select('mode', 'State', MODES, tMode, v => void update($, tune, x => ({ ...x, mode: v as Mode })))}
            <Box flexDirection="column" alignItems="center" gap={1}>
              {preview ?? still(table, tMode)}
              {caption(table, tMode, null, false)}
            </Box>

            <Text weight="semibold">How it moves when {tMode} (changes show at once)</Text>
            {select('motion', 'Motion', [...MOTIONS], table.motions[tMode].name, v => edit(x => setForMode(x, tMode, 'motion', v)))}
            {select('speed', 'Speed', [0.5, 0.75, 1, 1.25, 1.5, 2], String(table.motions[tMode].speed), v => edit(x => setForMode(x, tMode, 'speed', num(v))))}
            {select('amount', 'Amount', [0.5, 0.75, 1, 1.25, 1.5, 2], String(table.motions[tMode].amount), v => edit(x => setForMode(x, tMode, 'amount', num(v))))}
            {select('facing', 'Facing', [-90, -45, -20, 0, 20, 45, 90, 180], String(table.motions[tMode].facing), v => edit(x => setForMode(x, tMode, 'facing', num(v))))}
            {row('Label', <Input key="label" value={pick('label', tMode)} submitLabel="Set" onSubmit={v => edit(x => setForMode(x, tMode, 'label', v))} />)}
            {row('Caption color', <Input key="color" value={pick('color', '#e8ecf2')} placeholder="#rrggbb" submitLabel="Set" onSubmit={v => isHex(v) && edit(x => setForMode(x, tMode, 'color', v.trim()))} />)}

            <Text weight="semibold">Colors (show at once)</Text>
            {row('Ink', <Input key="ink" value={pick('ink', '#e8ecf2')} placeholder="#rrggbb" submitLabel="Set" onSubmit={v => isHex(v) && edit(x => setDefault(x, 'ink', v.trim()))} />)}
            {row('Shadow ink', <Input key="ink2" value={pick('ink2', '#3a414d')} placeholder="#rrggbb" submitLabel="Set" onSubmit={v => isHex(v) && edit(x => setDefault(x, 'ink2', v.trim()))} />)}
            {row('Background', <Input key="bg" value={String(s?.background ?? '#0d0f12')} placeholder="#rrggbb" submitLabel="Set" onSubmit={v => isHex(v) && edit(x => { x.background = v.trim() })} />)}

            <Text weight="semibold">The drawing (needs Apply)</Text>
            {select('zoom', 'Zoom', [0.6, 0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2], pick('zoom', 1), v => edit(x => setDefault(x, 'zoom', num(v))))}
            {select('pitch', 'Tilt', [-60, -40, -25, -15, 0, 15, 25, 40, 60], pick('pitch', 0), v => edit(x => setDefault(x, 'pitch', num(v))))}
            {select('cols', 'Detail', [48, 60, 72, 88], pick('cols', 72), v => edit(x => setDefault(x, 'cols', num(v))))}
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
                await advance($, { before })
                await $.store.set(STORE_SKIN, tSkin)
              }} />
            </Box>
            {t.status ? <Text dimColor>{t.status}</Text> : null}
            <Text dimColor>Motions and colors change as you pick them. The drawing settings are saved too, and Apply re-draws the model with them (a few seconds).</Text>
          </Box>
        ) : (
          <Text dimColor>No baked skins yet.</Text>
        )}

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
