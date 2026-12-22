// Builds one self-playing SVG from a loop of ASCII frames. The app draws it in
// a sandboxed frame where CSS animation runs, so the loop plays locally at its
// own frame rate: no round trip to the session per frame, which matters in a
// cloud session, where every round trip crosses the network.

/** The most characters an Svg's source may have. */
const CAP = 131_072
export const SVG_LIMIT = 130_000 // with room to spare for what is changed in a finished drawing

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
 * A frame that comes back (a swing or a symmetric spin repeats frames) is
 * written once, and the animation's keyframes visit the strip's frames in
 * order, going back to a frame as often as it comes back, so more detail
 * fits the cap. Nothing is drawn through <use>: each <use> is a second copy
 * the app builds as the drawing loads, and a drawing that loads slowly
 * starts its clock late, behind the drawing it takes over from.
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
  const tx = (frame.width - w * fit) / 2 - x0 * fit
  const ty = (frame.height - h * fit) / 2
  // frames stacked a whole number of pixels apart, so each lands on the same pixel grid
  const step = Math.ceil(h * fit - 1e-6) / fit
  // each distinct frame once, in the order they first come, and when each is shown
  const slot = new Map<string, number>()
  const shown: number[][] = []
  let strip = ''
  frames.forEach((f, i) => {
    let j = slot.get(f)
    if (j === undefined) {
      j = slot.size
      slot.set(f, j)
      shown.push([])
      strip += `<g transform="translate(0 ${fx(j * step, 3)})">${f.split('\n').map((l, y) => textLine(l, c2, pad + (y + 1) * LINE_H - 3)).join('')}</g>`
    }
    shown[j]!.push(i)
  })
  const repeats = slot.size < count
  // Charlight's glow: a wide, faint bloom under crisp characters
  const glow = look.glow > 0
    ? `<filter id="g" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${(w / 40).toFixed(1)}" result="b"/><feComponentTransfer in="b" result="c"><feFuncA type="linear" slope="${(look.glow * 4).toFixed(2)}"/></feComponentTransfer><feMerge><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
    : ''
  // one frame after another: a slide of the whole strip in even steps, or, where frames come
  // back, a keyframe for each distinct frame at every moment it is shown, each held until the next
  const roll = count < 2
    ? ''
    : repeats
      ? `#s{animation:r ${loop.toFixed(4)}s step-end infinite}@keyframes r{${shown.map((at, j) => `${at.map(i => `${((i / count) * 100).toFixed(4)}%`).join(',')}{transform:translateY(-${fx(j * step, 3)}px)}`).join('')}}`
      : `#s{animation:r ${loop.toFixed(4)}s steps(${count}) infinite}@keyframes r{from{transform:translateY(0)}to{transform:translateY(-${fx(count * step, 3)}px)}}`
  // A loop moves in steps, and with nothing else moving on screen the desktop app was seen to show
  // only about half of them. So a speck in the background's own color, never seen, moves all the time.
  const wake = count < 2 ? '' : '#w{animation:w 1s linear infinite alternate}@keyframes w{to{transform:translateX(4px)}}'
  const fade = look.fade ? `#f{animation:f ${look.fade}ms ease-out both}@keyframes f{from{opacity:0}to{opacity:1}}` : ''
  return (
    // data-frame: where the drawing is inside the frame, for carryOver
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.width} ${frame.height}" data-frame="${x0} ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:hidden;background:${look.background}">` +
    // font-size-adjust holds whatever font the app has to the grid's 0.6em per character;
    // white-space keeps the spaces that center each row
    `<style>text{font:10px ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace;font-size-adjust:ch-width .6;white-space:pre;text-anchor:middle;fill:${look.ink}}${roll}${wake}${fade}</style>` +
    `<defs><clipPath id="c"><rect x="${x0}" width="${w}" height="${h}"/></clipPath>${glow}</defs>` +
    `<g transform="matrix(${fx(fit, 8)} 0 0 ${fx(fit, 8)} ${fx(tx, 3)} ${fx(ty, 3)})">` +
    `<g id="f">` +
    // the background again, wide enough to fill the box around the drawing too, inside the
    // fade: it covers what the page shows under the fade (see carryOver) as it comes in
    `<rect x="${x0 - w * 2}" y="${-h * 2}" width="${w * 5}" height="${h * 5}" fill="${look.background}"/>` +
    // the glow works on the clipped frame only, never the whole strip
    `<g${glow ? ' filter="url(#g)"' : ''}><g clip-path="url(#c)"><g id="s">${strip}</g></g></g>` +
    `</g>` +
    `</g>` +
    (wake && `<rect id="w" width="2" height="2" fill="${look.background}"/>`) +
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
  const n = placeOf(into)
  const o = placeOf(from)
  if (!n || !o || !frames.length || !into.includes('<g id="f">')) return null
  // from's units to into's: each drawing is fitted into the frame, centered (see buildSvg)
  const fitN = Math.min(box.width / n.w, box.height / n.h)
  const fitO = Math.min(box.width / o.w, box.height / o.h)
  const a = fitO / fitN
  const tx = ((box.width - o.w * fitO) / 2 - o.x * fitO - ((box.width - n.w * fitN) / 2 - n.x * fitN)) / fitN
  const ty = ((box.height - o.h * fitO) / 2 - (box.height - n.h * fitN) / 2) / fitN
  const pad = 6
  const c2 = (-o.x - pad) / (CHAR_W / 2)
  const std = /stdDeviation="([\d.]+)"/.exec(from)?.[1]
  const slope = /slope="([\d.]+)"/.exec(from)?.[1]
  const glow = std && slope
    ? `<filter id="gk" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${std}" result="b"/><feComponentTransfer in="b" result="c"><feFuncA type="linear" slope="${slope}"/></feComponentTransfer><feMerge><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
    : ''
  const build = (k: number) => {
    const strip = frames
      .slice(0, k)
      .map((f, i) => `<g transform="translate(0 ${i * o.h})">${f.split('\n').map((l, y) => textLine(l, c2, pad + (y + 1) * LINE_H - 3)).join('')}</g>`)
      .join('')
    const roll = k > 1 ? `#k{animation:k ${((k - 1) * ms).toFixed(1)}ms steps(${k - 1}) forwards}@keyframes k{to{transform:translateY(-${(k - 1) * o.h}px)}}` : ''
    return into
      .replace('</style>', () => `${roll}</style>`)
      .replace('</defs>', () => `<clipPath id="ck"><rect x="${o.x}" width="${o.w}" height="${o.h}"/></clipPath>${glow}</defs>`)
      .replace(
        '<g id="f">',
        // a function, so the "$" characters of the frames are never read as replacement patterns
        () => `<g transform="matrix(${a.toFixed(5)} 0 0 ${a.toFixed(5)} ${tx.toFixed(3)} ${ty.toFixed(3)})"><g${glow ? ' filter="url(#gk)"' : ''}><g clip-path="url(#ck)"><g id="k">${strip}</g></g></g></g><g id="f">`,
      )
  }
  for (let k = frames.length; k >= 1; k--) {
    const svg = build(k)
    if (svg.length <= CAP) return svg
  }
  return null
}

// ---- flights: a run of frames, each on its own grid, played once ----

/** A frame on screen: its lines and where its cells are (see murmur.ts); `c2` marks a loop's frame, drawn as its loop draws it. */
export type FlightFrame = { s: number; ox: number; oy: number; lines: string[]; c2?: number }

/** One frame as an SVG group, `dy` down the strip. */
function flightFrame(p: FlightFrame, dy: number): string {
  let rows = ''
  let x = p.ox
  if (p.c2 !== undefined) {
    // a loop's own frame: every row centered on the loop's center column, exactly as the loop draws it
    x += ((p.c2 * CHAR_W) / 2) * p.s
    p.lines.forEach((l, r) => (rows += textLine(l, p.c2!, r * LINE_H + 9)))
  } else {
    // a frame in the air: each run of characters placed by its middle
    p.lines.forEach((l, r) => {
      for (const m of l.matchAll(/\S+(?: {1,7}\S+)*/g)) {
        const c = m.index ?? 0
        rows += `<text x="${(c * 2 + m[0].length) * (CHAR_W / 2)}" y="${r * LINE_H + 9}">${esc(m[0])}</text>`
      }
    })
  }
  return `<g transform="matrix(${fx(p.s, 8)} 0 0 ${fx(p.s, 8)} ${fx(x, 3)} ${fx(p.oy + dy, 3)})">${rows}</g>`
}

/** How long, in ms, a change's first drawing takes to fade in over what is showing. */
export const COME_IN = 250
/**
 * How long, in ms, a change's drawings are up before any of them shows. Their clocks start before
 * the app has painted them; without this wait the first picture of a flight would come late and
 * already half faded in.
 */
export const LEAD = 300
/** At a hand-over both drawings play the same frames for twice this long, in ms: the one on top waits this long, then fades out in as long. */
export const HAND = 100

/**
 * A run of frames, each shown for its own time, as self-playing SVGs, first to
 * last: one drawing, or as many as it takes to keep each under the cap, cut
 * where their sizes even out.
 *
 * They go up together, one over another with the first on top, over the loop
 * they lead to (see underFlight), LEAD before the run begins. The app starts the clocks of drawings it
 * loads together on the same frame, so the run is timed by those clocks alone,
 * however long the drawings take to get there. Each is see-through around what it
 * draws, and shows and hides itself: the first fades in over what was showing; the
 * others come in unseen under it, and start to play when it is their turn; and
 * each, a moment into the next one's turn, fades out from over it while both
 * play the same frames. The last gives way like that to the loop, `until` ms
 * into the run. Drawn in the box's own CSS pixels, with the loops' glow
 * (`blur`: from the first drawing's to the last's).
 */
export function stripSvgs(items: { frame: FlightFrame; ms: number }[], until: number, look: { background: string; ink: string; glow: number; blur: [number, number] }, box: { width: number; height: number }, limit = SVG_LIMIT): string[] {
  const W = box.width
  const H = box.height
  const starts: number[] = [] // by the drawings' own clocks
  let t = LEAD
  until += LEAD
  for (const it of items) {
    starts.push(t)
    t += it.ms
  }
  /** The last frame that starts before a moment of the run. */
  const before = (ms: number) => {
    let i = 0
    while (i < items.length - 1 && starts[i + 1]! < ms - 0.5) i++
    return i
  }
  const build = (from: number, next: number, blur: number) => {
    const end = next + 2 * HAND
    const to = Math.max(from, before(end))
    const span = starts[to]! - starts[from]!
    let keys = ''
    for (let i = from; i <= to; i++) keys += `${span ? (((starts[i]! - starts[from]!) / span) * 100).toFixed(4) : 0}%{transform:translateY(-${(i - from) * H}px)}`
    const roll = to > from ? `#s{animation:r ${span.toFixed(1)}ms step-end ${starts[from]!.toFixed(1)}ms both}@keyframes r{${keys}}` : ''
    const at = (ms: number) => `${fx((ms / end) * 100, 3)}%`
    const comes = from ? `0%,${at(LEAD + COME_IN + HAND)}{opacity:0}${at(LEAD + COME_IN + 2 * HAND)}` : `0%,${at(LEAD)}{opacity:0}${at(LEAD + COME_IN)}`
    const show = `#v{animation:v ${end.toFixed(1)}ms linear both}@keyframes v{${comes},${at(next + HAND)}{opacity:1}to{opacity:0}}`
    const glow = look.glow > 0
      ? `<filter id="g" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${blur.toFixed(1)}" result="b"/><feComponentTransfer in="b" result="c"><feFuncA type="linear" slope="${(look.glow * 4).toFixed(2)}"/></feComponentTransfer><feMerge><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
      : ''
    let strip = ''
    for (let i = from; i <= to; i++) strip += flightFrame(items[i]!.frame, (i - from) * H)
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:hidden">` +
      `<style>text{font:10px ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace;font-size-adjust:ch-width .6;white-space:pre;text-anchor:middle;fill:${look.ink}}${roll}${show}</style>` +
      `<defs><clipPath id="c"><rect width="${W}" height="${H}"/></clipPath>${glow}</defs>` +
      // the background is part of what shows and hides, and wide enough to fill the box around the drawing too
      `<g id="v"><rect x="${-W}" y="${-H}" width="${W * 3}" height="${H * 3}" fill="${look.background}"/>` +
      `<g${glow ? ' filter="url(#g)"' : ''}><g clip-path="url(#c)"><g id="s">${strip}</g></g></g></g>` +
      `</svg>`
    )
  }
  // frames past the last hand-over are never seen
  const sizes = items.slice(0, before(until + 2 * HAND) + 1).map(it => flightFrame(it.frame, 0).length + 40)
  const total = sizes.reduce((a, b) => a + b, 0)
  for (let n = 1; n <= sizes.length; n++) {
    // cut where the running size passes each n-th of the whole
    const cuts = [0]
    let run = 0
    for (let i = 0; i < sizes.length - 1 && cuts.length < n; i++) {
      run += sizes[i]!
      if (run >= (total * cuts.length) / n && i > cuts[cuts.length - 1]!) cuts.push(i)
    }
    const parts = cuts.map((from, p) => {
      const share = cuts.length > 1 ? p / (cuts.length - 1) : 0
      return build(from, p + 1 < cuts.length ? starts[cuts[p + 1]!]! : until, look.blur[0] + (look.blur[1] - look.blur[0]) * share)
    })
    if (parts.every(svg => svg.length <= limit)) return parts
  }
  return []
}

/** A loop's drawing, started `ms` into the loop. */
export const startedAt = (svg: string, ms: number) =>
  svg.replace(/(#s\{animation:r [\d.]+s (?:steps\(\d+\)|step-end)) infinite\}/, `$1 -${(ms / 1000).toFixed(4)}s infinite}`)

/**
 * A loop's drawing as it goes up under a flight into it (see stripSvgs), `ms` into the
 * loop as its clock starts, to be in step with the flight as it lands. See-through until
 * it has come in, which it does under the flight's first drawing: faintly at first, while
 * that one is still coming in over it.
 */
export const underFlight = (svg: string, ms: number) =>
  startedAt(svg, ms)
    .replace(/(<svg [^>]*?);background:[^;"]+"/, '$1"')
    .replace(/#f\{animation:f [^}]*\}@keyframes f\{from\{opacity:0\}to\{opacity:1\}\}/, `#f{animation:f ${COME_IN + 2 * HAND}ms linear ${LEAD}ms both}@keyframes f{0%{opacity:0}50%{opacity:.07}to{opacity:1}}`)

/** A loop's drawing that comes in at once, on its background from the first paint. */
export const withoutFade = (svg: string) => svg.replace(/#f\{animation:f [^}]*\}/, '')
