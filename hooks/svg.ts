// Builds one self-playing SVG from a loop of ASCII frames. The app draws it in
// a sandboxed frame where CSS animation runs, so the loop plays locally at its
// own frame rate: no round trip to the session per frame, which matters in a
// cloud session, where every round trip crosses the network.

export const SVG_LIMIT = 130_000 // an Svg's source is capped at 131,072 characters

export type SvgLook = {
  background: string
  /** Heavy, middle and faint inks; middle and faint are used only when `ramp` is given. */
  ink: string
  mid: string
  faint: string
  /** Characters faint to heavy, for shading; null draws every character in `ink`. */
  ramp: string | null
  /** Glow strength (blur radius in character widths); 0 for none. */
  glow: number
  /** Fade in over this many ms when the drawing loads (0 or absent: no fade). */
  fade?: number
}

const CHAR_W = 6 // font-size 10: a monospace character is about 0.6em wide
const LINE_H = 12 // 1.2em: cells twice as tall as wide, as the frames are baked
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Which of the three shades a character takes: 0 faint, 1 middle, 2 heavy. */
function shadeOf(ch: string, ramp: string): number {
  const at = ramp.indexOf(ch)
  if (at < 0) return 2
  const t = at / Math.max(1, ramp.length - 1)
  return t < 0.34 ? 0 : t < 0.67 ? 1 : 2
}

function line(text: string, ramp: string | null): string {
  if (!ramp) return esc(text)
  let out = ''
  let run = ''
  let shade = 2
  const flush = () => {
    if (!run) return
    out += shade === 2 ? esc(run) : `<tspan class="${shade === 0 ? 'a' : 'b'}">${esc(run)}</tspan>`
    run = ''
  }
  for (const ch of text) {
    const next = ch === ' ' ? shade : shadeOf(ch, ramp)
    if (next !== shade) {
      flush()
      shade = next
    }
    run += ch
  }
  flush()
  return out
}

/**
 * The SVG for `frames` played in a loop, each shown `ms` milliseconds.
 *
 * A film strip: every frame stacked in one column, and one CSS animation that
 * slides the column up a frame at a time (`steps`). A single animation cannot
 * drift against itself, so no frame is ever skipped, doubled or left blank.
 */
export function buildSvg(frames: string[], ms: number, look: SvgLook): string {
  const rows = frames.reduce((n, f) => Math.max(n, f.split('\n').length), 1)
  const cols = frames.reduce((n, f) => Math.max(n, ...f.split('\n').map(l => l.length)), 1)
  const pad = 6
  const w = cols * CHAR_W + pad * 2
  const h = rows * LINE_H + pad * 2
  const count = frames.length
  const loop = (count * ms) / 1000
  const ramp = look.ramp
  const body = frames
    .map((frame, i) =>
      frame
        .split('\n')
        .map((l, y) => (l.trim() ? `<text y="${i * h + pad + (y + 1) * LINE_H - 3}">${line(l, ramp)}</text>` : ''))
        .join(''),
    )
    .join('')
  const glow = look.glow > 0
    ? `<filter id="g" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${(look.glow * CHAR_W).toFixed(1)}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
    : ''
  const roll = count > 1
    ? `#s{animation:r ${loop.toFixed(4)}s steps(${count}) infinite}@keyframes r{from{transform:translateY(0)}to{transform:translateY(-${count * h}px)}}`
    : ''
  const fade = look.fade ? `#f{animation:f ${look.fade}ms ease-out both}@keyframes f{from{opacity:0}to{opacity:1}}` : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMin meet" style="display:block;overflow:hidden">` +
    `<style>text{font:10px ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace;white-space:pre;fill:${look.ink}}` +
    `.a{fill:${look.faint}}.b{fill:${look.mid}}${roll}${fade}</style>` +
    glow +
    // Only the current frame shows: the rest of the film strip is clipped to the viewBox,
    // so it can't spill out where the app's frame is taller than the drawing.
    `<g id="f">` +
    `<clipPath id="c"><rect width="${w}" height="${h}"/></clipPath>` +
    `<rect width="${w}" height="${h}" fill="${look.background}"/>` +
    `<g clip-path="url(#c)"><g${glow ? ' filter="url(#g)"' : ''}><g id="s"><g transform="translate(${pad} 0)">${body}</g></g></g></g>` +
    `</g>` +
    `</svg>`
  )
}

/**
 * The best SVG within the limit: the full frame rate first, then the largest
 * size, shaded if it fits, plain if not; halving the frame rate only when even
 * the smallest size won't fit.
 */
export function bestSvg(bySize: { width: number; frames: string[] }[], ms: number, look: SvgLook): { svg: string; width: number; shaded: boolean; every: number } | null {
  const sizes = [...bySize].sort((a, b) => b.width - a.width)
  for (const every of [1, 2, 3, 4]) {
    for (const size of sizes) {
      const frames = size.frames.filter((_, i) => i % every === 0)
      for (const shaded of look.ramp ? [true, false] : [false]) {
        const svg = buildSvg(frames, ms * every, { ...look, ramp: shaded ? look.ramp : null })
        if (svg.length <= SVG_LIMIT) return { svg, width: size.width, shaded, every }
      }
    }
  }
  return null
}
