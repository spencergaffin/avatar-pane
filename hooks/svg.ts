// Builds self-playing SVGs from loops of ASCII frames. The app draws one in a
// sandboxed frame where CSS animation runs, so a loop plays locally at its own
// frame rate: no round trip to the session per frame, which matters in a cloud
// session, where every round trip crosses the network.
//
// Everything that moves here moves by CSS animations of `transform` and
// `opacity` alone, on elements of their own, because those the browser can play
// apart from the page's main thread, so nothing the app is busy with can hold
// them up (see `apart`).

import type { Area, Flares, Scene, Spot, Water } from './skins'

/** The most characters an Svg's source may have. */
const CAP = 131_072
export const SVG_LIMIT = 130_000 // with room to spare for what is changed in a finished drawing

/**
 * The browser plays an SVG element's `transform` animation apart from the page's main thread only
 * where the element's zoom comes to exactly 1, and on a screen scaled to 125% it is 1.25: there
 * every picture waited its turn behind whatever else the app was doing. So the element that holds
 * all that moves (`id`) is zoomed by just as much the other way, and the letters in it back again.
 * Nothing changes in size: an SVG's own lengths don't zoom (in older engines letters do, hence
 * the second half). One rule for each scaling a screen, times the app's own zoom, comes to; the
 * factors are those whose product is 1 to the last bit.
 */
const SCALINGS: [number, string][] = [
  [1.1, '.90909091'], [1.2, '.83333333'], [1.25, '.8'], [1.33333333, '.75'], [1.375, '.72727273'], [1.44, '.69444444'], [1.5, '.66666667'], [1.65, '.60606061'],
  [1.66666667, '.6'], [1.75, '.57142857'], [1.8, '.55555556'], [1.875, '.53333334'], [2, '.5'], [2.1, '.4761905'], [2.25, '.44444444'], [2.4, '.41666667'], [2.5, '.4'], [2.75, '.36363636'], [3, '.33333333'],
]
export const apart = (id: string) => SCALINGS.map(([d, z]) => `@media (resolution:${d}dppx){#${id}{zoom:${z}}#${id} text{zoom:${d}}}`).join('')

/**
 * A film strip that moves by itself is painted once and then pushed along. The browser shows such a painting to the pixel only
 * where the strip is a whole number of the screen's pixels from where it was painted, and the scale it is drawn at is, to the last
 * bit, the one it was painted at. Else its letters come out blurred, but sharp again whenever the page paints them anew: that was a
 * flicker. So the frames are `--y` apart, a whole number of pixels however large the app draws it; what they lie in is moved by `--q`,
 * for the same reason; and the drawing is only so wide (`--n` times its own size, up to 2 px less than there is room for) that all the
 * factors of its scale are numbers a computer holds exactly. How large it is drawn only the drawing itself knows. (Where the
 * browser can't work this out, the frames are `step` apart, which is right at the default width.) `--d` is the screen's scaling, and
 * `--s` its pixels to one of ours: plain numbers, for lengths may be zoomed (see `apart`). `--e1`, `--e2` and so on, up to
 * `steps`, are ways to the side: so many NUDGEs, or as near to that as whole pixels come.
 */
export const NUDGE = 0.75
const whole = (step: number, fit: number, steps: number) => {
  const ways = (one: (px: string) => string) => Array.from({ length: steps }, (_, i) => `--e${i + 1}:${one(fx((i + 1) * NUDGE, 2))};`).join('')
  const of = (side: string, n: number) => `tan(atan2(100${side},${n}px))`
  const { width: w, height: h } = FRAME, over = `(${of('vh', 1)}*var(--d) - ${h}*var(--s))/2`
  return `svg{--d:1;--y:${fx(step, 3)};${ways(px => `calc(${px}px/${fx(fit, 9)})`)}}` +
    SCALINGS.map(([d]) => `@media (resolution:${d}dppx){svg{--d:${d}}}`).join('') +
    `@supports (width:round(up,1px,1px)){svg{--n:calc(round(down,min(${of('vw', w)},${of('vh', h)})*256,1)/256);width:calc(var(--n)*${w}px);margin:0 auto;--s:calc(var(--n)*var(--d));` +
    `--y:calc(round(up,${fx(step * fit, 4)}*var(--s) - .01,1)/var(--s)/${fx(fit, 9)});--f:calc(1px/var(--s)/${fx(fit, 9)});${ways(px => `calc(round(${px}*var(--s),1)*var(--f))`)}--q:calc((round(${over},1) - ${over})/var(--s))}#z{transform:translateY(calc(var(--q)*1px))}}`
}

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

export const CHAR_W = 6 // font-size 10, every font held to 0.6em per character (font-size-adjust below)
export const LINE_H = 12 // 1.2em: cells twice as tall as wide, as the frames are baked
/** A number in as few characters as it takes. */
export const fx = (n: number, d: number) => Number(n.toFixed(d)).toString()
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Twice the column every row of these frames is centered on: the average
 * middle of their rows, so that little padding is needed to center them.
 */
export function centerOf(frames: string[]): number {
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

const FAR = ' '.repeat(40), APART = /\S+(?: {1,39}\S+)*/g
/** A piece of a line that begins at a column, placed by its own middle. */
const at = (piece: string, from: number, c2: number, y: number) => `<text x="${((2 * from + piece.length - c2) * CHAR_W) / 2}" y="${y}">${esc(piece)}</text>`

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
  // what lies far apart in it is placed each by itself, for less than the spaces between
  if (l.slice(s, e).includes(FAR)) return [...l.matchAll(APART)].map(m => at(m[0], m.index!, c2, y)).join('')
  const left = s - Math.min(s, c2 - e)
  const right = Math.max(e, c2 - s) - e
  // one far to the side says where its middle is, for less than the spaces it would take
  if (left + right > 8) return `<text x="${((s + e - c2) * CHAR_W) / 2}" y="${y}">${esc(l.slice(s, e))}</text>`
  return `<text y="${y}">${' '.repeat(left)}${esc(l.slice(s, e))}${' '.repeat(right)}</text>`
}

/** A line of what stands still, each group of characters placed by itself: however wide the letters really are, it lies the same wherever it is drawn. */
const scattered = (l: string, c2: number, y: number) => [...l.matchAll(/\S+(?: {1,2}\S+)*/g)].map(m => at(m[0], m.index!, c2, y)).join('')

/**
 * Charlight's glow: a wide, faint bloom under crisp characters. `over` is the area it works on, in
 * the units of what it is put on: the whole box unless told otherwise. (By itself it is as large as
 * what it is put on was to begin with, and what then moved out of there was cut off.)
 */
export const glowOf = (strength: number, blur: number, over: { x: number; y: number; w: number; h: number } = { x: -40, y: -40, w: FRAME.width + 80, h: FRAME.height + 80 }) =>
  strength > 0
    ? `<filter id="g" filterUnits="userSpaceOnUse" x="${fx(over.x, 1)}" y="${fx(over.y, 1)}" width="${fx(over.w, 1)}" height="${fx(over.h, 1)}" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${blur.toFixed(1)}" result="b"/><feComponentTransfer in="b" result="c"><feFuncA type="linear" slope="${(strength * 4).toFixed(2)}"/></feComponentTransfer><feMerge><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
    : ''

/** How every character is drawn; font-size-adjust holds whatever font the app has to the grid's 0.6em per character, white-space keeps the spaces that center each row. */
export const lettering = (ink: string) =>
  `text{font:10px ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace;font-size-adjust:ch-width .6;white-space:pre;text-anchor:middle;fill:${ink}}`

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
  const glow = glowOf(look.glow, w / 40, { x: x0 - 40, y: -40, w: w + 80, h: h + 80 })
  // one frame after another: a slide of the whole strip in even steps, or, where frames come
  // back, a keyframe for each distinct frame at every moment it is shown, each held until the next
  const roll = count < 2
    ? ''
    : repeats
      ? `#s{animation:r ${loop.toFixed(4)}s step-end infinite}@keyframes r{${shown.map((at, j) => `${at.map(i => `${((i / count) * 100).toFixed(4)}%`).join(',')}{transform:translateY(-${fx(j * step, 3)}px)}`).join('')}}`
      : `#s{animation:r ${loop.toFixed(4)}s steps(${count}) infinite}@keyframes r{from{transform:translateY(0)}to{transform:translateY(-${fx(count * step, 3)}px)}}`
  const fade = look.fade ? `#f{animation:f ${look.fade}ms ease-out both}@keyframes f{from{opacity:0}to{opacity:1}}` : ''
  return (
    // data-frame: where the drawing is inside the frame, for carryOver
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.width} ${frame.height}" data-frame="${x0} ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:hidden;background:${look.background}">` +
    `<style>${lettering(look.ink)}${roll}${apart('s')}${fade}</style>` +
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

/** A loop's drawing, started `ms` into the loop. */
export const startedAt = (svg: string, ms: number) =>
  svg.replace(/(#s\{animation:r [\d.]+s (?:steps\(\d+\)|step-end)) infinite\}/, `$1 -${(ms / 1000).toFixed(4)}s infinite}`)

// ---- where characters are ----

/**
 * One frame on screen: its lines, and where its character cells are. Cell (c, r)
 * has its top-left at ox + c*6*s, oy + r*12*s, in the pixels of the box.
 */
export type Placed = { s: number; ox: number; oy: number; lines: string[]; hole?: { x: number; y: number }; /** The column its loop's rows are placed by, doubled (see `centerOf`). */ c2?: number }
export type Box = { width: number; height: number }

/** Where a loop's frames land in a box, as they are drawn here (fitted whole, centered, 6 units of padding). */
export function placeLoop(frames: string[], box: Box) {
  const rows = frames.reduce((n, f) => Math.max(n, f.split('\n').length), 1)
  const cols = frames.reduce((n, f) => Math.max(n, ...f.split('\n').map(l => l.length)), 1)
  const pad = 6
  const w = cols * CHAR_W + pad * 2
  const h = rows * LINE_H + pad * 2
  const s = Math.min(box.width / w, box.height / h)
  const ox = (box.width - w * s) / 2 + pad * s
  const oy = (box.height - h * s) / 2 + pad * s
  return (frame: string): Placed => ({ s, ox, oy, lines: frame.split('\n') })
}

// ---- drawings that share a clock ----

/**
 * One of the drawings of a change, all of which go up together. The app starts the clocks of
 * drawings it loads together at nearly the same moment (see `piled`); `zero` is how long after that, in ms, the
 * change begins. It is known only as the app fetches them (see register.tsx), so a drawing is
 * finished then: all its times are counted from that one moment.
 */
export type Drawing = ((zero: number) => string) & {
  /** Whether there is anything to see of it between two moments, in ms since the loop it is a part of began. Absent: there may be. */
  seen?: (from: number, to: number) => boolean
}

/**
 * What takes the browser time to lay out (letters, by the thousand) is left out for the first `ms`
 * of a drawing's life: put in a group of class H. A drawing's animations start with the first
 * picture the browser makes of it, and with all its letters to measure first, that came up to
 * 0.3 s later for some drawings of a change than for others. Without them it comes at once, for
 * all of them together: what must be on time is on elements around the letters, and they
 * come in after, one drawing after another, where nothing shows yet. (A variable says whether to
 * leave them out; an engine that can't ask for its value draws them from the start. A group that
 * isn't displayed still has its letters measured, so they are told so themselves.)
 */
/** For each kind of drawing, that long: enough for all of a change's drawings to have started, then one after another, first what shows first. */
export const LETTERS = { takeoff: 150, loop: 1350 }
/**
 * `gone`: when all of the drawing (what is in its group z) is taken out for good: once it can't be
 * seen, it would only go on costing the browser as much as when it could.
 *
 * (Each is an animation that waits: while one is under way that the page itself has to play, the
 * page has no rest.)
 */
export const later = (ms: number, gone?: number) =>
  `#G{--g:0;--h:1;animation:G 1ms ${ms}ms forwards${gone === undefined ? '' : `,E 1ms ${fx(gone, 0)}ms forwards`}}` +
  `@keyframes G{from,to{--h:0}}@container style(--h:1){.H,.H *{display:none}}` +
  (gone === undefined ? '' : `@keyframes E{from,to{--g:1}}@container style(--g:1){#z{display:none}}`)

/** As good as nothing: for what is there already, but not to be seen yet (see `faint`). */
export const FAINT = 0.001

/**
 * How long before it turns up something is in its place, in ms. Until then it waits past the edge of the box: what lies over the rest, however faint, is
 * worked out anew with every picture, glow and all, and with four at a time a big pane fell from 30 pictures a second to 15 (what is covered, or off to the
 * side, costs nothing).
 */
const NEAR = 600
const here = 'transform:translateX(0px)'

/**
 * Something that turns up all at once `ms` after the drawing's start. For a while before that (see NEAR) it is in its place
 * all the same, too faint to make a difference to any color. For the browser that makes all the
 * difference: before it goes over to a page with something new in it, it paints what is there to be
 * seen, and until it has, what was on screen goes on moving. What is hidden, or see-through, it goes
 * over to unpainted; and as that then turned up, moving, it dropped picture after picture, with all
 * else in them, until it had it painted: for a second and more when it was busy, as it paints no
 * more than 32 pieces at a time and a flight has hundreds.
 */
export function faint(id: string, ms: number, until = 0): string {
  if (ms <= 0) return ''
  const whole = Math.max(until, ms + 2500)
  return `#${id}{animation:${id} ${fx(whole, 1)}ms step-end both}@keyframes ${id}{0%{opacity:${FAINT};transform:translateX(${ASIDE}px)}${fx((Math.max(0.1, ms - NEAR) / whole) * 100, 4)}%{opacity:${FAINT};${here}}${fx((ms / whole) * 100, 4)}%,to{opacity:1;${here}}}`
}

/**
 * How long what takes over from something else takes to come in over it, in ms. Both show the same just then, but the app has each
 * a little later than it was made, never twice by as much: so the one is some pictures ahead of the other, and where it took over all at once, that was a
 * jump. It is no longer than a flight is on the ground, as that is how long the two go on alike.
 */
export const OVER = 260
/** How long it takes to go again at its end, for the same reason. By then it shows what is under it: a flight has landed (see GROUND in murmur.ts). */
export const AWAY = 200

/** Something that turns up as `faint` has it, but comes in over what is there (see OVER); and goes again until `end`, if it has one (see AWAY). */
function over(id: string, ms: number, end?: number): string {
  const whole = (end ?? ms + OVER) + 2500, at = (t: number) => `${fx((t / whole) * 100, 4)}%`
  return `#${id}{animation:${id} ${fx(whole, 1)}ms step-end both}@keyframes ${id}{0%{opacity:${FAINT};transform:translateX(${ASIDE}px)}${at(Math.max(0.1, ms - NEAR))}{opacity:${FAINT};${here}}${at(ms)}{opacity:${FAINT};${here};animation-timing-function:linear}${at(ms + OVER)}${end === undefined ? `,to{opacity:1;${here}}` : `{opacity:1;${here}}${at(Math.max(ms + OVER, end - AWAY))}{opacity:1;${here};animation-timing-function:linear}${at(end)},to{opacity:0;${here}}`}}`
}

/** A root that is see-through around what it draws, laid out in the pane's box. */
export const root = (css: string, defs: string, inside: string, frame = FRAME) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${frame.width} ${frame.height}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:hidden">${css}<defs>${defs}</defs><g id="G">${inside}</g></svg>`

/** The background color over the whole box, and past it: the app may give a drawing a little more room than its shape. */
export const backdrop = (color: string, frame = FRAME) =>
  `<rect x="${-frame.width}" y="${-frame.height}" width="${frame.width * 3}" height="${frame.height * 3}" fill="${color}"/>`

/** The order a loop shows its frames in: once through `intro`, then `loop` over and over. */
export type Play = { intro: number[]; loop: number[] }

/**
 * How much later than its turn, in ms, a drawing leaves where another covers it by then. (On a busy page that one may be some
 * pictures late: at 60 there was now and then nothing at all between the two.)
 */
const LATE = 200
/** The same between drawings that each play for a good while: there is time for more, and with others loading meanwhile the next was once later than that, and once, as the pane had just opened, later than 500.
 * And between those that are `dense` (see `partsOf`): there are so many more of them at once, and what is covered costs nothing. */
const LATER = 900
const LONG_TURN = 1500
/**
 * How the drawings of one loop hand over to each other. Each has a clock of its own, that starts with its first picture; with a dozen of them
 * loading at once some start up to a few tenths of a second after the others, and there is no way to set them. Where one took over from another
 * all at once, that was a hop by as much. So a drawing plays on past its turn, for SPARE and HAND, and the change is a soft one while both of
 * them move: what is on top comes in over HAND ms, or goes over as long after SPARE.
 */
const HAND = 170
const SPARE = 130
/** The same where a drawing holds but few frames (`dense`, see `partsOf`): each of those it plays on with is one less of its own there, and one drawing more is worse than a hand-over a little shorter. */
const BRIEF = { hand: 100, spare: 66 }
const handOf = (dense?: boolean) => (dense ? BRIEF.hand : HAND)
/** How long before its first turn one of many drawings is laid out. */
const SOON = 1100
/** How long before its turn a drawing is there to be painted, at the most: out of sight, under another or off to the side, where it costs nothing. The second is for one that is `dense` (see `partsOf`): of those there are so many. */
const AHEAD = 400, AHEAD_DENSE = 650

/**
 * How much longer than what it tells an animation is that plays once, in ms. The browser works out how much of one has passed by taking away and dividing, and
 * now and then one that is over comes to 0.9999999999999994 of itself. What it says at its very end is then never said: a drawing that had landed stayed where
 * its landing had left it, or out of sight.
 */
const TAIL = 100

type Turn = { part: number; from: number; to: number } // places in the order, `to` not included
/**
 * Not its turn yet, but there to be painted: just past the edge of the box, with all it draws and the
 * background, a frame wide, around that. (One that comes in on top while others play can't be left to
 * wait in its place, as in `faint`: that is for what a drawing starts with.)
 */
const WAITS = 2
/** Coming in from here on, evenly, up to the next mark; and going. */
const RISES = 3, FALLS = 4
const ASIDE = FRAME.width * 2 + 40

/**
 * Whose turn it is when: that of the drawing which has the frame. But a turn shorter than `least` is over before the hand-over to it is: then the
 * one before it goes on instead (it has those few frames anyway, to play on with), or, at the very beginning, the one after it begins sooner. (Only where the cuts are made so that few are: see `packed`.)
 */
const turnsOf = (order: number[], partOf: (frame: number) => number, least: number): Turn[] => {
  const turns: Turn[] = []
  const add = (part: number, from: number, to: number) => {
    const last = turns[turns.length - 1]
    if (last && last.part === part) last.to = to
    else turns.push({ part, from, to })
  }
  order.forEach((f, i) => add(partOf(f), i, i + 1))
  const all = turns.splice(0)
  let soon = 0 // (where the first of them begins that is long enough)
  for (const { part, from, to } of all) {
    const short = to - from < least && all.length > 1, last = turns[turns.length - 1]
    if (!short) add(part, last ? from : soon, to)
    else if (last) last.to = to
    else if (to === order.length) add(part, soon, to)
  }
  return turns
}

/**
 * Keyframes that hold each value until the next: [ms, value] in any order, over `length` ms; what
 * comes at the end or before the start of a loop wraps round. When it is one value all along, just
 * that, in `still`: what doesn't change must not be an animation, for one that moves nothing is
 * left to the page, and the page then has to draw everything, all the time.
 */
function held<T>(marks: [number, T][], length: number, cyclic: boolean, write: (v: T) => string, last?: T): { still?: string; keys?: string } {
  const whole = last === undefined ? length : length + TAIL
  const list = marks.map(([t, v]) => [cyclic ? ((t % length) + length) % length : Math.min(length, Math.max(0, t)), v] as [number, T])
  list.sort((a, b) => a[0] - b[0])
  const digits = whole > 100_000 ? 3 : 4 // (in a long one, some thousands of marks)
  // two at the same moment: the later one given counts
  const at = new Map<string, T>()
  const first = cyclic ? list[list.length - 1] : list[0]
  if (first) at.set('0', first[1])
  for (const [t, v] of list) at.set(fx((t / whole) * 100, digits), v)
  if (last !== undefined) at.set(fx((length / whole) * 100, digits), last).set('100', last)
  const byValue = new Map<string, string[]>()
  for (const [t, v] of at) {
    const css = write(v)
    const times = byValue.get(css)
    if (times) times.push(`${t}%`)
    else byValue.set(css, [`${t}%`])
  }
  if (byValue.size === 1) return { still: [...byValue.keys()][0]! }
  return { keys: [...byValue].map(([css, times]) => `${times.join(',')}{${css}}`).join('') }
}

/**
 * A loop as drawings that share a clock: a film strip of its distinct frames, cut into as many
 * drawings as its size takes, and one step animation that shows them in `play`'s order. However
 * long the order, a frame is written once, and those just after a drawing's turn once more, in that (see HAND).
 *
 * The drawings lie one over another, each on its own background, and take turns. The two are
 * drawn by separate pages that may be some pictures apart, so a hand-over is never left to both at
 * once: whichever is on top comes or goes, softly, and the one under it is there a moment
 * before, or stays a moment after, where that can't be seen.
 *
 * It begins `begin` ms into the change, on the first frame until then, and turns up at `on`
 * (under what covers it); without `on` it fades in as it loads. `letters`: when it is laid out (see `later`).
 */
export function loopDrawings(frames: string[], play: Play, ms: number, look: SvgLook, when: { begin: number; on?: number; letters?: number; thrown?: [number, number][] }, limit = SVG_LIMIT): Drawing[] {
  return allOf(partsOf(film(frames, look), play, ms, look, when, limit))
}

/**
 * A loop most of which stands still, as one drawing of that and one for each of the `areas` where it moves, which lie side by side over it. They are all on show
 * all the time. Where a loop's drawings take turns, each on a clock of its own, all depends on their clocks having started together; in the app some once
 * started six seconds after the others, and from then on there was nothing at all to be seen for two seconds of every round, and the rest came in the wrong order.
 * Here nothing waits for anything: at the worst one piece is a little behind the one next to it (and those load one right after the other).
 */
export function* asideSteps(frames: string[], areas: Area[], play: Play, ms: number, look: SvgLook, when: Plan, limit = SVG_LIMIT, flares?: Flares, water?: Water, scene?: Act): Generator<void, Drawing[], void> {
  const parts: Drawing[] = []
  let made = pieces.get(frames)
  if (!made || made.glow !== look.glow || made.areas !== areas) {
    const all: Piece[] = []
    const stage = scene && stageOf(frames, scene, look, water?.own)
    for (const piece of piecesOf(stage?.beside ?? frames, areas, look, water?.own)) {
      // (under a scene lies how it begins, all of it: whatever may be late there, she is never gone)
      all.push(stage && !all.length ? { film: stage.first } : piece)
      yield
    }
    pieces.set(frames, (made = { glow: look.glow, areas, all, ...(stage ? { stage } : {}) }))
  }
  const whole = (order: number[]): Turn[] => (order.length ? [{ part: 0, from: 0, to: order.length }] : [])
  for (const [k, { film, at }] of made.all.entries()) {
    const its: Play = at ? { intro: play.intro.map(i => at[i % at.length]!), loop: play.loop.map(i => at[i % at.length]!) } : { intro: [], loop: [0] }
    // (beside a scene it goes round several times in that: told once is enough)
    if (at && its.loop.length > at.length && its.loop.length % at.length === 0 && its.loop.every((n, i) => n === its.loop[i % at.length])) its.loop.length = at.length
    // (light and shade drift over all but the last: that is the avatar itself)
    if (water && k === made.all.length - 1) parts.push(tideOf(look, when, water))
    parts.push(loopPart(film, its, { intro: whole(its.intro), loop: whole(its.loop) }, ms, look, when, { from: 0, to: film.strips.length, of: 1, nth: parts.length, sheets: at ? Math.max(SHEETS, Math.ceil(film.strips.length / LONG_STRIP)) : 1 }, 0))
    yield
    if (!k && made.stage) {
      const acts = yield* partsOf(made.stage.film, play, ms, look, { ...when, sheets: SHEETS, holds: 3 }, limit)
      if (!acts.length) return []
      parts.push(...acts)
    }
  }
  // (a piece too long for one drawing: then in turns after all)
  const all = parts.every(d => d(1000).length <= limit) ? parts : yield* loopSteps(frames, play, ms, look, when, limit)
  return flares ? [...all, flareOf(frames, flares, ms, look, when, all.length)] : all
}

/**
 * How many film strips a piece that is always on show has, or a flight, which take turns, picture by picture: while one is seen, each of the others already lies at
 * the next picture that it has, too faint to be seen. A browser paints what lies some 300 pixels ahead; the rest of the next picture, only when it has nothing else
 * to do. So a strip now and then came to one that was not painted yet, or half of it was not, and for a sixtieth of a second there was no hair. This way each
 * picture is in its place for two others' time before it is seen, and a strip has three times as long to get to the next.
 */
const SHEETS = 3
/**
 * How many frames a strip that goes on for good should have at the most. Of one with no more than 10 the browser keeps all painted, and only pushes it along; a longer one
 * is painted anew with every picture, and all the page with it: with 28 to a strip that halved how many pictures were shown.
 */
const LONG_STRIP = 9

/** What flares up now and then, as a drawing by itself on top of all the others: only how strongly it is to be seen changes, so it comes and goes as softly as can be. */
function flareOf(frames: string[], { at, round, when: times, rest = 0 }: Flares, ms: number, look: SvgLook, when: Plan, nth: number): Drawing {
  const cols = frames.reduce((n, f) => f.split('\n').reduce((m, l) => Math.max(m, l.length), n), 0), rows = frames.reduce((n, f) => Math.max(n, f.split('\n').length), 0)
  const rs = at.map(a => a[0]), from = Math.min(...at.map(a => a[1])), to = Math.max(...at.map(a => a[1] + a[2])), c2 = from + to
  const lay = layOf(cols, rows), by = lay.by(c2), line = (r: number) => at.reduce((l, [row, c, n]) => (row === r ? l.slice(0, c) + '@'.repeat(n) + l.slice(c + n) : l), ' '.repeat(cols)).trimEnd()
  const lines = [...new Set(rs)].map(r => scattered(line(r), c2, 6 + (r + 1) * LINE_H - 3)).join('')
  const share = (t: number) => fx((t / round) * 100, 3), keys = times.flatMap(([on, comes, stays, goes]) => [[on, rest], [on + comes, 1], [on + comes + stays, 1], [on + comes + stays + goes, rest]].map(([t, o]) => `${share(t!)}%{opacity:${o}}`))
  const svg = `<g id="e"><g class="H"${by.inner}>${lines}</g></g>`, css = `@keyframes e{0%,to{opacity:${rest}}${keys.join('')}}`
  const veil: Veil = { svg, css, plays: begin => `#e{animation:e ${round}ms ease-in-out ${fx(begin, 1)}ms infinite both}` }
  const film: Film = { ...by, bare: true, strips: [''], own: { write: () => ({ still: '', strips: [''], veils: [veil] }), fill: () => [0] }, glow: lay.glow(look.glow * FLARE, [Math.min(...rs), Math.max(...rs) + 1, from, to]) }
  return loopPart(film, { intro: [], loop: [0] }, { intro: [], loop: [{ part: 0, from: 0, to: 1 }] }, ms, look, when, { from: 0, to: 1, of: 1, nth }, 0)
}
/**
 * Light and shade that drift over what is behind an avatar, in the color of the background: so all that is ever to be seen of them is that the characters there
 * grow fainter, and clearer again, as smoke thins out and thickens. They are soft wisps that rise and sway as they go, painted once and then only pushed along,
 * and after `lasts` seconds they have come round, by so much `high`.
 */
const TIDE = { high: FRAME.height * 1.5, lasts: 42, sway: 52, wisps: 54, dark: 0.95, seed: 11 }
/** How long they take to come up, once the loop has begun, in ms: until then all is as the flight left it. */
const RISE = 3000
/**
 * How often in a second they move on, by a pixel or two. So soft as they are nobody sees that; but each time all the drawings of the pile are put together anew, and
 * at 60 a second, in two lots that crossed each other, that halved how many pictures of the rest were shown.
 */
const TICKS = 8
/** How often on their way they are told where to be, and where that is, each time. */
const LEGS = 12
const wayOf = (leg: number): [number, number] => [TIDE.sway * (0.7 * Math.sin((2 * Math.PI * leg) / LEGS) + 0.3 * Math.sin((4 * Math.PI * leg) / LEGS)), (-leg / LEGS) * TIDE.high]
/**
 * It swells and shrinks as well: all around it lie soft round shades, about so large, that push in on it and draw back, so its edge billows. A round lasts so many
 * seconds and has two breaths in it, one deeper than the other; no two parts of the edge go together.
 */
const RIM = { size: 90, lasts: 24 }
/** How far in the `i`th of them has pushed, from 0 to 1, so many seconds into the round. */
const pull = (s: number, i: number) => {
  const a = (2 * Math.PI * s) / RIM.lasts, breath = 0.5 - 0.5 * Math.cos(2 * a - 0.75 * Math.sin(2.4 * i))
  return breath * (0.8 + 0.2 * Math.sin(a + 1.9 * i))
}
/** The wisps, and how they go, for a drawing in which the loop they belong to begins at a time; or as they are so many ms after that, `still`. */
function tide(color: string, water: Water, still?: number): Veil {
  const { high, lasts, sway, wisps, dark, seed } = TIDE, W = FRAME.width + 2 * sway + 80
  let last = seed * 7919
  const r = () => ((last = (last * 16807) % 2147483647) - 1) / 2147483646
  const all = Array.from({ length: wisps }, (_, i) => {
    const large = i % 3 === 0, x = ((i * 0.618) % 1) * W - sway - 40, y = ((i + r()) / wisps) * high, rx = (large ? 105 : 58) * (0.7 + 0.7 * r()), ry = (large ? 44 : 22) * (0.7 + 0.7 * r())
    const turn = -0.55 + 0.35 * Math.sin((2 * Math.PI * y) / high) + (r() - 0.5) * 0.8, o = dark * (0.5 + 0.5 * r()), c = Math.cos(turn), s = Math.sin(turn)
    // (each again above and below, as far as it is ever to be seen)
    return [-1, 0, 1, 2].map(n => y + n * high).filter(at => at > -rx && at < FRAME.height + high + rx)
      .map(at => `<circle r="1" fill="url(#t)" fill-opacity="${fx(o, 2)}" transform="matrix(${fx(rx * c, 1)} ${fx(rx * s, 1)} ${fx(-ry * s, 1)} ${fx(ry * c, 1)} ${fx(x, 0)} ${fx(at, 0)})"/>`).join('')
  }).join('')
  const soft = (id: string, all: number[][]) => `<radialGradient id="${id}">${all.map(([at, o]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${o}"/>`).join('')}</radialGradient>`
  const kinds = soft('t', [[0, 1], [0.35, 0.72], [0.7, 0.2], [1, 0]]) + soft('u', [[0, 1], [0.6, 1], [0.7, 0.86], [0.8, 0.5], [0.9, 0.14], [1, 0]])
  // the edge: what closes in on it all around, each with its own way in and out
  // (none where there is no way for it to go: each costs a little with every picture of what moves below it)
  const rims = water.edge.flatMap(([far, near], i) => {
    if (far - near < 6) return []
    const a = (2 * Math.PI * i) / water.edge.length, [x, y] = [Math.cos(a), Math.sin(a)], r = RIM.size * (1 + 0.16 * Math.sin(5 * i + 1)), d = far + r * 0.8
    const at = (s: number) => { const n = pull(s, i) * (far - near); return [-x * n, -y * n] as [number, number] }
    return [{ svg: `<circle r="${fx(r, 0)}" cx="${fx(water.at[0] + x * d, 0)}" cy="${fx(water.at[1] + y * d, 0)}" fill="url(#u)"/>`, at }]
  })
  if (still !== undefined) {
    const leg = ((still / 1000 / lasts) * LEGS) % LEGS, part = leg % 1, [a, b] = [wayOf(Math.floor(leg)), wayOf(Math.floor(leg) + 1)], up = Math.max(0, Math.min(1, still / RISE))
    const put = ([x, y]: [number, number], what: string) => `<g transform="translate(${fx(x, 1)} ${fx(y, 1)})">${what}</g>`
    return { svg: up ? `${kinds}<g opacity="${fx(up * up * (3 - 2 * up), 2)}">${put([a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part], all)}${rims.map(rim => put(rim.at(still / 1000), rim.svg)).join('')}</g>` : '', css: '', plays: () => '' }
  }
  const way = (n: number, at: (i: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => `${fx((i / n) * 100, 3)}%{transform:translate(${at(i).map(d => `${fx(d, 1)}px`).join()})}`).join('')
  return {
    svg: `${kinds}<g id="j"><g id="k">${all}</g>${rims.map((rim, i) => `<g id="m${i}">${rim.svg}</g>`).join('')}</g>`,
    css: `@keyframes j{from{opacity:0}to{opacity:1}}@keyframes k{${way(LEGS, wayOf)}}${rims.map((rim, i) => `@keyframes m${i}{${way(RIM.lasts, rim.at)}}`).join('')}`,
    plays: begin => `#j{animation:j ${RISE}ms ease-in-out ${fx(begin, 1)}ms backwards}#k{animation:k ${lasts}s steps(${(lasts * TICKS) / LEGS}) ${fx(begin, 1)}ms infinite both}` +
      rims.map((_, i) => `#m${i}{animation:m${i} ${RIM.lasts}s steps(${TICKS}) ${fx(begin, 1)}ms infinite both}`).join(''),
  }
}
/** That as a drawing by itself, to lie between what is behind the avatar and the avatar: with as little around it as can be, for all that costs once more. */
function tideOf(look: SvgLook, when: Plan, water: Water): Drawing {
  const veil = tide(look.background, water)
  // (where she moves, no shade falls: there she lies below it)
  const off = water.off?.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join('')
  const svg = off ? `<clipPath id="c"><path clip-rule="evenodd" d="M${-FRAME.width} ${-FRAME.height}h${FRAME.width * 3}v${FRAME.height * 3}h${-FRAME.width * 3}z${off}"/></clipPath><g clip-path="url(#c)">${veil.svg}</g>` : veil.svg
  return Object.assign((zero: number) => root(`<style>${veil.plays(zero + when.begin)}</style><style>${apart('z')}${veil.css}</style>`, '', `<g id="z">${svg}</g>`), { seen: () => true })
}

/** How much stronger the glow of what flares up is. */
const FLARE = 3

/** The same at once. */
export const asideDrawings = (...of: Parameters<typeof asideSteps>): Drawing[] => allOf(asideSteps(...of))

/** What a drawing of such a loop is of; and which of its pictures each frame of the loop has, unless there is but one. (A piece looks the same time and again while others move.) */
type Piece = { film: Film; at?: number[] }
const pieces = new WeakMap<string[], { glow: number; areas: Area[]; all: Piece[]; stage?: Stage }>()

/** A scene (see skins.ts), and the round that goes on beside it. */
export type Act = Scene & { round: string[] }
/** What a scene is drawn from: all but what moves beside it, as a film of its own; how that begins; and what moves beside it, frame by frame of the round. */
type Stage = { film: Film; first: Film; beside: string[] }
/**
 * A scene plays in drawings that take turns, each with a background and all that stands still in it, and what moves beside it lies over them, always on show. In each of
 * those drawings the even rows and the odd ones are on strips of their own: with every picture only one or the other change, so there is half as much of them.
 */
function stageOf(frames: string[], { at: places, cuts, round }: Act, look: SvgLook, own: Spot[] = []): Stage {
  const its = round.map(f => f.split('\n')), cols = its.reduce((n, ls) => ls.reduce((m, l) => Math.max(m, l.length), n), 0), rows = its.reduce((n, ls) => Math.max(n, ls.length), 0)
  const cut = Array.from({ length: rows }, (_, r) => places[r] ?? ([0, 0] as [number, number])), none = (r: number) => ' '.repeat(cut[r]![1] - cut[r]![0])
  const beside = its.map(ls => cut.map(([a, b], r) => { const l = (ls[r] ?? '').padEnd(cols); return l.slice(0, a) + none(r) + l.slice(b) }))
  // of what is beside it, all that stands still
  const stays = cut.map((_, r) => {
    const lines = [...new Set(beside.map(ls => ls[r]!))], first = lines[0]!
    return lines.length < 2 ? first : [...first].map((ch, c) => (lines.every(l => l[c] === ch) ? ch : ' ')).join('')
  })
  const lines = frames.map(f => f.split('\n')).map(ls => cut.map(([a, b], r) => (a === b ? stays[r]! : stays[r]!.slice(0, a) + (ls[r] ?? '').slice(a, b).padEnd(b - a) + stays[r]!.slice(b))))
  // (what is her own lies over all of it, in a drawing by itself: here, too, it would glow twice)
  const c2 = centerOf([lines[0]!.map(l => l.trimEnd()).join('\n')])
  for (const ls of lines) for (const [r, c, n] of own) ls[r] = ls[r]!.slice(0, c) + ' '.repeat(n) + ls[r]!.slice(c + n)
  const lay = layOf(cols, rows), y = (r: number) => 6 + (r + 1) * LINE_H - 3, glow = lay.glow(look.glow), written = new Map<string, Drawn>()
  const write = (has: number[]): Drawn => {
    const key = has.join(), known = written.get(key)
    if (known) return known
    const lanes: Lane[] = [0, 1].map(lane => {
      const nth = new Map<string, number>(), of = has.map(i => lines[i]!.filter((_, r) => r % 2 === lane).join('\n')).map(s => nth.get(s) ?? (nth.set(s, nth.size), nth.size - 1))
      return { of, strips: [] }
    })
    let still = ''
    for (const [l, lane] of lanes.entries()) {
      const { still: s, strips } = once(Array.from({ length: Math.max(...lane.of) + 1 }, (_, k) => lines[has[lane.of.indexOf(k)]!]!.map((row, r) => (r % 2 === l ? row : ''))), c2, y)
      still += s
      lane.strips = strips
    }
    const drawn = { still, strips: [], lanes }
    written.set(key, drawn)
    return drawn
  }
  const on = cut.flatMap(([a, b], r) => (b > a ? [r] : []))
  const film: Film = { ...lay.by(c2), strips: lines.map(() => ''), own: { write, fill: () => cuts }, glow, stir: lay.glow(look.glow, [Math.min(...on), Math.max(...on) + 1, Math.min(...on.map(r => cut[r]![0])), Math.max(...on.map(r => cut[r]![1]))]).replace('id="g"', 'id="h"') }
  return { film, first: { ...lay.by(c2), strips: [''], still: lines[0]!.map((l, r) => scattered(l, c2, y(r))).join(''), glow }, beside: beside.map(ls => ls.join('\n')) }
}

/** What stands still in the frames, and then what moves in each of the areas; and last, by itself, what stands still at the places `own`, if they are given. */
function* piecesOf(frames: string[], areas: Area[], look: SvgLook, own?: Spot[]): Generator<Piece, void, void> {
  const split = frames.map(f => f.split('\n')), rows = split.reduce((n, ls) => Math.max(n, ls.length), 0), cols = split.reduce((n, ls) => ls.reduce((m, l) => Math.max(m, l.length), n), 0)
  const rest = Array.from({ length: rows }, (_, r) => [...(split[0]![r] ?? '').padEnd(cols)])
  const moving = areas.map(([r0, r1, c0, c1]) => {
    const its = split.map(() => [] as string[])
    for (let r = r0; r < r1; r++) {
      const cut = split.map(ls => (ls[r] ?? '').slice(c0, c1).padEnd(c1 - c0)), first = cut[0]!
      const turns = Array.from({ length: c1 - c0 }, (_, c) => cut.some(l => l[c] !== first[c]))
      turns.forEach((on, c) => { if (on) rest[r]![c0 + c] = ' ' })
      cut.forEach((l, i) => its[i]!.push(turns.includes(true) ? ' '.repeat(c0) + [...l].map((ch, c) => (turns[c] ? ch : ' ')).join('') : ''))
    }
    return its
  })
  const lay = layOf(cols, rows), top = 6
  const [mine, behind] = splitBy(rest.map(l => l.join('')), own ?? [])
  const still = behind.map(l => l.trimEnd()), c2 = centerOf([rest.map(l => l.join('').trimEnd()).join('\n')])
  yield { film: { ...lay.by(c2), strips: [''], still: still.map((l, y) => scattered(l, c2, top + (y + 1) * LINE_H - 3)).join(''), glow: lay.glow(look.glow) } }
  for (const [k, its] of moving.entries()) {
    const area = areas[k]!, middle = centerOf(its.map(ls => ls.join('\n')))
    const nth = new Map<string, number>(), at = its.map(ls => ls.join('\n')).map(s => nth.get(s) ?? (nth.set(s, nth.size), nth.size - 1))
    const strips = [...nth.keys()].map(s => s.split('\n').map((l, y) => textLine(l, middle, top + (area[0] + y + 1) * LINE_H - 3)).join(''))
    yield { film: { ...lay.by(middle), bare: true, still: '', strips, glow: lay.glow(look.glow, area) }, at }
  }
  // (its glow only as far as it goes: that is worked out with every picture, however still it stands)
  const on = own?.length ? ([Math.min(...own.map(o => o[0])), Math.max(...own.map(o => o[0])) + 1, Math.min(...own.map(o => o[1])), Math.max(...own.map(o => o[1] + o[2]))] satisfies Area) : undefined
  if (own) yield { film: { ...lay.by(c2), bare: true, strips: [''], still: mine.map((l, y) => scattered(l, c2, top + (y + 1) * LINE_H - 3)).join(''), glow: lay.glow(look.glow, on) } }
}

/** What of some lines stands at the places given, and what elsewhere: both with spaces where the other is. */
function splitBy(lines: string[], spots: Spot[]): [string[], string[]] {
  const at = lines.map(() => [] as [number, number][])
  for (const [r, c, n] of spots) at[r]?.push([c, c + n])
  const part = (on: boolean) => lines.map((l, r) => (at[r]!.length ? [...l].map((ch, c) => (at[r]!.some(([a, b]) => c >= a && c < b) === on ? ch : ' ')).join('') : on ? '' : l))
  return [part(true), part(false)]
}

/** The same a step at a time, for one of dozens of drawings: they take a while. */
export function* loopSteps(frames: string[], play: Play, ms: number, look: SvgLook, when: Plan, limit = SVG_LIMIT): Generator<void, Drawing[], void> {
  const f = film(frames, look)
  yield
  return yield* partsOf(f, play, ms, look, when, limit)
}

/** What some steps come to, all at once. */
function allOf<T>(steps: Generator<void, T, void>): T {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

/** When a set of drawings plays, in ms of the change (see `loopDrawings`); `end`: when it is over, and out of sight. `thrown`: how far to the side, and down, each of the first frames of its intro is. */
type Plan = { begin: number; on?: number; letters?: number; end?: number; thrown?: [number, number][]; /** See SHEETS. */ sheets?: number; /** Its frames are so full that a drawing has only so many of the next one's to play on with, and stays on the last of those until that one has come in. */ holds?: number }

/** How often it is tried to cut a film by how long its drawings came out; and one that is dense. */
const CUTS = 4, PACKS = 8
/** What a drawing has besides its frames, more or less. */
const DENSE = 6000

/**
 * Where each drawing begins, as few of them as will do and all about as full, when none may have more than `much`: its frames, and those that it plays on with after each of its turns
 * (`spare` of them). `sizes`: how much each frame is, `orders`: how they are shown (the last of them round and round). None begins so near to where the order
 * leaps that a turn is too short to be one. `more`: so much more than that there is in one that has the frame.
 */
export function packed(sizes: number[], orders: number[][], spare: number, much: number, more: [number, number][] = []): number[] {
  const n = sizes.length, sum = [0], follow: number[][] = Array.from({ length: n }, () => []), leaps = new Set<number>()
  sizes.forEach((x, i) => sum.push(sum[i]! + x))
  // what is shown after each frame, each time that it is
  orders.forEach((order, o) => order.forEach((f, i) => {
    const next = Array.from({ length: spare }, (_, j) => order[o === orders.length - 1 ? (i + 1 + j) % order.length : i + 1 + j]).filter((x): x is number => x !== undefined)
    if (next[0] !== undefined && next[0] !== f + 1) leaps.add(f + 1).add(next[0])
    if (!next.length || !follow[f]!.length || follow[f]![0] !== next[0] || next[0] !== f + 1 || next.some((x, j) => x !== next[0]! + j)) follow[f]!.push(...next, -1)
  }))
  const room = (a: number, b: number) => {
    const others = new Set<number>()
    for (let f = a; f < b; f++) {
      let on = true, first = true
      for (const x of follow[f]!) {
        if (x < 0) on = first = true
        else {
          if (first) on = x < a || x >= b // (its turn ends there)
          first = false
          if (on && (x < a || x >= b)) others.add(x)
        }
      }
    }
    let all = sum[b]! - sum[a]!
    for (const x of others) all += sizes[x]!
    for (const [at, n] of more) if (at >= a && at < b) all += n
    return all
  }
  const near = (b: number) => b < n && [...leaps].some(x => x !== b && Math.abs(x - b) < spare)
  const fill = (most: number) => {
    const cuts = [0]
    for (let a = 0; ; ) {
      let b = a + 1, good = 0
      // (not all along the same: what lies past a leap may be less than what lies before it)
      for (let to = a + 1; to <= Math.min(n, a + 400); to++) {
        if (room(a, to) > most) { if (sum[to]! - sum[a]! > most) break; continue }
        b = to
        if (!near(to)) good = to
      }
      if (b < n && good - a >= spare) b = good
      if (b >= n) return cuts
      cuts.push((a = b))
    }
  }
  let best = fill(much)
  // the same number of them, none fuller than need be: or the last had what is left over, next to nothing
  for (let low = much / 2, high = much, k = 0; k < 7; k++) {
    const most = (low + high) / 2, cuts = fill(most)
    if (cuts.length > best.length) low = most
    else [best, high] = [cuts, most]
  }
  return best
}

function* partsOf(f: Film, play: Play, ms: number, look: SvgLook, when: Plan, limit: number, tight = true): Generator<void, Drawing[], void> {
  const sizes = f.strips.map(x => x.length + 40) // (`still` goes in each, and is short: where it isn't, see `Own`)
  // (and when it is on, each time: little, but a long swim has some a hundred times)
  for (const order of [play.intro, play.loop]) for (const i of order) sizes[i]! += 8
  // What is seen but once, where it has frames of its own, has drawings of its own: they then have but one thing to do, and no hand-over is a near one.
  const own = play.intro.reduce((a, b) => Math.max(a, b), -1) + 1
  const apart = own > 0 && play.loop.every(i => i >= own)
  /** What a drawing has besides its frames, once some have been tried. */
  let extra: number | null = null
  /** The frames from `a` to `b` in drawings of about the same size, `more` than the fewest that might do: where each begins. */
  const cut = (a: number, b: number, more: number) => {
    const total = sizes.slice(a, b).reduce((x, y) => x + y, 0)
    // (unless it is all in one, each has some of the next one's frames as well)
    const room = Math.max(limit / 2, limit - (extra ?? (spareOf(ms) * total) / Math.max(1, b - a)))
    const n = (total <= limit && !apart ? 1 : Math.max(1, Math.ceil(total / room))) + more
    const cuts = [a]
    let run = 0
    for (let i = a; i < b - 1 && cuts.length < n; i++) {
      run += sizes[i]!
      if (run >= (total * cuts.length) / n) cuts.push(i + 1)
    }
    return cuts
  }
  // Where a drawing holds so few that what it plays on with (see `spareOf`) is much of it, that is reckoned with as it is cut.
  const dense = !!f.own || (tight && !apart && sizes.reduce((x, y) => x + y, 0) > (limit * sizes.length) / (4 * spareOf(ms)))
  let spare = spareOf(ms, dense), longest = Infinity, stuck = 0
  let most = limit - DENSE // (for one that is cut its own way)
  /** As few as that takes, none fuller than need be. */
  const evenly = () => {
    let best = f.own!.fill(most, spare)
    for (let low = most / 2, high = most, k = 0; k < 6; k++) {
      const mid = (low + high) / 2, cuts = f.own!.fill(mid, spare)
      if (cuts.length > best.length) low = mid
      else [best, high, most] = [cuts, mid, mid] // (what is too long after all is cut down from here: from further up, the next ones came out just the same)
    }
    return best
  }
  const bulky: [number, number][] = [] // (and how much more than reckoned a drawing had that has some frame)
  const plain = [...sizes]
  for (let tries = 0; tries < f.strips.length; tries++) {
    // (if it doesn't come out by that: evenly, in more and more of them)
    if (tries === CUTS) {
      sizes.splice(0, sizes.length, ...plain)
      extra = null
    }
    const than = tries < CUTS ? Math.max(0, tries - 1) : tries - CUTS + 1, cuts = f.own ? evenly() : dense ? packed(sizes, [play.intro, play.loop], spare, limit - DENSE, bulky) : apart ? [...cut(0, own, than), ...cut(own, f.strips.length, than)] : cut(0, f.strips.length, than)
    const partOf = partIn(cuts, f.strips.length), plays = joined(play, partOf, ms, spare, dense)
    const inOrder = { intro: turnsOf(plays.intro, partOf, dense ? spare : 0), loop: turnsOf(plays.loop, partOf, dense ? spare : 0) }
    const pile = piled(cuts.length, inOrder, plays.intro.length, when, ms), lies = (t: Turn): Turn => ({ ...t, part: pile[t.part]! })
    const turns = { intro: inOrder.intro.map(lies), loop: inOrder.loop.map(lies) }
    const parts = new Array<Drawing>(cuts.length), long: number[] = []
    for (let p = 0; p < cuts.length; p++) {
      const drawing = loopPart(f, plays, turns, ms, look, when, { from: cuts[p]!, to: cuts[p + 1] ?? f.strips.length, of: cuts.length, sheets: when.sheets }, pile[p]!, dense)
      parts[pile[p]!] = drawing
      long.push(drawing(1000).length)
      yield
    }
    if (long.every(n => n <= limit)) return parts
    if (f.own) {
      if (tries === 3 * PACKS) return []
      // (one that has no more frames than it must have gets no shorter by that: then they all play on a little less long)
      const is = Math.max(...long)
      stuck = is >= longest ? stuck + 1 : 0
      if (stuck > 2 && spare > 2) [spare, most, longest, stuck] = [spare - 1, limit - DENSE, Infinity, 0]
      else [most, longest] = [most - (is - limit + 500), is]
      continue
    }
    if (dense) {
      if (tries === PACKS) return yield* partsOf(f, play, ms, look, when, limit, false)
      long.forEach((n, p) => { if (n > limit) bulky.push([(cuts[p]! + (cuts[p + 1] ?? f.strips.length)) >> 1, Math.min(n - limit, 12_000) + 300]) })
      continue
    }
    if (tries >= CUTS - 1) continue
    // too long, some of them: cut again, now that it is known how much there is in each besides its frames: so much in any, and more on those that are on more often
    const to = (p: number) => cuts[p + 1] ?? f.strips.length
    const more = cuts.map((from, p) => long[p]! - sizes.slice(from, to(p)).reduce((x, y) => x + y, 0)), least = Math.min(...more)
    cuts.forEach((from, p) => {
      for (let i = from; i < to(p); i++) sizes[i]! += (more[p]! - least) / (to(p) - from)
    })
    extra = least
  }
  return []
}

/**
 * Placed frames as text on all the cells of the loop that `at` is a frame of, empty ones included. A film is laid out by how many
 * rows and columns it has: with only those that a few frames happen to use, what they show lay beside where the loop has it.
 */
function onCells(frames: Placed[], { s: size, ox, oy }: Placed): string[] {
  const cols = Math.round((FRAME.width - 2 * ox) / (CHAR_W * size)), rows = Math.round((FRAME.height - 2 * oy) / (LINE_H * size))
  return frames.map(p => {
    const dc = Math.round((p.ox - ox) / (CHAR_W * size)), dr = Math.round((p.oy - oy) / (LINE_H * size))
    return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => p.lines[r - dr]?.[c - dc] ?? ' ').join('')).join('\n')
  })
}

/**
 * A flight as drawings that share a clock: its frames, each already placed in the box, played once
 * from the takeoff, over whatever is under it, and out of sight at `end`. `bloom`: how wide its glow is, in pixels.
 * `behind`: what is behind the one it leaves goes softly, and what is behind the one it comes to is all there as it `lands`.
 */
export function flightDrawings(frames: Placed[], ms: number, look: SvgLook, bloom: number, end: number, still?: Placed, limit = SVG_LIMIT, behind?: Behind): Drawing[] {
  if (still) {
    // on the cells of the loops it goes between, and drawn as they are: so what stands still is the very same in all three, to the pixel
    return allOf(partsOf(film(onCells(frames, still), look, still.lines), { intro: frames.map((_, i) => i), loop: [frames.length - 1] }, ms, look, { begin: 0, on: 0, letters: LETTERS.takeoff, end, sheets: SHEETS }, limit))
  }
  const at = (y: number) => (y + 1) * LINE_H - 3
  const placed = ({ s, ox, oy }: Placed, c2: number, inside: string) => `<g transform="matrix(${fx(s, 6)} 0 0 ${fx(s, 6)} ${fx(ox + (c2 * CHAR_W * s) / 2, 2)} ${fx(oy, 2)})">${inside}</g>`
  const strips = frames.map(p => {
    const c2 = centerOf([p.lines.join('\n')])
    return placed(p, c2, p.lines.map((l, y) => textLine(l, c2, at(y))).join(''))
  })
  const f: Film = { strips, step: FRAME.height, fit: 1, place: 'scale(1)', inner: '', w: FRAME.width, h: FRAME.height, x0: 0, glow: glowOf(look.glow, bloom) }
  const last = frames.length - 1
  const veils = behind ? veilsOf(behind, ms, look.background) : []
  if (veils.length) {
    const seen = (i: number) => veils.filter(v => i >= v.since && i <= v.until)
    // Until it lifts off it is the one loop as it plays, and from where it is down on, the other: a drawing of its own each, in which what stands still is written
    // but once. (With all of it in every frame, they were not painted yet when they were to be seen: just then the page is busy with all the others, too.)
    const up = behind!.from ? behind!.lifts : 0, down = behind!.into ? Math.round(behind!.lands / ms) : Infinity
    const open = (from: number) => {
      let sum = 0, held = 0
      const has = new Set<Veil>()
      return (frame: number) => {
        sum += (from < up || from >= down) && held++ ? 1000 : strips[frame]!.length + 50
        for (const v of seen(frame)) if (!has.has(v)) { has.add(v); sum += v.svg.length }
        return sum
      }
    }
    const write = (has: number[]): Drawn => {
      const its = { veils: veils.filter(v => has.some(i => i >= v.since && i <= v.until)) }, first = frames[has[0]!]!, c2 = first.c2 ?? 0
      // (as the first one goes, over the next, it stays as it was at the liftoff: that is so soft that by then next to nothing has moved)
      const shown = has[0]! < up ? has.map(i => Math.min(i, up - 1)) : has
      if (has[0]! >= up && has[0]! < down) return { still: '', strips: has.map(i => strips[i]!), ...its }
      const { still, strips: rest } = once(shown.map(i => frames[i]!.lines), c2, at)
      return { still: placed(first, c2, still), strips: rest.map(l => placed(first, c2, l)), ...its }
    }
    f.own = { write, fill: filled(frames.length, open, false, [up, down]) }
  }
  return allOf(partsOf(f, { intro: frames.map((_, i) => i), loop: [last] }, ms, look, { begin: 0, on: 0, letters: LETTERS.takeoff, end, sheets: SHEETS }, limit))
}

/** How long what is behind an avatar takes to go, and to come, in ms. */
const VEIL = 1000
/** Something that stands still in a flight, and only fades. `plays`: when, for a drawing that begins `at`. */
type Veil = { svg: string; css: string; plays: (at: number) => string }

/** What is behind the avatars that a flight goes between (see `Flight` in murmur.ts). `water`: light and shade drift over that of the first, but for these places, and have for so many ms at the takeoff. (They
 * stand still for the second that it takes to go.) */
type Behind = { from?: Placed; into?: Placed; lifts: number; lands: number; water?: Water & { since: number } }

/** What is behind the avatars that a flight goes between (see `flightDrawings`), if there is anything; written once in each drawing that has something of its time, from a frame to another. */
function veilsOf({ from, into, lands, water }: Behind, ms: number, color: string): (Veil & { since: number; until: number })[] {
  const one = (id: string, p: Placed | undefined, begins: number, [a, b]: [number, number], since: number, until: number) => {
    if (!p?.lines.some(l => l.trim())) return []
    const { s, ox, oy, c2 = 0 } = p, over = id === 'v' && water ? tide(color, water, water.since) : null
    const drawn = (lines: string[]) => `<g class="H" transform="matrix(${fx(s, 6)} 0 0 ${fx(s, 6)} ${fx(ox + (c2 * CHAR_W * s) / 2, 2)} ${fx(oy, 2)})">${lines.map((l, y) => scattered(l, c2, (y + 1) * LINE_H - 3)).join('')}</g>`
    const [mine, rest] = over ? splitBy(p.lines, water!.own) : [[], p.lines]
    return [{
      svg: `<g id="${id}">${drawn(rest)}${over ? `<g class="H">${over.svg}</g>${drawn(mine)}` : ''}</g>`,
      css: `@keyframes ${id}{from{opacity:${a}}to{opacity:${b}}}`,
      plays: (at: number) => `#${id}{animation:${id} ${VEIL}ms ease-in-out ${fx(at + begins, 1)}ms both}`,
      since, until,
    }]
  }
  return [...one('v', from, 0, [1, 0], 0, VEIL / ms), ...one('w', into, lands - VEIL, [0, 1], (lands - VEIL) / ms, Infinity)]
}

/** A shift as drawings, as `flightDrawings` has a flight: its frames all lie on the same cells, as a loop's do, so what stands still in them is drawn once. */
export function shiftDrawings(frames: Placed[], ms: number, look: SvgLook, end: number, limit = SVG_LIMIT): Drawing[] {
  const last = frames.length - 1
  return allOf(partsOf(film(onCells(frames, frames[0]!), look, undefined, frames[last]!.c2), { intro: frames.map((_, i) => i), loop: [last] }, ms, look, { begin: 0, on: 0, letters: LETTERS.takeoff, end, sheets: SHEETS }, limit))
}

/**
 * Where on a film strip each of `n` frames goes, so that from any frame to the next one shown is but
 * a few places. The browser paints a strip some way ahead of what shows, and no further: when a
 * strip jumps to a frame that isn't painted yet, it drops the whole picture, whatever else moves in
 * it, and asks the page for a new one. In the order they are numbered, a loop jumped the whole
 * strip each time it came round, and the dance at every turn.
 *
 * `shown` is every frame shown, in order (one that goes round ends as it begins). Frames shown one
 * after the other are neighbours; laid out by how many neighbours apart they are from one of them (Cuthill
 * and McKee's way with matrices), neighbours end up close. The best start of them all is taken, if it isn't given (`from`).
 */
export function arrange(n: number, shown: number[][], from?: number): number[] {
  const next = Array.from({ length: n }, () => new Set<number>())
  for (const order of shown) {
    for (let i = 1; i < order.length; i++) {
      const [a, b] = [order[i - 1]!, order[i]!]
      if (a === b) continue
      next[a]!.add(b)
      next[b]!.add(a)
    }
  }
  const links = next.map(s => [...s].sort((a, b) => next[a]!.size - next[b]!.size || a - b))
  let best = Array.from({ length: n }, (_, i) => i)
  const reach = (at: number[]) => {
    let far = 0
    let sum = 0
    for (let a = 0; a < n; a++) {
      for (const b of links[a]!) {
        const d = Math.abs(at[a]! - at[b]!)
        if (d > far) far = d
        sum += d
      }
    }
    return far * 1e6 + sum
  }
  let least = from === undefined ? reach(best) : Infinity
  for (let start = from ?? 0; start < (from === undefined ? n : from + 1) && least >= 2e6; start++) {
    const at = new Array<number>(n).fill(-1)
    const list = [start]
    at[start] = 0
    // what has no link to the rest (a frame never shown) goes last
    for (let k = 0; k < n; k++) {
      if (k === list.length) {
        const left = at.indexOf(-1)
        at[left] = list.length
        list.push(left)
      }
      for (const b of links[list[k]!]!) {
        if (at[b] !== -1) continue
        at[b] = list.length
        list.push(b)
      }
    }
    const r = reach(at)
    if (r < least) {
      least = r
      best = at
    }
  }
  return best
}


type Film = { /** Whether it lies over others that are to be seen around it: then it has no background. */ bare?: boolean; strips: string[]; /** What is the same in every frame, drawn once. */ still?: string; /** How it is written where each drawing has a way of its own. */ own?: Own; /** The glow of what moves in it, by itself, where that is apart from what stands still (see `Lane`): then only so much of the box is lit anew with each picture. */ stir?: string; step: number; /** The scale it is drawn at; `place` is that as a transform, and what is in it is moved to its place by `inner` (see `whole`). */ fit: number; place: string; inner: string; w: number; h: number; x0: number; glow: string }
/** What one drawing has that holds the frames `has`: what stands still in it, what of each frame does not, and what only fades. */
type Drawn = { still: string; strips: string[]; veils?: Veil[]; /** Instead of `strips`: some rows on strips of their own, that change less often than the frames do. */ lanes?: Lane[] }
/** Its pictures, and which of them each frame has that is drawn. */
type Lane = { of: number[]; strips: string[] }
/**
 * Where most of a picture stands still, or fades behind the flock: what is the same in the few frames that a drawing holds is written once in that one, and
 * that is far more than what is the same in all of them. `fill`: where each drawing begins, if one is to have no more than `most` characters
 * for its frames and the `spare` ones after them.
 */
type Own = { write: (has: number[]) => Drawn; fill: (most: number, spare: number) => number[] }

/** Cuts `n` frames so: `open` begins to reckon a drawing from a frame on, and gives what it has come to with each frame more. `round`: after the last comes the first. One begins at each of `must` in any case. */
function filled(n: number, open: (from: number) => (frame: number) => number, round: boolean, must: number[] = []) {
  return (most: number, spare: number): number[] => {
    const cuts = [0]
    for (let a = 0; ; ) {
      const add = open(a), stop = must.find(m => m > a) ?? n
      let b = a
      for (let i = a; i < n + spare; i++) {
        if (i >= n && !round) { b = n; break }
        if (add(i % n) > most) break
        b = Math.max(b, i - spare + 1)
      }
      b = Math.min(Math.max(b, a + spare + 1), stop)
      if (b >= n) return cuts
      cuts.push((a = b))
    }
  }
}

/** Frames, by their lines, written so that what is the same in all of them is written once, each group of it placed by itself. */
function once(its: string[][], c2: number, at: (y: number) => number): { still: string; strips: string[] } {
  let still = ''
  const strips = its.map(() => ''), rows = its.reduce((n, ls) => Math.max(n, ls.length), 0)
  for (let y = 0; y < rows; y++) {
    const row = its.map(ls => ls[y] ?? ''), first = row[0]!
    if (row.every(l => l === first)) {
      still += scattered(first, c2, at(y))
      continue
    }
    const stays = [...first].map((ch, c) => (row.every(l => l[c] === ch) ? ch : ' '))
    still += scattered(stays.join(''), c2, at(y))
    row.forEach((l, k) => (strips[k] += textLine([...l].map((ch, c) => (stays[c] === ch ? ' ' : ch)).join(''), c2, at(y))))
  }
  return { still, strips }
}

/** A loop written so. Its frames follow each other in the order they are numbered. */
function ownOf(frames: string[], c2: number, top: number): Own {
  const lines = frames.map(f => f.split('\n')), n = frames.length, rows = lines.reduce((m, ls) => Math.max(m, ls.length), 0)
  /** What is not as it was in the frame before: each place as a number, by rows of 1000. */
  const turned = lines.map((ls, i) => {
    const was = lines[(i + n - 1) % n]!, list: number[] = []
    for (let y = 0; y < rows; y++) {
      const [a, b] = [ls[y] ?? '', was[y] ?? '']
      if (a !== b) for (let c = Math.max(a.length, b.length) - 1; c >= 0; c--) if ((a[c] ?? ' ') !== (b[c] ?? ' ')) list.push(y * 1000 + c)
    }
    return list
  })
  const at = (y: number) => top + (y + 1) * LINE_H - 3
  const all = lines[0]!.reduce((m, l, y) => m + scattered(l, c2, at(y)).length, 0)
  const open = () => {
    const places = new Set<number>(), touched = new Set<number>()
    let held = 0
    return (frame: number) => {
      if (held++) for (const place of turned[frame]!) { places.add(place); touched.add(Math.floor(place / 1000)) }
      return all + held * (places.size * PLACE + touched.size * ROW + 45)
    }
  }
  return { write: has => once(has.map(i => lines[i]!), c2, at), fill: filled(n, open, true) }
}
/** What a place that changes costs in each frame of a drawing, and a row that has any: about so many characters, spaces and all. */
const PLACE = 1.6, ROW = 60

const films = new WeakMap<string[], { glow: number; film: Film }>()

/**
 * A loop's frames without the characters that are the same in every one of them (specks that stand still, say), and
 * those by themselves. A speck that something passes over now and then counts as standing still, too: it stays under
 * what covers it, where it can't be told. Written out frame after frame they made a third of some loops' weight, and what is
 * too heavy the app has not painted by the time it is to be seen.
 */
export function apartStill(frames: string[]): { moving: string[]; still: string } {
  if (frames.length < 2) return { moving: frames, still: '' }
  const split = frames.map(f => f.split('\n'))
  const still = Array.from({ length: Math.max(...split.map(rows => rows.length)) }, (_, r) =>
    Array.from({ length: Math.max(...split.map(rows => rows[r]?.length ?? 0)) }, (_, c) => {
      let speck = ''
      for (const rows of split) {
        const ch = rows[r]?.[c] ?? ' '
        if (ch === ' ') return ' '
        if (!speck || ch === '.' || ch === ',') speck = ch
      }
      const there = split.filter(rows => rows[r]![c] === speck).length
      return there === split.length || ((speck === '.' || speck === ',') && there * 2 >= split.length) ? speck : ' '
    }))
  const moving = split.map(rows => rows.map((line, r) => (still[r]?.some(ch => ch !== ' ') ? [...line].map((ch, c) => (still[r]![c] === ch ? ' ' : ch)).join('') : line)).join('\n'))
  return { moving, still: still.map(row => row.join('').trimEnd()).join('\n') }
}

/** A loop's frames as SVG text, and how they lie in the box; worked out once. `stands`: the lines of what stands still in them, where that is known. */
/** `middle`: the column its rows are placed by, doubled (see `centerOf`); its own if not given. */
function film(frames: string[], look: SvgLook, stands?: string[], middle?: number): Film {
  const known = films.get(frames)
  if (known && known.glow === look.glow) return known.film
  const rows = frames.reduce((n, f) => Math.max(n, f.split('\n').length), 1)
  const cols = frames.reduce((n, f) => Math.max(n, ...f.split('\n').map(l => l.length)), 1)
  const pad = 6
  const c2 = middle ?? centerOf(frames), lay = layOf(cols, rows)
  const { moving, still } = stands ? { moving: frames.map(f => f.split('\n').map((l, r) => (stands[r]?.trim() ? [...l].map((ch, c) => (ch === stands[r]![c] ? ' ' : ch)).join('') : l)).join('\n')), still: stands.join('\n') } : apartStill(frames)
  const written = (f: string, line = textLine) => f.split('\n').map((l, y) => line(l, c2, pad + (y + 1) * LINE_H - 3)).join('')
  const stood = written(still, scattered), full = !stands && stood.length > DENSE
  const made: Film = {
    strips: full ? frames.map(() => '') : moving.map(f => written(f)),
    ...(full ? { own: ownOf(frames, c2, pad) } : { still: stood }),
    ...lay.by(c2),
    glow: lay.glow(look.glow),
  }
  films.set(frames, { glow: look.glow, film: made })
  return made
}

/** How a grid lies in the box: `by`, with its rows placed by a column (doubled), and the glow of all of it, or of one area. */
function layOf(cols: number, rows: number) {
  const pad = 6, w = cols * CHAR_W + pad * 2, h = rows * LINE_H + pad * 2
  const fit = Math.round(Math.min(FRAME.width / w, FRAME.height / h) * 512) / 512 // (exactly held: see `whole`)
  const by = (c2: number) => {
    const x0 = -(pad + (c2 * CHAR_W) / 2), tx = (FRAME.width - w * fit) / 2 - x0 * fit, ty = (FRAME.height - h * fit) / 2
    return { step: FRAME.height / fit, fit, place: `scale(${fx(fit, 9)})`, inner: ` transform="translate(${fx(tx / fit, 4)} ${fx(ty / fit, 4)})"`, w, h, x0 }
  }
  // (all of the box, told in what `place` makes of it: `inner` comes after. What lies outside is not drawn at all. Above and below it
  // ends with the box: there the frames before and after lie, whose glow is not to be seen in this one.)
  const all = { x: -40, y: 0, w: FRAME.width / fit + 80, h: FRAME.height / fit }
  const glow = (strength: number, area?: Area) => {
    if (!area) return glowOf(strength, w / 40, all)
    const far = (w / 40) * 3, left = (FRAME.width / fit - w) / 2 + pad, over = (FRAME.height / fit - h) / 2 + pad, [r0, r1, c0, c1] = area
    const x = Math.max(all.x, left + c0 * CHAR_W - far), y = Math.max(0, over + r0 * LINE_H - far)
    return glowOf(strength, w / 40, { x, y, w: Math.min(all.x + all.w, left + c1 * CHAR_W + far) - x, h: Math.min(all.h, over + r1 * LINE_H + far) - y })
  }
  return { by, glow }
}

/** How many frames a drawing plays on for after its turn, if the next one's turn is as long. */
const spareOf = (ms: number, dense?: boolean) => Math.ceil((dense ? BRIEF.hand + BRIEF.spare : HAND + SPARE) / ms)

/**
 * The same order, with as much of the loop played along with the intro that the one goes over into the other in the midst of a drawing's turn,
 * and in the first one that is long enough for whatever goes on around a hand-over to be over by then, and not to have begun again. Where none is, in the
 * midst of the longest, but not before what the intro ended in is over: so what goes on just then is the same in both.
 */
function joined({ intro, loop }: Play, partOf: (frame: number) => number, ms: number, spare: number, dense: boolean): Play {
  if (!intro.length) return { intro, loop }
  const turns = turnsOf(loop, partOf, dense ? spare : 0), before = spare + Math.ceil(LATER / ms), after = Math.ceil(AHEAD / ms) + 1, long = (t: Turn) => t.to - t.from
  if (turns.length === 1 && turns[0]!.part === partOf(intro[intro.length - 1]!)) return { intro, loop }
  const good = turns.find(t => long(t) > before + after)
  const later = turns.filter(t => t.from + (long(t) >> 1) >= before), turn = good ?? (later.length ? later : turns).reduce((a, b) => (long(b) > long(a) ? b : a))
  let at = good ? turn.from + before : turn.from + (long(turn) >> 1)
  while (at < before) at += loop.length
  return { intro: [...intro, ...Array.from({ length: at }, (_, i) => loop[i % loop.length]!)], loop: loop.map((_, i) => loop[(at + i) % loop.length]!) }
}

/** Which of the drawings that begin with the frames `cuts` has a frame, of `n`. */
function partIn(cuts: number[], n: number) {
  const of = new Uint16Array(n)
  cuts.forEach((from, k) => of.fill(k, from))
  return (frame: number) => of[frame]!
}

/**
 * Where in the pile each of `n` drawings lies, from the bottom up. The app loads them in that order, and starts the clock of each as it does: with some forty
 * of them, that of the last up to three quarters of a second after that of the first. Piled up in the order of their frames, a loop hopped by all of that
 * each time it came round, and that was often just after a landing. So those that hand over to each other lie close together (see `arrange`), and next to the
 * flight what it lands in: that is the topmost of a loop, and the last one of a flight is its lowest. (So it is, too, when the pane opens on a loop: with what is
 * seen first loaded first, the next ones came on up to a second late, as the page was still busy with all the others.)
 */
function piled(n: number, turns: { intro: Turn[]; loop: Turn[] }, lead: number, when: Plan, ms: number): number[] {
  if (n < 2) return [0]
  const { intro, loop } = turns, flies = when.end !== undefined, on = Math.max(0, Math.floor(((when.on ?? 0) - when.begin) / ms))
  const next = loop[0]!, last = intro[intro.length - 1] ?? next
  const seen = (on < lead ? intro.find(t => t.to > on) : loop.find(t => t.to > (on - lead) % loop[loop.length - 1]!.to)) ?? next
  const at = arrange(n, [[...intro, next].map(t => t.part), [...loop, next].map(t => t.part)], (flies ? last : seen).part)
  return flies ? at : at.map(k => n - 1 - k)
}

/** One of the `of` drawings of a loop: that with its frames `from` up to `to`, the `p`th from the bottom of the pile (and so is `part` in `turnsIn`). */
function loopPart(f: Film, play: Play, turnsIn: { intro: Turn[]; loop: Turn[] }, ms: number, look: SvgLook, when: Plan, { from: first, to: end, of, nth: after, sheets: most = 1 }: { from: number; to: number; of: number; /** Which of those that go up together it is, where it has no turn to tell. */ nth?: number; /** See SHEETS. */ sheets?: number }, p: number, dense?: boolean): Drawing {
  const hand = handOf(dense), least = spareOf(ms, dense)
  /** What it draws: its own frames, and those it plays on with. */
  const has = Array.from({ length: end - first }, (_, i) => first + i)
  const nth = new Map(has.map((frame, i) => [frame, i]))
  let place: number[] = [] // of its frames on the strip: see `arrange`
  /** Slides the strip to a frame; HOME, where the other of the two orders has it. */
  const HOME = -1
  const move = (frame: number) => `transform:translateY(calc(var(--y)*${frame === HOME ? 0 : -place[nth.get(frame)!]!}px))`
  /** The same in the intro, at a moment of it: thrown to the side by so much, in whole NUDGEs. */
  const moved = ([frame, t]: [number, number]) => {
    const [x, y] = (when.thrown?.[Math.round(t / ms)] ?? [0, 0]).map(d => Math.round(d / NUDGE)) as [number, number]
    // (all of them written alike, so that the browser takes them for one kind of move)
    const way = (n: number) => (n ? `var(--e${Math.abs(n)})*${Math.sign(n)}` : '0px')
    return when.thrown?.length ? `transform:translate(calc(${way(x)}),calc(var(--y)*${frame === HOME ? 0 : -place[nth.get(frame)!]!}px + ${way(y)}))` : move(frame)
  }
  // (A scene's drawings wait in their place, not to be seen at all: with a move of their own around the strips' the browser shows those half a pixel off, and that is soft.
  // They are painted all the same, for this is known to change.)
  const show = (on: number) =>
    when.holds ? (on === RISES || on === FALLS ? `opacity:${on === RISES ? FAINT : 1};animation-timing-function:linear` : `opacity:${on === WAITS ? 0 : on}`)
      : on === WAITS ? `opacity:1;transform:translateX(${ASIDE}px)`
      : on === RISES || on === FALLS ? `opacity:${on === RISES ? FAINT : 1};transform:translateX(0px);animation-timing-function:linear`
      : `opacity:${on};transform:translateX(0px)`
  const length = play.loop.length * ms
  const lead = play.intro.length * ms

  /** When this drawing shows what, over one of the two orders, and which of its frames follow each other while it is seen. */
  const marks = (order: number[], cyclic: boolean) => {
    const turns = cyclic ? turnsIn.loop : turnsIn.intro
    const mine = turns.map((t, i) => ({ ...t, i })).filter(t => t.part === p)
    const moves: [number, number][] = []
    const shows: [number, number][] = []
    const runs: number[][] = []
    let comes = 0 // when it is there for the first time, not counting what it plays on with from the end of a round
    const round = cyclic && turns.length > 1
    const whole = order.length * ms
    const lasts = (t: Turn) => (t.to - t.from) * ms
    /** The turns after its `i`th, up to its next one: each with how long after the end of the `i`th it begins, and its end. */
    const until = (i: number) => {
      const list: { part: number; from: number; to: number }[] = []
      for (let j = i + 1, gone = 0; j < i + turns.length + (round ? 1 : 0); j++) {
        const t = turns[j] ?? (round ? turns[j - turns.length] : undefined)
        if (!t) break
        list.push({ part: t.part, from: gone, to: (gone += lasts(t)) })
        if (t.part === p) break
      }
      return list
    }
    /** How many frames it plays on for after its `i`th turn: as many as there are to spare, and until what is to cover it then has come in; but no more than until it is on again. */
    const spare = (i: number) => {
      const list = until(i), end = list[list.length - 1]
      if (!end) return 0
      const most = Math.round((end.part === p ? end.from : end.to) / ms)
      let n = least
      for (const [j, t] of list.entries()) if (t.from < n * ms - 0.1 && t.part > (list[j - 1]?.part ?? p)) n = Math.max(n, Math.round(t.from / ms) + least)
      return Math.min(n, most)
    }
    /** Whether, after its `i`th turn, it may stay until the next: when that comes soon, and all that is seen until then covers it. */
    const stays = (i: number) => {
      const list = until(i), again = list[list.length - 1], more = spare(i) * ms
      return again?.part === p && again.from <= more + AHEAD + LATE && list.every(t => t.part >= p || t.to <= more + 0.1)
    }
    /** From `from` to `to` it comes, or goes. (Where the loop begins anew in the midst of that, at once: it can't be told in one go.) */
    const fade = (from: number, to: number, on: number) => {
      const split = to - from < 1 || (cyclic ? Math.floor(from / whole + 1e-9) !== Math.ceil(to / whole - 1e-9) - 1 : to > whole + 1e-6)
      if (!split) shows.push([from, on === 1 ? RISES : FALLS])
      shows.push([split && on === 1 ? from : to, on])
    }
    mine.forEach((t, k) => {
      const [from, to] = [t.from * ms, t.to * ms]
      const last = turns[t.i - 1] ?? (round ? turns[turns.length - 1] : undefined)
      const more = spare(t.i)
      // when it was seen before, and from then on has time to get to where it begins this time
      const was = mine[k - 1] ?? (round ? mine[mine.length - 1] : undefined)
      const left = was ? (was.to + spare(was.i)) * ms - (k ? 0 : whole) : -Infinity
      // It is there for a while before it is seen, to be painted: under the one whose turn it is until then, if that covers
      // it (as it does once it has come in itself: at once, if from under another, too), or off to the side. On top it then comes just in time; from under another it goes a little late.
      const before = turns[t.i - 2] ?? (round ? turns[t.i - 2 + turns.length] : undefined), softly = !!last && !!before && before.part < last.part
      const ahead = last ? Math.max(0, Math.min(dense ? AHEAD_DENSE : AHEAD, last.part > p && softly ? lasts(last) - (dense ? BRIEF.hand + BRIEF.spare : HAND + SPARE) : lasts(last), (from - left) / 2)) : 0
      if (!k) comes = from - ahead
      moves.push([!last ? from : was ? Math.min(left + (from - left > LONG_TURN ? LATER : LATE) + 10, from - ahead) : 0, order[t.from]!])
      const run = [...order.slice(t.from, t.to), ...Array.from({ length: cyclic ? more : Math.min(more, order.length - t.to) }, (_, j) => order[(t.to + Math.min(j, (when.holds ?? Infinity) - 1)) % order.length]!)]
      run.forEach((frame, j) => { if (j || (when.thrown && !cyclic)) moves.push([from + j * ms, frame]) })
      runs.push(run)
      if (!last) shows.push([0, 1])
      else if (!was || !stays(was.i)) {
        if (last.part < p) {
          shows.push([from - ahead, WAITS])
          fade(from, from + Math.min(hand, lasts(t)), 1)
        } else shows.push([from - ahead, 1])
      }
      const then = until(t.i), over = more * ms
      if (!then.length || stays(t.i)) return
      // what is on until it has played on: if that covers it, it stays a while longer, but no longer than it is covered
      const on = then.findIndex(n => n.to > over - 0.1), below = then.findIndex((n, j) => j >= on && n.part <= p)
      if (on >= 0 && then[on]!.part < p) fade(to + Math.max(0, over - hand), to + over, 0)
      // (and it is gone before it is there again for its next turn: see `ahead`)
      else shows.push([to + Math.min(over + (dense || then[Math.max(0, on)]!.to - over > LONG_TURN ? LATER : LATE), below < 0 ? Infinity : then[below]!.part === p ? (over + then[below]!.from) / 2 : then[below]!.from), 0])
    })
    if (cyclic && turns.length === 1 && runs[0]) runs[0].push(order[0]!)
    return { turns, moves, shows, runs, comes }
  }

  const loop = marks(play.loop, true)
  const intro = play.intro.length ? marks(play.intro, false) : null
  const runs = [...(intro?.runs ?? []), ...loop.runs]
  for (const frame of runs.flat()) if (!nth.has(frame)) nth.set(frame, has.push(frame) - 1)
  place = arrange(has.length, runs.map(run => run.map(frame => nth.get(frame)!)))
  const shared = of > 1
  const wait = lead
  const goes = play.loop.length > 1 && loop.moves.length > 0
  if (intro && !intro.moves.length) intro.moves.push([0, first])
  const sheets = when.thrown?.length ? 1 : Math.min(most, has.length)
  let css = ''
  // what an element does: its keyframes, played for so long, from the start of the order or after the intro
  const plays: { id: string; once?: number; names?: string[] }[] = []
  const give = (id: string, once: number | undefined, h: { still?: string; keys?: string }) => {
    if (h.keys) {
      css += `@keyframes ${id}{${h.keys}}`
      plays.push({ id, once })
    } else if (h.still) css += `#${id}{${h.still}}`
  }
  const strips = Array.from({ length: sheets }, () => '')
  const drawn: Drawn = f.own?.write(has) ?? { still: f.still ?? '', strips: has.map(frame => f.strips[frame]!) }, veils = drawn.veils ?? []
  /** Where a sheet lies, and when it is to be seen, over one of the two orders: `then` is what is shown after that. */
  const sheet = (id: string, k: number, marks: [number, number][], then: [number, number][], length: number, cyclic: boolean, once?: number, lane?: Lane) => {
    const at = (frame: number) => (lane ? lane.of[nth.get(frame)!]! : place[nth.get(frame)!]!), on = (frame: number) => at(frame) % sheets === k, spot = (frame: number) => Math.floor(at(frame) / sheets), all = [...marks, ...then]
    const lies: [number, number][] = [], seen: [number, number][] = []
    marks.forEach(([t, frame], i) => {
      const next = on(frame) ? frame : (all.slice(i).find(([, f]) => on(f)) ?? marks.find(([, f]) => on(f)))?.[1]
      lies.push([t, next === undefined ? 0 : spot(next)])
      // (of many strips only those whose turn is next lie there, too faint to see: each of them has to be drawn)
      seen.push([t, on(frame) ? 1 : sheets === SHEETS || [1, 2].some(n => on((all[i + n] ?? marks[i + n - marks.length] ?? marks[0]!)[1])) ? FAINT : 0])
    })
    // (only where something changes)
    const changes = (of: [number, number][]) => of.filter(([, v], i) => !i || v !== of[i - 1]![1])
    const ways: [string, { still?: string; keys?: string }][] = [
      [id, held(changes(lies), length, cyclic, n => `transform:translateY(calc(var(--y)*${-n}px))`, once && (goes ? 0 : lies[lies.length - 1]![1]))],
      [`${id}o`, held(changes(seen), length, cyclic, o => `opacity:${o}`, once && (goes ? 1 : seen[seen.length - 1]![1]))],
    ]
    const still = ways.map(([, h]) => h.still ?? '').filter(Boolean).join(';')
    if (still) css += `#${id}{${still}}`
    const moves = ways.filter(([, h]) => h.keys)
    for (const [name, h] of moves) css += `@keyframes ${name}{${h.keys}}`
    if (moves.length) plays.push({ id, once, names: moves.map(([name]) => name) })
  }
  if (sheets > 1) {
    const round = loop.moves.filter(([t]) => t < length - 0.1)
    for (const [l, lane] of (drawn.lanes ?? [undefined]).entries()) {
      for (let k = 0; k < sheets; k++) {
        const n = l * sheets + k
        if (intro) sheet(`i${n}`, k, intro.moves, round, lead, false, lead + TAIL, lane)
        if (goes) sheet(`r${n}`, k, round, round, length, true, undefined, lane)
        if (lane) strips[n] = lane.strips.map((strip, i) => (i % sheets === k ? `<g style="transform:translateY(calc(var(--y)*${Math.floor(i / sheets)}px))">${strip}</g>` : '')).join('')
      }
    }
  }
  if (intro) {
    if (!intro.shows.length || !intro.shows.some(([t]) => t <= 0)) intro.shows.push([0, 0])
    if (sheets < 2) give('i', lead + TAIL, held<[number, number]>(intro.moves.map(([t, frame]) => [t, [frame, t]]), lead, false, moved, [goes ? HOME : intro.moves[intro.moves.length - 1]![1], lead]))
    // one that has no part in what comes after stays out of sight then
    if (shared) give('a', lead + TAIL, held(intro.shows, lead, false, show, loop.moves.length ? 1 : 0))
  }
  if (sheets < 2 && goes) give('r', undefined, held(loop.moves, length, true, move))
  if (shared && (loop.moves.length || !intro?.runs.length)) give('b', undefined, loop.shows.length ? held(loop.shows, length, true, show) : { still: show(loop.moves.length ? 1 : 0) })

  if (!drawn.lanes) has.forEach((_, i) => (strips[place[i]! % sheets] += `<g style="transform:translateY(calc(var(--y)*${Math.floor(place[i]! / sheets)}px))">${drawn.strips[i]}</g>`))
  // The frames before and after the one that shows lie right above and under the box. Where there is room for a bit of them, this covers
  // them. (A clip would do, but what is in one is blurred at times: see `whole`.)
  const edges = [-FRAME.height, FRAME.height].map(y => `<rect x="${-FRAME.width}" y="${y}" width="${FRAME.width * 3}" height="${FRAME.height}" fill="${look.background}"/>`).join('')
  // The background comes in with the letters, not before them: when a busy page is late with those, what is under this shows a
  // little longer, and not an empty box. (Too faint to see, it is there from the start: what fades and moves has to have something in it.)
  const inside =
    `<g id="z"><g id="f"><g id="a"><g id="b">${f.bare ? '' : `<g fill-opacity="${FAINT}">${backdrop(look.background)}</g><g class="H">${backdrop(look.background)}</g>`}` +
    `<g transform="${f.place}"><g${f.glow ? ' filter="url(#g)"' : ''}><g>${veils.map(v => v.svg).join('')}${drawn.still ? `<g class="H"${f.inner}>${drawn.still}</g>` : ''}${drawn.lanes && f.stir ? '</g></g><g filter="url(#h)"><g>' : ''}${strips.map((strip, k) => `<g id="i${sheets > 1 ? k : ''}"><g id="r${sheets > 1 ? k : ''}"><g class="H"${f.inner}>${strip}</g></g></g>`).join('')}</g></g></g><g class="H">${edges}</g>` +
    `</g></g></g></g>`
  const still = lettering(look.ink) + apart('z') + whole(f.step, f.fit, Math.max(0, ...(when.thrown ?? []).flat().map(d => Math.round(Math.abs(d) / NUDGE)))) + css + veils.map(v => v.css).join('')
  // Laid out one drawing after another; of many, each a while before its first turn, which may be long after the change.
  const turn = intro?.turns.find(t => t.part === p)?.from ?? play.intro.length + (loop.turns.find(t => t.part === p)?.from ?? 0)
  const onWhen = after ?? [...new Set([...turnsIn.intro, ...turnsIn.loop].map(t => t.part))].indexOf(p)
  const letters = (at: number) => {
    const soon = when.on === undefined ? 0 : (when.letters ?? LETTERS.loop) + 90 * onWhen
    return Math.max(soon, of > 3 || when.end !== undefined ? at + turn * ms - SOON : 0)
  }
  const shown = [
    ...(intro?.turns ?? []).map(t => ({ ...t, round: false })),
    ...loop.turns.map(t => ({ ...t, from: t.from + play.intro.length, to: t.to + play.intro.length, round: true })),
  ].filter(t => t.part === p)
  const seen = (from: number, to: number) =>
    shown.some(t => {
      const n = t.round ? Math.max(0, Math.ceil((from - t.to * ms) / length)) * length : 0
      return t.from * ms + n <= to && t.to * ms + n >= from
    })
  // The pane opens on a loop that has not been round yet: what would play on from the end of a round waits for its own turn.
  const fresh = when.on === undefined && shared && !intro && turn > 0
  const drawing = (zero: number) => {
    const at = zero + when.begin
    const times =
      (fresh ? `#f{animation:f ${TAIL}ms step-end ${fx(Math.max(0, at + loop.comes), 1)}ms both}@keyframes f{0%{opacity:0}0.1%,to{opacity:1}}` : when.on === undefined ? (look.fade ? `#f{animation:f ${look.fade}ms ease-out both}@keyframes f{from{opacity:0}to{opacity:1}}` : '') : when.on === 0 ? over('f', zero, when.end === undefined ? undefined : zero + when.end) : faint('f', zero + when.on)) +
      (letters(at) > 0 ? later(Math.round(letters(at)), when.end === undefined ? undefined : zero + when.end + 40) : '') +
      plays.map(({ id, once, names = [id] }) => `#${id}{animation:${names.map(name => (once !== undefined ? `${name} ${fx(once, 1)}ms step-end ${fx(at, 1)}ms both` : `${name} ${fx(length, 1)}ms step-end ${fx(at + wait, 1)}ms infinite${wait ? '' : ' both'}`)).join()}}`).join('') + veils.map(v => v.plays(at)).join('')
    return root(`<style>${times}</style><style>${still}</style>`, f.glow + (drawn.lanes && f.stir ? f.stir : ''), inside)
  }
  return Object.assign(drawing, { seen })
}
