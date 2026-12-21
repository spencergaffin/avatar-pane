#!/usr/bin/env node
/*
 * Bakes a 3D model into an ASCII-animation avatar skin, using Charlight's own
 * renderer (https://github.com/atomictime01-netizen/charlight, MIT).
 *
 *   node tools/bake-ascii.mjs ascii/<skin>.json
 *
 * Charlight is cloned and installed once into $CHARLIGHT_DIR (default
 * ~/.cache/charlight), served locally, and opened in headless Chromium. Each
 * frame is drawn by Charlight's AsciiRenderer (WebGL, 2x2 samples per
 * character, the site's lighting and exposure), so it matches the site.
 *
 * Writes ascii/<skin>/<mode>-<cols>.txt (frames separated by form feeds),
 * ascii/<skin>/skin.json (colors, labels, timing, read by the mod as it
 * runs) and, unless --no-manifest, the skin picker in .claude-plugin/plugin.json.
 */
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

const MODES = ['idle', 'thinking', 'talking', 'tool', 'done']
const root = resolve(dirname(new URL(import.meta.url).pathname), '..')
const require = createRequire(import.meta.url)

const configArg = process.argv.slice(2).find(a => !a.startsWith('--'))
const configPath = resolve(configArg ?? '')
if (!configArg) {
  console.error('usage: node tools/bake-ascii.mjs ascii/<skin>.json')
  process.exit(1)
}
const config = JSON.parse(readFileSync(configPath, 'utf8'))
const name = config.name ?? basename(configPath, '.json')
if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error(`skin name "${name}": use lowercase letters, digits and -`)
const fps = config.fps ?? 30
const sizes = config.sizes ?? [[36, 18], [48, 24], [60, 30], [72, 36], [88, 44], [104, 52], [120, 60]]
const modelPath = config.model ? resolve(dirname(configPath), config.model) : null
if (!modelPath && !config.shape) throw new Error('set "model" (a file next to the JSON) or "shape" (a Charlight shape)')

// ---- Charlight, served locally ----
const CL = process.env.CHARLIGHT_DIR ?? join(homedir(), '.cache/charlight')
const PORT = Number(process.env.CHARLIGHT_PORT ?? 5199)
if (!existsSync(join(CL, '.git'))) {
  execFileSync('git', ['clone', '--depth', '1', 'https://github.com/atomictime01-netizen/charlight', CL], { stdio: 'inherit' })
}
if (!existsSync(join(CL, 'node_modules'))) {
  execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: CL, stdio: 'inherit' })
}
const up = async () => fetch(`http://localhost:${PORT}/`).then(r => r.ok, () => false)
let server = null
if (!(await up())) {
  server = spawn(process.execPath, [join(CL, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: CL, stdio: 'ignore' })
  for (let i = 0; i < 120 && !(await up()); i++) await new Promise(r => setTimeout(r, 250))
}

const { chromium } = require('playwright')
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let result
try {
  const page = await browser.newPage()
  page.on('console', m => { if (m.type() === 'error') console.error('[charlight]', m.text()) })
  await page.goto(`http://localhost:${PORT}/embed.html`).catch(() => page.goto(`http://localhost:${PORT}/`))
  const jobs = MODES.map(mode => {
    const s = { ...(config.defaults ?? {}), ...(config.modes?.[mode] ?? {}) }
    const rate = s.fps ?? fps
    return { mode, s, rate, count: Math.max(1, Math.round((s.loop ?? 4) * rate)) }
  })
  result = await page.evaluate(
    async ({ jobs, sizes, model, shape }) => {
      const { AsciiRenderer } = await import('/src/three/ascii.ts')
      const { loadFiles, makeShape } = await import('/src/three/objects.ts')
      const { DEFAULTS, RAMPS } = await import('/src/state.ts')
      const subject = model
        ? await loadFiles([new File([Uint8Array.from(atob(model.base64), c => c.charCodeAt(0))], model.name)], DEFAULTS.anim.depth)
        : makeShape(shape)
      const r = new AsciiRenderer()
      r.setSubject(subject)
      const out = {}
      const ramps = {}
      for (const { mode, s, count } of jobs) {
        const a = {
          ...DEFAULTS.anim, source: model ? 'file' : 'shape', aspect: '1:1', intro: 'none', color: 'one',
          motion: s.motion ?? 'spin', turns: s.turns ?? 1, duration: s.loop ?? 4,
          yaw: s.yaw ?? 0, pitch: s.pitch ?? 0, zoom: s.zoom ?? 1,
          light: s.light ?? -25, lightY: s.lightY ?? 30, contrast: s.contrast ?? 1,
          ramp: s.chars ? 'custom' : (s.ramp ?? 'donut'), chars: s.chars ?? '', edges: !!s.edges,
          clipIndex: s.clip ?? 0, clipSpeed: s.clipSpeed ?? 1,
        }
        out[mode] = {}
        ramps[mode] = a.ramp === 'custom' ? a.chars : RAMPS[a.ramp]
        for (const [cols, rows] of sizes) {
          const frames = []
          for (let f = 0; f < count; f++) {
            const g = r.frame(a, (f / count) * a.duration, '', [cols, rows])
            const lines = []
            for (let y = 0; y < rows; y++) {
              let line = ''
              for (let x = 0; x < cols; x++) { const cp = g.cp[y * cols + x]; line += cp ? String.fromCodePoint(cp) : ' ' }
              lines.push(line.replace(/\s+$/, ''))
            }
            frames.push(lines.join('\n'))
          }
          out[mode][cols] = frames
        }
      }
      return { out, ramps, note: subject.note ?? null, clips: subject.clips?.length ?? 0 }
    },
    {
      jobs, sizes, shape: config.shape ?? null,
      model: modelPath ? { name: basename(modelPath), base64: readFileSync(modelPath).toString('base64') } : null,
    },
  )
  if (result.note) console.log('charlight:', result.note)
  console.log(`model has ${result.clips} animation clip(s)`)

  // ---- write the skin ----
  const dir = join(root, 'ascii', name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  // Crop each size to the box every frame of every mode fits in, so the
  // avatar keeps one size and position as it changes mode.
  const cropped = {}
  const widths = {}
  for (const [cols] of sizes) {
    let top = Infinity, bottom = -1, left = Infinity, right = -1
    for (const { mode } of jobs) for (const frame of result.out[mode][cols]) {
      frame.split('\n').forEach((line, y) => {
        const first = line.search(/\S/)
        if (first < 0) return
        top = Math.min(top, y); bottom = Math.max(bottom, y)
        left = Math.min(left, first); right = Math.max(right, line.length)
      })
    }
    if (bottom < 0) { top = 0; bottom = 0; left = 0; right = 1 }
    widths[cols] = right - left
    for (const { mode } of jobs) {
      cropped[mode] ??= {}
      cropped[mode][cols] = result.out[mode][cols].map(frame =>
        frame.split('\n').slice(top, bottom + 1).map(line => line.slice(left).replace(/\s+$/, '')).join('\n'))
    }
  }
  const modes = {}
  for (const { mode, s, rate, count } of jobs) {
    for (const [cols] of sizes) writeFileSync(join(dir, `${mode}-${cols}.txt`), cropped[mode][cols].join('\f'))
    modes[mode] = {
      color: s.color ?? '#e8ecf2',
      // characters faint to heavy, and the inks they are drawn in
      ramp: result.ramps[mode],
      ink: s.ink ?? '#e8ecf2',
      ink2: s.ink2 ?? '#3a414d',
      label: s.label ?? mode[0].toUpperCase() + mode.slice(1),
      msPerFrame: 1000 / rate, // exact: a rounded value drifts against the player's 60 Hz clock and skips frames
      frames: [cropped[mode][sizes[0][0]][0]],
      // each size: the name of its files, and how wide it is once cropped
      stream: { dir: `ascii/${name}`, sizes: sizes.map(([c]) => [c, widths[c]]), count },
    }
    console.log(`${name}/${mode}: ${s.motion ?? 'spin'}, ${count} frames at ${rate} fps, sizes ${sizes.map(([c, r]) => `${c}x${r}`).join(' ')}`)
  }
  // the skin's settings, read by the mod when it runs (no reload needed)
  writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: config.background ?? '#0d0f12', modes }))
} finally {
  await browser.close()
  server?.kill()
}

// ---- the config menu's skin picker (skipped when the mod's tuner runs this) ----
if (!process.argv.includes('--no-manifest')) {
  const baked = readdirSync(join(root, 'ascii'), { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(join(root, 'ascii', d.name, 'skin.json'))).map(d => d.name).sort()
  const manifestPath = join(root, '.claude-plugin/plugin.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  manifest.userConfig.skin.options = [...new Set([...manifest.userConfig.skin.options, ...baked])]
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
}
console.log(`done: /avatar ${name}`)
