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
import { murmuration } from './bake-flock.mjs'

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
// a state with this motion is no pose of the model: the flock's own murmuration, as the black hole writes in (24 s of it)
const flies = s => s.motion === 'murmuration'
const GRID = [72, 30], SMALL = [48, 20], RAMP = '.,-~:;=!*#$@'
const flight = (s, [cols, rows], seconds, birds) => {
  const m = murmuration({ seed: s.seed ?? 34, pace: s.pace ?? 1.1, open: s.open ?? 0.9, seconds, birds, fps: 30, cols, rows })
  // the first frame to the full size of the grid, so that it is placed by that
  return Array.from({ length: m.N }, (_, f) => (f ? m.frame(f) : m.frame(0).split('\n').map((l, r) => (r === rows - 1 ? l.padEnd(cols) : l)).join('\n')))
}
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
  const all = MODES.map(mode => {
    const s = { ...(config.defaults ?? {}), ...(config.modes?.[mode] ?? {}) }
    const rate = s.fps ?? fps
    return { mode, s, rate, count: Math.max(1, Math.round((s.loop ?? 4) * rate)) }
  })
  const jobs = all.filter(({ s }) => !flies(s))
  result = await page.evaluate(
    async ({ jobs, sizes, model, shape, symmetric }) => {
      const { AsciiRenderer } = await import('/src/three/ascii.ts')
      const { loadFiles, makeShape } = await import('/src/three/objects.ts')
      const { DEFAULTS, RAMPS } = await import('/src/state.ts')
      const subject = model
        ? await loadFiles([new File([Uint8Array.from(atob(model.base64), c => c.charCodeAt(0))], model.name)], DEFAULTS.anim.depth)
        : makeShape(shape)
      const r = new AsciiRenderer()
      r.setSubject(subject)

      // ---- motions: Charlight's own, plus "flip" and "twist", and any number of turns ----
      // Charlight's renderer places the model with its own motion table; we place it ourselves
      // (same formulas for its motions) so we can add new ones. The camera framing still follows
      // Charlight's rules for a motion of the same kind.
      const TAU = Math.PI * 2
      // the twist's height (0 the ring's bottom, 1 its top) at each ninth of a pass
      const TWIST_PACE = [-0.550, -0.106, 0.063, 0.171, 0.243, 0.302, 0.353, 0.403, 0.452, 0.503, 0.558, 0.623, 0.700, 0.796, 0.918, 1.134, 1.550]
      /** A smooth path through evenly spaced knots, never turning back (monotone cubic). */
      const pace = (knots, t) => {
        const n = knots.length - 1
        const i = Math.min(n - 1, Math.floor(t * n))
        const u = t * n - i
        const d = j => knots[j + 1] - knots[j]
        const m = j => (j <= 0 ? d(0) : j >= n ? d(n - 1) : d(j - 1) * d(j) <= 0 ? 0 : (2 * d(j - 1) * d(j)) / (d(j - 1) + d(j)))
        const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2
        return h00 * knots[i] + h10 * m(i) + h01 * knots[i + 1] + h11 * m(i + 1)
      }
      // ---- the dance: a ring winds itself into an endless eight, spins like a top, and unwinds ----
      // The bottom starts to turn and the top follows, later, until it is half a turn behind: the
      // ring has crossed itself. Then both turn alike, leaning a little like a top, for as many
      // turns as the dance is given (see hooks/dance.ts). Last the bottom slows and the top catches
      // up, and it glides through the ring into the next. Everything always turns one way; played
      // backwards it is the same dance the other way round. Three clips: winding up, spinning (half
      // a turn for a shape that then looks the same, else a whole one), unwinding.
      const DANCE = (() => {
        const unit = symmetric ? Math.PI : TAU
        const lag = 2.2 // how far the bottom turns before the top is half a turn behind it, past that half turn
        const up = Math.PI + lag
        const down = Math.ceil((up + Math.PI + 0.6) / unit) * unit - up // the whole of it ends on the pose it began with
        const soft = u => u * u * (3 - 2 * u)
        // each clip as a path, u from 0 to 1: how far the bottom has turned, and how far the top is behind
        const path = [
          u => ({ bottom: up * u, wound: soft(Math.min(1, u * 1.12)) }),
          u => ({ bottom: up + unit * u, wound: 1 }),
          u => ({ bottom: up + down * u, wound: 1 - soft(Math.max(0, (u - 0.04) / 0.96)) }),
        ]
        return { path, frames: null }
      })()
      const poseOfDance = ({ bottom, wound }) => {
        const k = wound * wound * (3 - 2 * wound)
        return { rx: -0.2 * k, ry: 0, rz: 0, y: 0, s: 1, twist: { bottom, top: bottom - Math.PI * wound, point: k } }
      }
      const pose = (motion, phase, turns, frame) => {
        if (motion === 'dance') return poseOfDance(DANCE.frames[frame])
        const a = phase * turns * TAU
        const p = { rx: 0, ry: 0, rz: 0, y: 0, s: 1, twist: null }
        switch (motion) {
          case 'spin': p.ry = a; break
          case 'tumble': p.rx = a * 2; p.rz = a; break
          case 'swing': p.ry = Math.sin(a) * 0.8; break
          case 'bounce': p.ry = a; p.y = Math.abs(Math.sin(a)) * 0.45 - 0.22; break
          case 'float': p.ry = Math.sin(a) * 0.35; p.rx = Math.cos(a) * 0.18; p.y = Math.sin(a) * 0.08; break
          // float's turn, nod and bob, rocked back and forth along one path: the way back
          // retraces the way out, so half the frames are reused and it can play at a higher fps
          case 'drift': p.ry = Math.sin(a) * 0.35; p.rx = Math.cos(a * 2) * 0.15; p.y = Math.sin(a) * 0.08; break
          case 'pulse': p.ry = a; p.s = 1 + Math.sin(a * 2) * 0.08; break
          // end over end, with a small hop while it's edge-on
          case 'flip': p.rx = a; p.y = Math.abs(Math.sin(a)) * 0.12; break
          // a twist that travels up through the ring, always turning the same way: it comes in
          // at the bottom, where the ring meets the axis it turns about (a twist there shows
          // nothing), rises through the middle as a figure 8 with its crossing where the twist
          // is, and goes out at the top, leaving the ring turned half a turn: a ring again, so
          // the next comes in from the bottom without a break. Every part of the ring keeps
          // turning one way, pass after pass, and nothing is ever played backwards or held.
          // A shape that looks the same turned half a turn (a donut) loops after one pass; any
          // other needs two. Where the twist is at each moment (TWIST_PACE) was measured so
          // that every frame changes the picture by about as much as the last: no stretch of
          // the loop is slower than another. It tips back a little to show the crossing.
          case 'twist': {
            const cycles = turns * (symmetric ? 1 : 2)
            const k = Math.floor(phase * cycles)
            const w = 1.1 // how much of the ring's height the twist spans
            const c = pace(TWIST_PACE, (phase * cycles) % 1)
            p.twist = { c, w, base: -(k + 1) * Math.PI }
            const reach = 0.5 + w / 2 // from wholly below the ring to wholly above it
            p.rx = -0.25 * Math.sin((Math.PI / 2) * Math.max(0, 1 - Math.abs(c - 0.5) / reach))
            break
          }
        }
        return p
      }
      const FRAMING = { flip: 'tumble', twist: 'swing', dance: 'swing', drift: 'float' }
      const HALF_TURN = new Set(['spin', 'flip', 'tumble', 'bounce', 'pulse'])
      // motions that come back the way they went (a pose at a quarter turn past the middle
      // is the pose a quarter turn before it): frame f is frame count/2 - f
      const RETRACE = new Set(['swing', 'drift'])

      // ---- the twist: each height of the shape turned about the vertical axis, by an angle
      // going from the bottom's to the top's: half a turn apart, a ring crosses itself (an 8) ----
      const meshes = []
      subject.object.traverse(o => { if (o.isMesh && o.geometry?.attributes?.position) meshes.push(o) })
      const kept = meshes.map(m => ({ pos: m.geometry.attributes.position.array.slice(), nor: m.geometry.attributes.normal?.array.slice() }))
      let twisted = 'none'
      const deform = tw => {
        const key = tw ? JSON.stringify(tw) : 'none'
        if (key === twisted) return
        twisted = key
        // the angle each height (0 the bottom, 1 the top) is turned by: half a turn more above
        // the twist than below it, in a smooth step as wide as the twist
        const step = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
        const turn = !tw ? () => 0 : tw.bottom !== undefined ? s => tw.bottom + (tw.top - tw.bottom) * step(s) : s => tw.base + Math.PI * step((s - tw.c) / tw.w + 0.5)
        // the ends drawn in: narrower toward the top, to a slight point, and just a touch toward the bottom, which stays round
        const point = tw?.point ?? 0
        const narrow = s => { const e = Math.max(0, Math.abs(2 * s - 1) - 0.42) / 0.58; return 1 - (s < 0.5 ? 0.14 : 0.4) * point * e * e * (3 - 2 * e) }
        meshes.forEach((m, k) => {
          const g = m.geometry
          const pos = g.attributes.position.array, nor = g.attributes.normal?.array
          m.frustumCulled = false
          const tp = g.type === 'TorusGeometry' ? g.parameters : null
          if (tp) {
            // A torus as a function of (u around the ring, v around the tube), its tube kept
            // round, the donut's own: each point turned about the vertical axis by an angle
            // that goes from the bottom's to the top's with height.
            const R = tp.radius, rr = tp.tube, NU = tp.tubularSegments, NV = tp.radialSegments, arc = tp.arc
            const P = (u, v) => {
              const q = R + rr * Math.cos(v)
              const x0 = q * Math.cos(u), y0 = q * Math.sin(u), z0 = rr * Math.sin(v)
              const al = turn((Math.sin(u) + 1) / 2)
              const n = narrow((y0 / (R + rr) + 1) / 2)
              return [(x0 * Math.cos(al) + z0 * Math.sin(al)) * n, y0, (-x0 * Math.sin(al) + z0 * Math.cos(al)) * n]
            }
            const e = 1e-4
            for (let j = 0, idx = 0; j <= NV; j++) for (let i = 0; i <= NU; i++, idx++) {
              const u = (i / NU) * arc, v = (j / NV) * TAU
              const c = P(u, v), pu = P(u + e, v), pv = P(u, v + e)
              const du = [pu[0] - c[0], pu[1] - c[1], pu[2] - c[2]], dv = [pv[0] - c[0], pv[1] - c[1], pv[2] - c[2]]
              const n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]
              const l = Math.hypot(n[0], n[1], n[2]) || 1
              pos.set(c, idx * 3)
              if (nor) nor.set([n[0] / l, n[1] / l, n[2] / l], idx * 3)
            }
          } else {
            // any other model: each height turned about the vertical axis the same way
            const src = kept[k].pos
            let lo = Infinity, hi = -Infinity
            for (let i = 1; i < src.length; i += 3) { lo = Math.min(lo, src[i]); hi = Math.max(hi, src[i]) }
            for (let i = 0; i < src.length; i += 3) {
              const h = (src[i + 1] - lo) / (hi - lo || 1)
              const al = turn(h), n = narrow(h)
              pos[i] = (src[i] * Math.cos(al) + src[i + 2] * Math.sin(al)) * n
              pos[i + 1] = src[i + 1]
              pos[i + 2] = (-src[i] * Math.sin(al) + src[i + 2] * Math.cos(al)) * n
            }
            if (!tw && nor && kept[k].nor) nor.set(kept[k].nor)
            else g.computeVertexNormals()
          }
          g.attributes.position.needsUpdate = true
          if (g.attributes.normal) g.attributes.normal.needsUpdate = true
        })
      }

      let current = { motion: 'spin', turns: 1 }
      const place = r.place.bind(r)
      r.place = (a, phase) => {
        place({ ...a, motion: 'still' }, phase) // the camera rig, light and the model's own animation
        const p = pose(current.motion, phase, current.turns, current.frame)
        r.spin.rotation.set(p.rx, p.ry, p.rz)
        r.spin.position.y = p.y
        r.spin.scale.setScalar(p.s)
        deform(p.twist)
      }
      const anim = (s, motion) => ({
        ...DEFAULTS.anim, source: model ? 'file' : 'shape', aspect: '1:1', intro: 'none', color: 'one',
        motion: FRAMING[motion] ?? motion, turns: 1, duration: s.loop ?? 4,
        yaw: s.yaw ?? 0, pitch: s.pitch ?? 0, zoom: s.zoom ?? 1,
        light: s.light ?? -25, lightY: s.lightY ?? 30, contrast: s.contrast ?? 1,
        ramp: s.chars ? 'custom' : (s.ramp ?? 'donut'), chars: s.chars ?? '', edges: !!s.edges,
        clipIndex: s.clip ?? 0, clipSpeed: s.clipSpeed ?? 1,
      })
      // One exposure for the whole skin, measured over a full turn, so no state is brighter
      // or darker than another and a change of state never flickers.
      r.frame(anim(jobs[0].s, 'spin'), 0, '', [48, 24])
      r.expose = () => {}

      const out = {}
      const ramps = {}
      // The dance's pace is measured, not guessed: along each clip, how much the picture changes,
      // and then frames set so that it changes slowly through the ring (but never stands still),
      // more as it winds up, and most, and evenly, as it spins.
      const paceDance = s => {
        const a = anim(s, 'dance')
        const shade = new Map([...RAMPS.donut].map((ch, i) => [ch.codePointAt(0), i]))
        const look = q => { DANCE.frames = [q]; current = { motion: 'dance', turns: 1, frame: 0 }; const g = r.frame(a, 0, '', [48, 24]); return Array.from(g.cp, c => (c ? (shade.get(c) ?? 6) : 0)) }
        const ring = s.ringPace ?? 0.11, top = s.topPace ?? 0.28 // shades a character changes by in a frame, on average
        const out = []
        const counts = DANCE.path.map((path, clip) => {
          const N = clip === 1 ? 60 : 160
          const run = [0]
          let was = look(path(0))
          for (let i = 1; i <= N; i++) { const now = look(path(i / N)); let d = 0; for (let k = 0; k < now.length; k++) d += Math.abs(now[k] - was[k]); run.push(run[i - 1] + d / now.length); was = now }
          const whole = run[N]
          // how fast it goes, by how much of the clip's change is behind it
          const soft = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
          const pace = x => ring + (top - ring) * (clip === 1 ? 1 : soft((clip === 0 ? x : whole - x) / (whole * (clip === 0 ? 0.5 : 0.62))))
          let t = 0
          const time = [0]
          const M = 2000
          for (let i = 1; i <= M; i++) time.push(time[i - 1] + whole / M / pace(((i - 0.5) / M) * whole))
          t = time[M]
          const n = Math.max(2, Math.round(t))
          for (let f = 0; f < n; f++) {
            const want = (f / n) * t
            let i = 0
            while (i < M && time[i + 1] < want) i++
            const x = ((i + (want - time[i]) / (time[i + 1] - time[i])) / M) * whole
            let k = 0
            while (k < N - 1 && run[k + 1] < x) k++
            out.push(path((k + (run[k + 1] > run[k] ? (x - run[k]) / (run[k + 1] - run[k]) : 0)) / N))
          }
          return n
        })
        DANCE.frames = out
        return counts
      }
      const clips = {}
      for (const job of jobs) {
        const { mode, s } = job
        if (s.motion === 'dance') { clips[mode] = paceDance(s); job.count = DANCE.frames.length }
        const count = job.count
        current = { motion: s.motion ?? 'spin', turns: Math.max(1, Math.round(s.turns ?? 1)), frame: 0 }
        const a = anim(s, current.motion)
        out[mode] = {}
        ramps[mode] = a.ramp === 'custom' ? a.chars : RAMPS[a.ramp]
        for (const [cols, rows] of sizes) {
          const frames = []
          // A shape that looks the same after half a turn (a donut) repeats itself halfway
          // through a spin, flip, tumble, bounce or pulse: draw the first half and reuse it, so
          // the player can store each frame once and fit more detail.
          const half = symmetric && HALF_TURN.has(current.motion) && current.turns === 1 && count % 2 === 0 ? count / 2 : count
          const retrace = RETRACE.has(current.motion) && current.turns === 1 && count % 2 === 0
          for (let f = 0; f < count; f++) {
            if (f >= half) { frames.push(frames[f - half]); continue }
            const back = (count * 3 / 2 - f) % count
            if (retrace && back < f) { frames.push(frames[back]); continue }
            current.frame = f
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
      return { out, ramps, symmetric, dances: clips, note: subject.note ?? null, clips: subject.clips?.length ?? 0 }
    },
    {
      jobs, sizes, shape: config.shape ?? null,
      // shapes that look the same turned half a turn about their up and side axes
      symmetric: config.symmetric ?? ['donut', 'sphere'].includes(config.shape),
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
  for (const { mode, s, rate } of all) {
    if (flies(s)) {
      // whole where a loop may take several drawings (`draw`), short and small where it must fit in one
      const small = flight(s, SMALL, 4, 1500)
      writeFileSync(join(dir, `${mode}-${SMALL[0]}.txt`), small.join('\f'))
      if (config.draw && config.draw !== SMALL[0]) writeFileSync(join(dir, `${mode}-${config.draw}.txt`), flight(s, GRID, s.loop ?? 24, 3400).join('\f'))
      modes[mode] = {
        color: s.color ?? '#e8ecf2', ramp: RAMP, ink: s.ink ?? '#e8ecf2', ink2: s.ink2 ?? '#3a414d',
        label: s.label ?? mode[0].toUpperCase() + mode.slice(1), msPerFrame: 1000 / 30, anywhere: true, frames: [small[0]],
        stream: { dir: `ascii/${name}`, sizes: [[SMALL[0], SMALL[0]]], count: small.length },
      }
      console.log(`${name}/${mode}: murmuration, ${s.loop ?? 24} s at 30 fps`)
      continue
    }
    const count = result.out[mode][sizes[0][0]].length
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
      // a dance: how many frames wind it up, spin it (see DANCE), and unwind it (see hooks/dance.ts)
      ...(result.dances[mode] ? { dance: { clips: result.dances[mode], round: result.symmetric ? 2 : 1 } } : {}),
    }
    console.log(`${name}/${mode}: ${s.motion ?? 'spin'}, ${count} frames at ${rate} fps, sizes ${sizes.map(([c, r]) => `${c}x${r}`).join(' ')}`)
  }
  // the skin's settings, read by the mod when it runs (no reload needed); draw: which size to draw it at, where one drawing need not hold a whole loop
  writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: config.background ?? '#0d0f12', ...(config.draw ? { draw: config.draw } : {}), modes }))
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
