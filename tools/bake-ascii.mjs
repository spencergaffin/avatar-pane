#!/usr/bin/env node
/*
 * Bakes a 3D model into an ASCII avatar skin, using Charlight's own renderer
 * (https://github.com/atomictime01-netizen/charlight, MIT).
 *
 *   node tools/bake-ascii.mjs ascii/<skin>.json [--no-manifest]
 *
 * A skin is ONE sequence: the model drawn at every angle of a full turn (the
 * "turntable", `turntable` frames, 3 degrees apart by default). The avatar's
 * states (idle, thinking, writing, running a tool, done) are not separate
 * animations: they are ways of moving through that one turntable (turning,
 * swaying, bobbing, hopping), worked out by the mod as it runs, so one state
 * can ease into the next from wherever the model is. Motions, colors and
 * labels are read from ascii/<skin>.json while the mod runs and need no bake;
 * only the look of the drawing itself (model, zoom, tilt, light, characters,
 * size) does.
 *
 * Charlight is cloned and installed once into $CHARLIGHT_DIR (default
 * ~/.cache/charlight), served locally, and opened in headless Chromium. Each
 * frame is drawn by Charlight's AsciiRenderer (WebGL, 2x2 samples per
 * character, the site's lighting and exposure), so it matches the site.
 *
 * Writes ascii/<skin>/turntable.txt (frames separated by form feeds) and
 * ascii/<skin>/skin.json, and, unless --no-manifest, the skin picker in
 * .claude-plugin/plugin.json.
 */
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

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
const d = config.defaults ?? {}
const cols = Number(d.cols ?? config.cols ?? 72)
const rows = Math.round(cols / 2)
const count = Number(config.turntable ?? 120)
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
  result = await page.evaluate(
    async ({ s, cols, rows, count, model, shape }) => {
      const { AsciiRenderer } = await import('/src/three/ascii.ts')
      const { loadFiles, makeShape } = await import('/src/three/objects.ts')
      const { DEFAULTS, RAMPS } = await import('/src/state.ts')
      const subject = model
        ? await loadFiles([new File([Uint8Array.from(atob(model.base64), c => c.charCodeAt(0))], model.name)], DEFAULTS.anim.depth)
        : makeShape(shape)
      const r = new AsciiRenderer()
      r.setSubject(subject)
      // One full turn with Charlight's "spin": its exposure is measured once over the whole
      // turn, so every angle is lit and exposed alike and the turntable never flickers.
      const a = {
        ...DEFAULTS.anim, source: model ? 'file' : 'shape', aspect: '1:1', intro: 'none', color: 'one',
        motion: 'spin', turns: 1, duration: 1,
        yaw: s.yaw ?? 0, pitch: s.pitch ?? 0, zoom: s.zoom ?? 1,
        light: s.light ?? -25, lightY: s.lightY ?? 30, contrast: s.contrast ?? 1,
        ramp: s.chars ? 'custom' : (s.ramp ?? 'donut'), chars: s.chars ?? '', edges: !!s.edges,
        clipIndex: s.clip ?? 0, clipSpeed: 0,
      }
      const frames = []
      for (let f = 0; f < count; f++) {
        const g = r.frame(a, f / count, '', [cols, rows])
        const lines = []
        for (let y = 0; y < rows; y++) {
          let line = ''
          for (let x = 0; x < cols; x++) { const cp = g.cp[y * cols + x]; line += cp ? String.fromCodePoint(cp) : ' ' }
          lines.push(line.replace(/\s+$/, ''))
        }
        frames.push(lines.join('\n'))
      }
      return { frames, ramp: a.ramp === 'custom' ? a.chars : RAMPS[a.ramp], note: subject.note ?? null }
    },
    {
      s: d, cols, rows, count, shape: config.shape ?? null,
      model: modelPath ? { name: basename(modelPath), base64: readFileSync(modelPath).toString('base64') } : null,
    },
  )
  if (result.note) console.log('charlight:', result.note)

  // Crop to the box every angle fits in, so the model keeps one size and place as it turns.
  let top = Infinity, bottom = -1, left = Infinity, right = -1
  for (const frame of result.frames) {
    frame.split('\n').forEach((line, y) => {
      const first = line.search(/\S/)
      if (first < 0) return
      top = Math.min(top, y); bottom = Math.max(bottom, y)
      left = Math.min(left, first); right = Math.max(right, line.length)
    })
  }
  if (bottom < 0) { top = 0; bottom = 0; left = 0; right = 1 }
  const frames = result.frames.map(frame =>
    frame.split('\n').slice(top, bottom + 1).map(line => line.slice(left).replace(/\s+$/, '')).join('\n'))

  const dir = join(root, 'ascii', name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'turntable.txt'), frames.join('\f'))
  writeFileSync(join(dir, 'skin.json'), JSON.stringify({
    background: config.background ?? '#0d0f12',
    turntable: { file: `ascii/${name}/turntable.txt`, count, cols: right - left, rows: bottom - top + 1 },
    // characters faint to heavy
    ramp: result.ramp,
    first: frames[0],
  }))
  console.log(`${name}: a turntable of ${count} frames, ${right - left}x${bottom - top + 1} characters`)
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
