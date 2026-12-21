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

/**
 * The box every drawing is laid out in, loops and flights alike (the pane's
 * shape, 560 x 462 at the default width). All drawings share this one outline,
 * so whatever size and shape the app gives the pane, it scales them all the same
 * way and a flight lands on its loop at exactly the loop's size.
 */
export const FRAME = { width: 560, height: 462 }

const CHAR_W = 6 // font-size 10, every font held to 0.6em per character (font-size-adjust below)
const LINE_H = 12 // 1.2em: cells twice as tall as wide, as the frames are baked
const fx = (n: number, d: number) => Number(n.toFixed(d)).toString()
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const XHTML = 'http://www.w3.org/1999/xhtml'

/**
 * Every frame is a block of text (an HTML <pre> in the SVG's foreignObject),
 * its rows as they are, so a frame costs its characters and little more, and the
 * app lays out one block per frame rather than an element per row or run.
 * font-size-adjust holds whatever font the app has to the grid's 0.6em per
 * character, and a block is placed by its center column in `ch` (the font's own
 * width), so a font wider or narrower than the grid only stretches the whole
 * drawing evenly about its middle: no row sticks out past another.
 */
const textCss = (ink: string) => `pre{margin:0;font:10px/12px ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace;font-size-adjust:ch-width .6;white-space:pre;color:${ink}}.c{position:absolute;left:0;top:0;overflow:hidden}`

/** A frame's rows as the text of its block, and how many blank rows and columns were left off its top and left. */
function block(lines: string[]): { text: string; top: number; left: number } | null {
  let top = 0
  while (top < lines.length && !lines[top]!.trim()) top++
  let bottom = lines.length
  while (bottom > top && !lines[bottom - 1]!.trim()) bottom--
  if (top >= bottom) return null
  const rows = lines.slice(top, bottom).map(l => l.trimEnd())
  const left = Math.min(...rows.filter(Boolean).map(l => l.search(/\S/)))
  // never a newline first: an HTML parser drops one straight after <pre>
  return { text: rows.map(l => esc(l.slice(left))).join('\n'), top, left }
}

/** Charlight's glow, a wide faint bloom under crisp characters: `std` its blur in the box's units, `slope` its strength. */
function glowCss(std: number, slope: number, ink: string): string {
  if (!(std > 0 && slope > 0)) return ''
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(ink)
  const color = m ? `rgba(${parseInt(m[1]!, 16)},${parseInt(m[2]!, 16)},${parseInt(m[3]!, 16)},${fx(Math.min(1, slope), 3)})` : ink
  return `filter:drop-shadow(0 0 ${fx(std * 2, 2)}px ${color})`
}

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
 * A loop's frames as a film strip in one clipped box, `step` apart, in the
 * loop's own units: the box is the drawing (w x h, its left edge at x0, so
 * the center column `c2 / 2` is at x = 0), drawn at `fit` from (left, top) of
 * the frame. `id` names the strip, for its animation.
 */
function loopBox(frames: string[], id: string, place: { x0: number; w: number; h: number; c2: number; step: number; fit: number; left: number; top: number }, glow: string): string {
  const pad = 6
  let strip = ''
  frames.forEach((f, j) => {
    const b = block(f.split('\n'))
    if (!b) return
    // each block placed by the loop's center column, in the font's own widths
    strip += `<pre style="top:${fx(j * place.step + pad + b.top * LINE_H, 3)}px;margin-left:${fx(b.left - place.c2 / 2, 1)}ch">${b.text}</pre>`
  })
  return (
    `<div style="position:absolute;left:0;top:0;transform-origin:0 0;transform:matrix(${fx(place.fit, 8)},0,0,${fx(place.fit, 8)},${fx(place.left, 3)},${fx(place.top, 3)})">` +
    `<div class="c" style="width:${fx(place.w, 3)}px;height:${fx(place.h, 3)}px;${glow}">` +
    `<div id="${id}" style="position:absolute;left:${fx(-place.x0, 3)}px;top:0">${strip}</div>` +
    `</div></div>`
  )
}

/**
 * The SVG for `frames` played in a loop, each shown `ms` milliseconds.
 *
 * A film strip: every frame stacked in one column, and one CSS animation that
 * slides the column up a frame at a time (`steps`). A single animation cannot
 * drift against itself, so no frame is ever skipped, doubled or left blank.
 * The column is HTML, so the browser can slide it on its own, off the page's
 * main thread: when the app is busy (a long chat streaming in, a drawing
 * loading), the loop keeps playing. A frame that comes back (a swing or a
 * symmetric spin repeats frames) is written once, and the animation's keyframes
 * visit the strip's frames in order, going back to a frame as often as it comes
 * back, so more detail fits the cap.
 *
 * The drawing is scaled to fit whatever box the app gives it, centered, on
 * the background color; anything outside the current frame is clipped. The
 * page is that color from its first paint (the root's background), so a
 * loading drawing never shows the app's own white or gray.
 */
export function buildSvg(frames: string[], ms: number, look: SvgLook, frame = FRAME): string {
  const rows = frames.reduce((n, f) => Math.max(n, f.split('\n').length), 1)
  const cols = frames.reduce((n, f) => Math.max(n, ...f.split('\n').map(l => l.length)), 1)
  const pad = 6
  const w = cols * CHAR_W + pad * 2
  const h = rows * LINE_H + pad * 2
  const count = frames.length
  const c2 = centerOf(frames)
  const x0 = -(pad + (c2 * CHAR_W) / 2) // the drawing's left edge, so x = 0 is the center column
  const loop = (count * ms) / 1000
  // the drawing fitted into the frame, centered, as a flight places a loop's frame (placeLoop)
  const fit = Math.min(frame.width / w, frame.height / h)
  const left = (frame.width - w * fit) / 2
  const top = (frame.height - h * fit) / 2
  // frames stacked a whole number of pixels apart, so each lands on the same pixel grid
  const step = Math.ceil(h * fit - 1e-6) / fit
  // each distinct frame once, in the order they first come, and when each is shown
  const slot = new Map<string, number>()
  const shown: number[][] = []
  const distinct: string[] = []
  frames.forEach((f, i) => {
    let j = slot.get(f)
    if (j === undefined) {
      j = slot.size
      slot.set(f, j)
      shown.push([])
      distinct.push(f)
    }
    shown[j]!.push(i)
  })
  const repeats = slot.size < count
  const std = w / 40
  const slope = look.glow * 4
  // one frame after another: a slide of the whole strip in even steps, or, where frames come
  // back, a keyframe for each distinct frame at every moment it is shown, each held until the next
  const roll = count < 2
    ? ''
    : repeats
      ? `#s{animation:r ${loop.toFixed(4)}s step-end infinite}@keyframes r{${shown.map((at, j) => `${at.map(i => `${((i / count) * 100).toFixed(4)}%`).join(',')}{transform:translateY(-${fx(j * step, 3)}px)}`).join('')}}`
      : `#s{animation:r ${loop.toFixed(4)}s steps(${count}) infinite}@keyframes r{from{transform:translateY(0)}to{transform:translateY(-${fx(count * step, 3)}px)}}`
  const fade = look.fade ? `#f{animation:f ${look.fade}ms ease-out both}@keyframes f{from{opacity:0}to{opacity:1}}` : ''
  return (
    // data-frame: where the drawing is inside the frame, and data-glow its glow, for carryOver
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.width} ${frame.height}" data-frame="${x0} ${w} ${h}" data-glow="${fx(std, 2)} ${fx(look.glow > 0 ? slope : 0, 2)}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:hidden;background:${look.background}">` +
    `<style>${textCss(look.ink)}#s{will-change:transform}#s pre{position:absolute;left:0}${roll}${fade}</style>` +
    `<foreignObject width="${frame.width}" height="${frame.height}">` +
    `<div xmlns="${XHTML}" style="position:relative;width:${frame.width}px;height:${frame.height}px;overflow:hidden">` +
    // the loop on its own background, which covers whatever is laid under it (see carryOver)
    // as it fades in
    `<div id="f" style="position:absolute;left:0;top:0;width:100%;height:100%;background:${look.background}">` +
    loopBox(distinct, 's', { x0, w, h, c2, step, fit, left, top }, glowCss(std, look.glow > 0 ? slope : 0, look.ink)) +
    `</div></div></foreignObject></svg>`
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

/** Where a loop's drawing is inside the frame: its left edge and size, in its own units. */
const placeOf = (svg: string) => {
  const m = /data-frame="([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg)
  return m ? { x: Number(m[1]), w: Number(m[2]), h: Number(m[3]) } : null
}

/**
 * `into` (a drawing from buildSvg) with what another drawing, `from`, was
 * showing laid under its fade: `frames` of `from`'s loop, played once from
 * the frame it was on, each `ms`, holding the last. The page is opaque from
 * its first paint, so this, not the frame under it, is what the new drawing
 * fades in over: the change of state is a cross-fade inside one drawing,
 * whatever the app paints under a loading frame. Both drawings are fitted
 * to the same `box` (CSS pixels), so the frames land exactly where `from`
 * drew them. Null when there's no room for even one frame.
 */
export function carryOver(into: string, from: string, frames: string[], ms: number, box: { width: number; height: number }): string | null {
  const o = placeOf(from)
  if (!o || !frames.length || !into.includes('<div id="f"')) return null
  const pad = 6
  const c2 = (-o.x - pad) / (CHAR_W / 2)
  const fit = Math.min(box.width / o.w, box.height / o.h)
  const [std, slope] = (/data-glow="([\d.]+) ([\d.]+)"/.exec(from)?.slice(1) ?? ['0', '0']).map(Number)
  const ink = /pre\{[^}]*color:([^;}]+)/.exec(from)?.[1] ?? '#fff'
  const build = (k: number) => {
    const roll = k > 1 ? `#k{will-change:transform;animation:k ${((k - 1) * ms).toFixed(1)}ms steps(${k - 1}) forwards}@keyframes k{to{transform:translateY(-${fx((k - 1) * o.h, 3)}px)}}#k pre{position:absolute;left:0}` : '#k pre{position:absolute;left:0}'
    const carried = loopBox(frames.slice(0, k), 'k', { x0: o.x, w: o.w, h: o.h, c2, step: o.h, fit, left: (box.width - o.w * fit) / 2, top: (box.height - o.h * fit) / 2 }, glowCss(std!, slope!, ink))
    return into
      .replace('</style>', () => `${roll}</style>`)
      // a function, so the "$" characters of the frames are never read as replacement patterns
      .replace('<div id="f"', () => `${carried}<div id="f"`)
  }
  for (let k = frames.length; k >= 1; k--) {
    const svg = build(k)
    if (svg.length <= 131_072) return svg
  }
  return null
}

// ---- flights: a run of frames, each on its own grid, played once ----

/** A frame on screen: its lines and where its cells are (see murmur.ts); `c2` marks a loop's frame, drawn as its loop draws it. */
export type FlightFrame = { s: number; ox: number; oy: number; lines: string[]; c2?: number }

/**
 * One frame as a block of text, `dy` down the strip, in a box `width` wide.
 * A loop's own frame is placed by its loop's center column, exactly as the
 * loop draws it; a frame in the air by the column at the middle of the box.
 */
function flightFrame(p: FlightFrame, dy: number, width: number): string {
  const b = block(p.lines)
  if (!b) return ''
  const cw = CHAR_W * p.s
  const center = p.c2 !== undefined ? p.c2 / 2 : Math.round((width / 2 - p.ox) / cw)
  const x = p.ox + center * cw
  const y = p.oy + b.top * LINE_H * p.s + dy
  // the block's offset from its center column goes after the scale, in the font's own widths
  return `<pre style="transform:matrix(${fx(p.s, 6)},0,0,${fx(p.s, 6)},${fx(x, 2)},${fx(y, 2)}) translateX(${fx(b.left - center, 1)}ch)">${b.text}</pre>`
}

/**
 * A run of frames, each shown for its own time, as self-playing SVGs: one
 * drawing, or as many as it takes to keep each under the cap, cut where their
 * sizes even out. Each plays once and holds its last frame. A drawing starts
 * `startMs` into the run, and runs on `overlap` ms past where the next one
 * starts, so that while the next one loads (and its clock runs ahead of its
 * first paint) the one under it is still showing the same frames: the drawings
 * hand over without a pause or a skip. Drawn in the box's own CSS pixels, on the
 * background color from the first paint, with the loops' glow (`blur`: from the
 * first drawing's to the last's). Like a loop, the run is a strip of text
 * blocks slid by one animation, which the browser plays off the page's main thread.
 */
export function stripSvgs(items: { frame: FlightFrame; ms: number }[], overlap: number, look: { background: string; ink: string; glow: number; blur: [number, number] }, box: { width: number; height: number }, limit = SVG_LIMIT): { startMs: number; svg: string }[] {
  const W = box.width
  const H = box.height
  const starts: number[] = []
  let t = 0
  for (const it of items) {
    starts.push(t)
    t += it.ms
  }
  const sizes = items.map(it => flightFrame(it.frame, 0, W).length + 30)
  const build = (from: number, to: number, blur: number) => {
    const span = starts[to]! - starts[from]!
    let keys = ''
    for (let i = from; i <= to; i++) keys += `${span ? (((starts[i]! - starts[from]!) / span) * 100).toFixed(4) : 0}%{transform:translateY(-${(i - from) * H}px)}`
    const roll = to > from ? `#s{animation:r ${span.toFixed(1)}ms step-end forwards}@keyframes r{${keys}}` : ''
    let strip = ''
    for (let i = from; i <= to; i++) strip += flightFrame(items[i]!.frame, (i - from) * H, W)
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:hidden;background:${look.background}">` +
      `<style>${textCss(look.ink)}#s{will-change:transform}#s pre{position:absolute;left:0;top:0;transform-origin:0 0}${roll}</style>` +
      `<foreignObject width="${W}" height="${H}">` +
      `<div xmlns="${XHTML}" class="c" style="width:${W}px;height:${H}px;background:${look.background}">` +
      `<div style="position:absolute;left:0;top:0;width:100%;height:100%;${glowCss(blur, look.glow * 4, look.ink)}">` +
      `<div id="s" style="position:absolute;left:0;top:0">${strip}</div>` +
      `</div></div></foreignObject></svg>`
    )
  }
  /** The last item a drawing that hands over at item `next` plays to: `overlap` ms on. */
  const through = (next: number) => {
    let i = next
    while (i < items.length - 1 && starts[i + 1]! <= starts[next]! + overlap) i++
    return i
  }
  const total = sizes.reduce((a, b) => a + b, 0)
  for (let n = 1; n <= items.length; n++) {
    // cut where the running size passes each n-th of the whole
    const cuts = [0]
    let run = 0
    for (let i = 0; i < items.length - 1 && cuts.length < n; i++) {
      run += sizes[i]!
      if (run >= (total * cuts.length) / n && i > cuts[cuts.length - 1]!) cuts.push(i)
    }
    const parts = cuts.map((from, p) => {
      const to = p + 1 < cuts.length ? through(cuts[p + 1]!) : items.length - 1
      const share = cuts.length > 1 ? p / (cuts.length - 1) : 0
      return { startMs: starts[from]!, svg: build(from, to, look.blur[0] + (look.blur[1] - look.blur[0]) * share) }
    })
    if (parts.every(p => p.svg.length <= limit)) return parts
  }
  return []
}

/** A loop's SVG that comes in at once, for when what is under it already shows its first frame. */
export const withoutFade = (svg: string) => svg.replace(/#f\{animation:f [^}]*\}/, '')
