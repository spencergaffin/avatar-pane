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

// ---- the turntable: one skin, every state a motion through it ----

/** One placed frame of the turntable: which drawing, and its 2D bob, tilt and squash. */
export type Placed = { index: number; dy: number; tilt: number; sx: number; sy: number }

/**
 * The SVG for a stretch of motion: `lead` frames played once over `leadSeconds` (the
 * blend out of the previous state), then `loop` frames repeated every `loopSeconds`.
 * Each turntable drawing used is written once, in <defs>, and every frame is a <use>
 * of it, placed: so a long, slow motion costs little more than the drawings it shows.
 * Returns null when it can't fit even at the coarsest step through the turntable.
 */
export function buildTurntable(
  table: string[],
  lead: Placed[],
  leadSeconds: number,
  loop: Placed[],
  loopSeconds: number,
  look: SvgLook,
): string | null {
  const rows = table.reduce((n, f) => Math.max(n, f.split('\n').length), 1)
  const cols = table.reduce((n, f) => Math.max(n, ...f.split('\n').map(l => l.length)), 1)
  const W0 = cols * CHAR_W
  const H0 = rows * LINE_H
  // room around the drawing for hops, bobs, tilts and squash
  const padX = Math.round(W0 * 0.06) + 6
  const top = Math.round(H0 * 0.16) + 6
  const bottom = Math.round(H0 * 0.06) + 6
  const w = W0 + padX * 2
  const h = H0 + top + bottom
  const n = table.length
  for (const step of [1, 2, 3, 4, 6]) {
    for (const shaded of look.ramp ? [true, false] : [false]) {
      const ramp = shaded ? look.ramp : null
      const snap = (i: number) => (((Math.round(i / step) * step) % n) + n) % n
      const frames = [...lead, ...loop].map(p => ({ ...p, index: snap(p.index) }))
      const used = [...new Set(frames.map(f => f.index))].sort((a, b) => a - b)
      const defs = used
        .map(i => {
          const body = (table[i] ?? '')
            .split('\n')
            .map((l, y) => (l.trim() ? `<text y="${(y + 1) * LINE_H - 3}">${line(l, ramp)}</text>` : ''))
            .join('')
          return `<g id="t${i}">${body}</g>`
        })
        .join('')
      const uses = frames
        .map((f, k) => {
          // pivot at the bottom middle of the drawing, so a squash keeps its feet down
          const x = (w / 2).toFixed(1)
          const y = (k * h + top + H0 + f.dy * H0).toFixed(1)
          const t = Math.abs(f.tilt) > 0.05 ? ` rotate(${f.tilt.toFixed(2)})` : ''
          const s = Math.abs(f.sx - 1) > 0.001 || Math.abs(f.sy - 1) > 0.001 ? ` scale(${f.sx.toFixed(3)} ${f.sy.toFixed(3)})` : ''
          return `<use href="#t${f.index}" transform="translate(${x} ${y})${t}${s} translate(${-W0 / 2} ${-H0})"/>`
        })
        .join('')
      const nL = lead.length
      const nP = loop.length
      const anim =
        nL > 0
          ? `#s{animation:a ${leadSeconds.toFixed(4)}s steps(${nL}) forwards,b ${loopSeconds.toFixed(4)}s steps(${nP}) ${leadSeconds.toFixed(4)}s infinite}` +
            `@keyframes a{from{transform:translateY(0)}to{transform:translateY(-${nL * h}px)}}` +
            `@keyframes b{from{transform:translateY(-${nL * h}px)}to{transform:translateY(-${(nL + nP) * h}px)}}`
          : `#s{animation:b ${loopSeconds.toFixed(4)}s steps(${nP}) infinite}@keyframes b{from{transform:translateY(0)}to{transform:translateY(-${nP * h}px)}}`
      const fade = look.fade ? `#f{animation:f ${look.fade}ms ease-out both}@keyframes f{from{opacity:0}to{opacity:1}}` : ''
      const glow =
        look.glow > 0
          ? `<filter id="g" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${(look.glow * CHAR_W).toFixed(1)}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
          : ''
      const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMin meet" style="display:block;overflow:hidden">` +
        `<style>text{font:10px ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace;white-space:pre;fill:${look.ink}}` +
        `.a{fill:${look.faint}}.b{fill:${look.mid}}${anim}${fade}</style>` +
        `<defs>${glow}${defs}<clipPath id="c"><rect width="${w}" height="${h}"/></clipPath></defs>` +
        `<g id="f"><rect width="${w}" height="${h}" fill="${look.background}"/>` +
        `<g clip-path="url(#c)"><g${glow ? ' filter="url(#g)"' : ''}><g id="s">${uses}</g></g></g></g>` +
        `</svg>`
      if (svg.length <= SVG_LIMIT) return svg
    }
  }
  return null
}
