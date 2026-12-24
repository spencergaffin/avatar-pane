/*
 * Makes characters of the pictures of Eris that tools/eris renders, 116 columns by 47 rows.
 *
 *   node tools/bake-eris.mjs '<list>'    a list of [name, picture, gain, bend, smoke], as JSON: writes [name, characters] for each
 *   node tools/bake-eris.mjs <film> ascii/eris    the film that tools/eris/reel.py made (<film>.f32 and <film>.json, and <film>-48), as the avatar
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const SIGNS = Object.entries({ " ": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ".": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 39, 0, 0, 0, 0], "'": [0, 9, 0, 0, 43, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0], ",": [0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 42, 0, 5, 15, 0], ":": [0, 0, 0, 0, 25, 0, 0, 13, 0, 0, 38, 0, 0, 0, 0], ";": [0, 0, 0, 0, 25, 0, 0, 13, 0, 0, 43, 0, 1, 19, 0], "\"": [5, 9, 5, 23, 40, 23, 1, 1, 1, 0, 0, 0, 0, 0, 0], "^": [0, 8, 0, 15, 47, 15, 16, 2, 16, 0, 0, 0, 0, 0, 0], "!": [0, 7, 0, 0, 47, 0, 0, 39, 0, 0, 26, 0, 0, 0, 0], "+": [0, 0, 0, 0, 22, 0, 23, 59, 23, 0, 19, 0, 0, 0, 0], "*": [0, 4, 0, 11, 50, 11, 13, 34, 13, 4, 2, 4, 0, 0, 0], "x": [0, 0, 0, 20, 3, 20, 7, 71, 7, 30, 21, 30, 0, 0, 0], "o": [0, 0, 0, 12, 33, 12, 47, 0, 47, 31, 33, 30, 0, 0, 0], "#": [0, 4, 4, 17, 45, 44, 43, 48, 37, 27, 26, 1, 0, 0, 0], "%": [5, 1, 3, 46, 40, 19, 23, 52, 32, 18, 28, 39, 0, 0, 0], "$": [1, 17, 1, 36, 47, 23, 15, 53, 30, 27, 51, 33, 0, 8, 0], "@": [1, 12, 2, 36, 30, 45, 45, 37, 47, 43, 30, 30, 10, 28, 10] }).map(([ch, parts]) => { const all = parts.reduce((n, x) => n + x, 0) / 1500; return { ch, all, off: parts.map(x => x / 100 - all) } })
const FULL = SIGNS.reduce((n, x) => Math.max(n, x.all), 0)
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export function letters(shade, cols = 116, rows = 47) { const SX = 3, SY = 5, w = cols * SX
  const cell = new Float32Array(cols * rows), parts = new Float32Array(cols * rows * 15)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let n = 0; for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) { const v = Math.min(1, shade[(r * SY + j) * w + c * SX + i]); parts[(r * cols + c) * 15 + j * 3 + i] = v; n += v } cell[r * cols + c] = n / 15 }
  const lines = []
  for (let r = 0; r < rows; r++) {
    let line = ''
    for (let c = 0; c < cols; c++) {
      const v = cell[r * cols + c]
      if (v < 0.11) { line += ' '; continue }
      // a little more of what tells it from what is round it, or thin dark lines are lost
      let sum = 0, all = 0
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = c + a, y = r + b; if (x < 0 || y < 0 || x >= cols || y >= rows) continue; const q = cell[y * cols + x]; if (q > 0.012) { sum += q; all++ } }
      const g = clamp(v + 0.45 * (v - sum / all), 0.07, 1) * FULL, k = (r * cols + c) * 15
      let best = '.', least = 1e9
      for (const S of SIGNS) {
        let d = 60 * (S.all - g) ** 2
        for (let i = 0; i < 15; i++) { const x = (parts[k + i] - v) * 0.5; d -= 0.035 * x * S.off[i] }
        if (d < least) { least = d; best = S.ch }
      }
      line += best
    }
    lines.push(line.replace(/ +$/, ''))
  }
  return lines.join('\n')
}
// ---- the film of her at rest, and what the mod has to know of it ----
if (process.argv[3]) {
  const [film, dir] = process.argv.slice(2)
  const read = (path, C, R) => {
    const n = C * 3 * R * 5, all = readFileSync(`${path}.f32`), film = new Float32Array(all.buffer.slice(all.byteOffset, all.byteOffset + all.length))
    const drawn = Array.from({ length: film.length / n }, (_, i) => letters(film.subarray(i * n, i * n + n), C, R))
    // the first frame to the full size of the grid, so that it is placed by that
    return JSON.parse(readFileSync(`${path}.json`, 'utf8')).map((i, k) => (k ? drawn[i] : drawn[i].split('\n').map((l, r) => (r === R - 1 ? l.padEnd(C) : l)).join('\n')))
  }
  const small = read(`${film}-48`, 48, 20), FPS = 30, LABELS = { idle: 'Idle', thinking: 'Thinking', talking: 'Writing', tool: 'Running', done: 'Done' }
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'idle-116.txt'), read(film, 116, 47).join('\f'))
  writeFileSync(join(dir, 'idle-48.txt'), small.join('\f'))
  // (only at rest has she a picture so far: in the others that plays on)
  writeFileSync(join(dir, 'skin.json'), JSON.stringify({ background: '#04110b', draw: 116, modes: Object.fromEntries(Object.entries(LABELS).map(([name, label]) => [name, {
    color: '#bdf7c8', label, ramp: ".',:;!+*xo#%$@", msPerFrame: 1000 / FPS, ...(name === 'idle' ? {} : { as: 'idle' }), frames: [small[0]], stream: { dir: 'ascii/eris', sizes: [['48', 48]], count: small.length },
  }])) }))
  process.exit(0)
}
const out = []
for (const [name, file, gain = 1, bend = 1, puffs = 0] of JSON.parse(process.argv[2])) {
  const C = +(process.env.C || 116), R = +(process.env.R || 47), b = execFileSync('python3', ['-c', `
import sys, numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('L'), np.float32) / 255; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4) # light as it is
a = np.clip(a * ${gain}, 0, 1.2) ** ${bend}
from PIL import ImageFilter
def blur(z, sx, sy):
    k = lambda s: (lambda t: t / t.sum())(np.exp(-(np.arange(-int(3*s), int(3*s)+1) / s) ** 2 / 2)); z = np.apply_along_axis(lambda r: np.convolve(np.pad(r, len(k(sx))//2, 'edge'), k(sx), 'valid'), 1, z); return np.apply_along_axis(lambda r: np.convolve(np.pad(r, len(k(sy))//2, 'edge'), k(sy), 'valid'), 0, z)
a = np.asarray(Image.fromarray(a.astype(np.float32)).resize((${C * 3}, ${R * 5}), Image.BOX), np.float32); q = ${C} / 120
if ${puffs ? 1 : 0}:
    sys.path.insert(0, '${import.meta.dirname}/eris'); import smoke; a = smoke.hem(a, 2.0, [0, smoke.PUFFS, smoke.ASIDE][${puffs}])
b = blur(a, 6 * q, 5 * q); s = lambda x, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
soft = blur(a, 1.5, 2.2); a = soft + (a - soft) * s(b, .06, .22) # what is dim is drawn soft, not as scattered dots
a = np.clip(a + ${process.env.U || 0.7} * (a - b) * s(b, .12, .35), 0, 1).astype(np.float32); sys.stdout.buffer.write(a.tobytes())`, file])
  const v = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); out.push([name, letters(v.map(x => clamp(x)), C, R)])
}
console.log(JSON.stringify(out))
