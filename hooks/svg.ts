// Builds one self-playing SVG from a loop of ASCII frames. The app draws it in
// a sandboxed frame where CSS animation runs, so the loop plays locally at its
// own frame rate: no round trip to the session per frame, which matters in a
// cloud session, where every round trip crosses the network.

export const SVG_LIMIT = 130_000 // an Svg's source is capped at 131,072 characters

export type SvgLook = {
  background: string
  /** The characters' ink (middle and faint are kept for older callers; one ink is drawn). */
  ink: string
  mid: string
  faint: string
  /** Characters faint to heavy, for shading; null draws every character in `ink`. */
  ramp: string | null
  /** Glow strength, as Charlight's (0.25 is its default); 0 for none. */
  glow: number
  /** Fade in over this many ms when the drawing loads (0 or absent: no fade). */
  fade?: number
}

const CHAR_W = 6 // font-size 10, every font held to 0.6em per character (font-size-adjust below)
const LINE_H = 12 // 1.2em: cells twice as tall as wide, as the frames are baked
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Twice the column every row of these frames is centered on: the average
 * middle of their rows, so that little padding is needed to center them.
 */
function centerOf(frames: string[]): number {
  let sum = 0
  let n = 0
  for (const f of frames) {
    for (const l of f.split('\n')) {
      const s = l.search(/\S/)
      if (s < 0) continue
      sum += s + l.trimEnd().length
      n++
    }
  }
  return n ? Math.round(sum / n) : 0
}

/**
 * One line of a frame as SVG text, padded with spaces to be even about the
 * shared center column `c2 / 2`, which the viewBox puts at x = 0. Every row is placed by its middle at that one point (text-anchor), so
 * a row needs no x of its own, and a font wider or narrower than the grid
 * only stretches the whole drawing evenly: no row sticks out past another.
 */
function textLine(l: string, c2: number, y: number): string {
  const s = l.search(/\S/)
  if (s < 0) return ''
  const e = l.trimEnd().length
  const left = s - Math.min(s, c2 - e)
  const right = Math.max(e, c2 - s) - e
  return `<text y="${y}">${' '.repeat(left)}${esc(l.slice(s, e))}${' '.repeat(right)}</text>`
}

/**
 * The SVG for `frames` played in a loop, each shown `ms` milliseconds.
 *
 * A film strip: every frame stacked in one column, and one CSS animation that
 * slides the column up a frame at a time (`steps`). A single animation cannot
 * drift against itself, so no frame is ever skipped, doubled or left blank.
 * Each distinct frame is written once (a swing or a symmetric spin repeats
 * frames) and placed in the strip with <use>, so more detail fits the cap.
 *
 * The drawing is scaled to fit whatever box the app gives it, centered, on
 * the background color; anything outside the current frame is clipped.
 */
export function buildSvg(frames: string[], ms: number, look: SvgLook): string {
  const rows = frames.reduce((n, f) => Math.max(n, f.split('\n').length), 1)
  const cols = frames.reduce((n, f) => Math.max(n, ...f.split('\n').map(l => l.length)), 1)
  const pad = 6
  const w = cols * CHAR_W + pad * 2
  const h = rows * LINE_H + pad * 2
  const count = frames.length
  const c2 = centerOf(frames)
  const x0 = -(pad + (c2 * CHAR_W) / 2) // the viewBox's left edge, so x = 0 is the center column
  const loop = (count * ms) / 1000
  const ids = new Map<string, number>()
  let defs = ''
  const uses = frames
    .map((frame, i) => {
      let id = ids.get(frame)
      if (id === undefined) {
        id = ids.size
        ids.set(frame, id)
        defs += `<g id="f${id}">${frame.split('\n').map((l, y) => textLine(l, c2, pad + (y + 1) * LINE_H - 3)).join('')}</g>`
      }
      return `<use href="#f${id}" y="${i * h}"/>`
    })
    .join('')
  // Charlight's glow: a wide, faint bloom under crisp characters
  const glow = look.glow > 0
    ? `<filter id="g" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${(w / 40).toFixed(1)}" result="b"/><feComponentTransfer in="b" result="c"><feFuncA type="linear" slope="${(look.glow * 4).toFixed(2)}"/></feComponentTransfer><feMerge><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
    : ''
  const roll = count > 1
    ? `#s{animation:r ${loop.toFixed(4)}s steps(${count}) infinite}@keyframes r{from{transform:translateY(0)}to{transform:translateY(-${count * h}px)}}`
    : ''
  const fade = look.fade ? `#f{animation:f ${look.fade}ms ease-out both}@keyframes f{from{opacity:0}to{opacity:1}}` : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:hidden;background:${look.background}">` +
    // font-size-adjust holds whatever font the app has to the grid's 0.6em per character;
    // white-space keeps the spaces that center each row
    `<style>text{font:10px ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace;font-size-adjust:ch-width .6;white-space:pre;text-anchor:middle;fill:${look.ink}}${roll}${fade}</style>` +
    `<defs>${defs}<clipPath id="c"><rect x="${x0}" width="${w}" height="${h}"/></clipPath>${glow}</defs>` +
    `<g id="f">` +
    `<rect x="${x0}" width="${w}" height="${h}" fill="${look.background}"/>` +
    // the glow works on the clipped frame only, never the whole strip
    `<g${glow ? ' filter="url(#g)"' : ''}><g clip-path="url(#c)"><g id="s">${uses}</g></g></g>` +
    `</g>` +
    `</svg>`
  )
}

/**
 * The best SVG within the limit: the full frame rate first, then the largest
 * size; halving the frame rate only when even the smallest size won't fit.
 * Characters are drawn in one ink, as Charlight's "one color" does.
 */
export function bestSvg(bySize: { width: number; frames: string[] }[], ms: number, look: SvgLook): { svg: string; width: number; shaded: boolean; every: number } | null {
  const sizes = [...bySize].sort((a, b) => b.width - a.width)
  for (const every of [1, 2, 3, 4]) {
    for (const size of sizes) {
      const frames = size.frames.filter((_, i) => i % every === 0)
      for (const shaded of [false]) {
        const svg = buildSvg(frames, ms * every, { ...look, ramp: shaded ? look.ramp : null })
        if (svg.length <= SVG_LIMIT) return { svg, width: size.width, shaded, every }
      }
    }
  }
  return null
}
