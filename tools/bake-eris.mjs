#!/usr/bin/env node
/*
 * Eris (`/avatar eris`), a goddess who changes her shape: small and whole, or so large that only half of her fits, and smoke in between.
 *
 * She is a model in 3D, all of it worked out here (nothing but Node is needed), drawn as shaded characters like the other avatars. Everything is
 * measured in heads: 1 is the height of hers, from the chin to the crown. x is to the right, y up, z toward us.
 *
 * What is solid (head, neck, body, arms, hands) is a few soft shapes that run into each other, looked for along a ray for each point (`solids`).
 * Her face is painted on that (`face`), by what she feels (`MOODS`). Her hair (`locks`) weighs nothing: every lock drifts by itself, and each part
 * of it does what the part before it did a moment ago. Below the knees her dress goes up in smoke (`hem`).
 */
export const COLS = 120, ROWS = 49, W = 560, H = 462
const TAU = Math.PI * 2 
/** The characters, and how much of its place each fills in three by five parts (measured, in hundredths): so one can be taken that is as light as what it stands for, and light where that is. */
const SIGNS = Object.entries({ " ": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ".": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 39, 0, 0, 0, 0], "'": [0, 9, 0, 0, 43, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0], ",": [0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 42, 0, 5, 15, 0], "-": [0, 0, 0, 0, 0, 0, 7, 32, 7, 0, 0, 0, 0, 0, 0], "~": [0, 0, 0, 0, 0, 1, 27, 34, 27, 0, 0, 0, 0, 0, 0], ":": [0, 0, 0, 0, 25, 0, 0, 13, 0, 0, 38, 0, 0, 0, 0], ";": [0, 0, 0, 0, 25, 0, 0, 13, 0, 0, 43, 0, 1, 19, 0], "\"": [5, 9, 5, 23, 40, 23, 1, 1, 1, 0, 0, 0, 0, 0, 0], "^": [0, 8, 0, 15, 47, 15, 16, 2, 16, 0, 0, 0, 0, 0, 0], "!": [0, 7, 0, 0, 47, 0, 0, 39, 0, 0, 26, 0, 0, 0, 0], "+": [0, 0, 0, 0, 22, 0, 23, 59, 23, 0, 19, 0, 0, 0, 0], "=": [0, 0, 0, 11, 16, 11, 27, 39, 27, 7, 10, 7, 0, 0, 0], "*": [0, 4, 0, 11, 50, 11, 13, 34, 13, 4, 2, 4, 0, 0, 0], "x": [0, 0, 0, 20, 3, 20, 7, 71, 7, 30, 21, 30, 0, 0, 0], "o": [0, 0, 0, 12, 33, 12, 47, 0, 47, 31, 33, 30, 0, 0, 0], "#": [0, 4, 4, 17, 45, 44, 43, 48, 37, 27, 26, 1, 0, 0, 0], "%": [5, 1, 3, 46, 40, 19, 23, 52, 32, 18, 28, 39, 0, 0, 0], "$": [1, 17, 1, 36, 47, 23, 15, 53, 30, 27, 51, 33, 0, 8, 0], "@": [1, 12, 2, 36, 30, 45, 45, 37, 47, 43, 30, 30, 10, 28, 10] }).map(([ch, parts]) => { const all = parts.reduce((n, x) => n + x, 0) / 1500; return { ch, all, off: parts.map(x => x / 100 - all) } })
const FULL = SIGNS.reduce((n, x) => Math.max(n, x.all), 0)
/** How light something looked, by the older reckoning (an even row of characters), as a share of the fullest. */
const STEPS = [0, 0.02, 0.05, 0.11, 0.16, 0.18, 0.22, 0.29, 0.34, 0.42, 0.62, 0.84, 1]
const plain = v => { const g = clamp(v, 0, 1) ** 0.92 * 12, i = Math.min(11, Math.floor(g)); return mix(STEPS[i], STEPS[i + 1], g - i) }
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const soft = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = a => Math.hypot(a[0], a[1], a[2])
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2))
/** Two distances as one shape: where they meet, they run into each other over `k`. */
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }

// ---- soft noise, for smoke ----
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z)
  const at = (i, j, k) => hash(X + i, Y + j, Z + k), l = (j, k) => mix(at(0, j, k), at(1, j, k), u)
  return mix(mix(l(0, 0), l(1, 0), v), mix(l(0, 1), l(1, 1), v), w)
}
const cloud = (x, y, z) => 0.55 * noise(x, y, z) + 0.3 * noise(2.1 * x + 7, 2.1 * y, 2.1 * z) + 0.15 * noise(4.3 * x, 4.3 * y + 3, 4.3 * z)

/** A place of its own with three directions: to the right, up, toward us; turned by yaw (to the right), pitch (up) and roll (leaning to the right). */
function frame(o, yaw = 0, pitch = 0, roll = 0, base = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
  const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)]
  const turn = ([x, y, z]) => { let a = [x * cr + y * sr, -x * sr + y * cr, z]; a = [a[0], a[1] * cp + a[2] * sp, -a[1] * sp + a[2] * cp]; a = [a[0] * cy + a[2] * sy, a[1], -a[0] * sy + a[2] * cy]; return add(add(base[0].map(q => q * a[0]), base[1], a[1]), base[2], a[2]) }
  const axes = [turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1])]
  return { o, axes, in: p => { const d = add(p, o, -1); return [dot(d, axes[0]), dot(d, axes[1]), dot(d, axes[2])] }, out: p => add(add(add(o, axes[0], p[0]), axes[1], p[1]), axes[2], p[2]), way: p => add(add(axes[0].map(q => q * p[0]), axes[1], p[1]), axes[2], p[2]) }
}

// ---- shapes: how far a point is from them ----
const egg = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], a = Math.hypot(x / r[0], y / r[1], z / r[2]), b = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return b < 1e-6 ? -Math.min(...r) : (a * (a - 1)) / b }
/** A limb from `a` to `b`, `r` thick at one end and `q` at the other. */
const limb = (p, a, b, r, q) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], h = clamp(dot(ap, ab) / (dot(ab, ab) || 1)); return Math.hypot(ap[0] - ab[0] * h, ap[1] - ab[1] * h, ap[2] - ab[2] * h) - mix(r, q, h) }
/** What lies between the places of a list, by the first number of each. */
function along(list) { return (y, k) => { let i = 0; while (i < list.length - 2 && y < list[i + 1][0]) i++; const a = list[i], b = list[i + 1], t = soft(clamp((a[0] - y) / (a[0] - b[0])), 0, 1); return mix(a[k], b[k], t) } }

const near = (x, y, a, b, w, h) => Math.exp(-(((x - a) / w) ** 2) - ((y - b) / h) ** 2)
/** What the skull and jaw alone do not give: how far her face stands out from them (or lies in) at a place of it, in heads. Everything is soft: it is the light on it that draws her. */
function relief(x, y, M) {
  const a = Math.abs(x), s = x < 0 ? 0 : 1, smile = M.smile[s], up = 0.018 * smile, gap = M.parts
  let d = -0.075 * near(a, y, 0.128, 0.03, 0.082, 0.062) // where the eyes lie
  d += 0.034 * near(a, y, 0.135, 0.008, 0.062, 0.04) // the eyes under their lids
  d += 0.02 * near(a, y, 0.15, 0.135, 0.11, 0.03) - 0.012 * near(x, y, 0, 0.1, 0.035, 0.04) // the brow
  d += 0.03 * near(a, y, 0.215, -0.085 + 0.4 * up, 0.075, 0.055) - 0.032 * near(a, y, 0.205, -0.225, 0.075, 0.09) // high cheekbones, and hollow below
  d += 0.085 * Math.exp(-((x / mix(0.03, 0.04, soft(-y, -0.05, 0.12))) ** 2)) * soft(y, -0.185, -0.12) * (1 - soft(y, -0.08, 0.14)) // the nose: a fine ridge
  d += 0.028 * near(x, y, 0, -0.135, 0.032, 0.03) + 0.03 * near(a, y, 0.046, -0.15, 0.022, 0.022)
  const c = MOUTH + up * 2 * (a / 0.11) ** 1.6 // the line between her lips
  d += 0.036 * near(a, y, 0.02, c + 0.026 + 0.012 * gap, 0.062, 0.021) + 0.042 * near(x, y, 0, c - 0.032 - 0.03 * gap, 0.065, 0.024)
  d -= 0.03 * near(x, y, 0, c, 0.1, 0.01 + 0.012 * gap) + 0.026 * near(x, y, 0, c - 0.082 - 0.03 * gap, 0.07, 0.024) + 0.012 * near(a, y, 0.125, c + up, 0.02, 0.022)
  d += 0.028 * near(x, y, 0, -0.44, 0.07, 0.05)
  return d
}
const MOUTH = -0.272
/** Her head: the skull, a narrow jaw, a pointed chin, and her face on that. */
function headOf(q, M) {
  let d = egg(q, [0, 0.12, -0.08], [0.345, 0.385, 0.41])
  d = melt(d, egg(q, [0, -0.1, 0.06], [0.285, 0.34, 0.255]), 0.14)
  d = melt(d, limb(q, [0, -0.38, 0.17], [0, -0.42, 0.18], 0.085, 0.07), 0.16)
  if (q[2] > 0 && d < 0.2) d = (d - relief(q[0], q[1], M) * soft(q[2], 0.02, 0.16)) * 0.72
  return d
}

/**
 * How she looks. brow: how far the inner ends are drawn down (-1 raised, 1 cross), for the brow on the left and that on the right as we see it; arch: how high each rises;
 * open: how far her eyes are; gaze: where she looks; smile: the corners of her mouth, each; parts: how far it is open.
 */
export const MOODS = {
  playful: { brow: [0.35, 0], arch: [0.35, 1.1], open: [0.75, 0.9], gaze: [0.3, -0.1], smile: [0.55, 1.1], parts: 0.5 },
  interested: { brow: [-0.1, -0.25], arch: [0.7, 0.9], open: [1, 1], gaze: [0.35, 0.1], smile: [0.45, 0.6], parts: 0 },
  annoyed: { brow: [1, 0.8], arch: [0.15, 0.7], open: [0.6, 0.66], gaze: [0, -0.05], smile: [-0.6, -0.45], parts: 0 },
  bored: { brow: [-0.05, -0.1], arch: [0.3, 0.45], open: [0.45, 0.45], gaze: [-0.5, -0.35], smile: [-0.3, -0.25], parts: 0 },
  thoughtful: { brow: [0.3, -0.2], arch: [0.4, 1], open: [0.8, 0.95], gaze: [0.6, 0.6], smile: [0.1, 0.3], parts: 0 },
}
/** What her skin is like at a place of her head: how light by itself (1: bare skin), and how much light reaches it. Brows, lashes, irises and lips are darker; hollows get less light. */
function face([x, y, z], M, small) {
  if (z < 0.05) return [1, 1]
  const s = x < 0 ? 0 : 1, sign = s ? 1 : -1, a = Math.abs(x), by = small ? 1.5 : 1
  let v = 1, air = 1
  air *= 1 - 0.2 * near(a, y, 0.075, 0.05, 0.05, 0.045) // under the brow
  air *= 1 - 0.55 * near(x, y, 0, -0.178, 0.05, 0.016) // under the nose
  const c0 = MOUTH + 0.036 * M.smile[s] * Math.min(1.2, a / 0.11) ** 1.6
  air *= 1 - 0.3 * near(x, y, 0, c0 - 0.088 - 0.03 * M.parts, 0.06, 0.02) // under the lower lip
  // brows: soft at the nose, fullest a third along, thin at the end
  const u = (a - 0.052) / 0.225
  if (u > -0.1 && u < 1.1) {
    const low = 0.132 - 0.036 * M.brow[s], line = mix(low, 0.135, soft(u, 0, 0.75)) + (0.018 + 0.042 * M.arch[s]) * Math.sin(Math.PI * clamp(u) ** 1.3 * 0.86), thick = by * 0.021 * (0.55 + 0.6 * soft(u, 0, 0.3)) * (1 - 0.72 * soft(u, 0.45, 1))
    v = Math.min(v, 1 - 0.97 * soft(u, -0.08, 0.14) * (1 - soft(u, 0.96, 1.08)) * (1 - soft(Math.abs(y - line), thick * 0.75, thick * 1.6)))
  }
  // eyes: almonds, their outer ends higher; the upper lid's edge dark with lashes, that run on beyond it
  const e = (a - 0.137) / 0.097, open = M.open[s], mid = -0.002 + 0.018 * e, lens = Math.max(0, 1 - e * e), up = mid + 0.062 * open * lens ** 0.55 * (1 - 0.12 * e), down = mid - 0.033 * lens ** 0.75
  if (Math.abs(e) < 1.6) {
    if (Math.abs(e) < 1 && y < up && y > down) {
      const r = Math.hypot(a - 0.137 - sign * M.gaze[0] * 0.034, (y - mid - 0.014 - 0.012 * M.gaze[1])) / 0.041
      v = small ? 0.1 : mix(0.02, 1.1, soft(r, 0.85, 1.05)); air = 1 - 0.2 * soft(y, up - 0.015, up) // the lid's shade on it
    }
    const lash = 0.028 * Math.max(0, e - 0.75), thick = by * 0.015 * (0.75 + 0.6 * soft(e, -0.6, 0.8)) * (1 - soft(e, 1, 1.42))
    if (e > -1.03 && e < 1.42) v = Math.min(v, mix(0, 1, soft(Math.abs(y - up - 0.006 - lash), thick, thick * 2.1)))
    if (!small && Math.abs(e) < 0.96) { v = Math.min(v, 1 - 0.35 * (1 - soft(Math.abs(y - down), 0.003, 0.012))); v = Math.min(v, 1 - 0.16 * bump(y, up + 0.034 - 0.004 * e, 0.0095) * soft(lens, 0, 0.5)) } // the lower lid, and the fold above
  }
  // lips: full, the upper one with a bow, darker than her skin; the line between them darkest
  const w = 0.108 + 0.016 * Math.max(0, ...M.smile), m = (x - 0.01 * (M.smile[1] - M.smile[0])) / w
  if (Math.abs(m) < 1.05) {
    const lens2 = Math.max(0, 1 - m * m), gap = 0.026 * M.parts * lens2 ** 0.7, top = c0 + gap * 0.6 + 0.041 * lens2 ** 0.8 * (1 - 0.25 * bump(m, 0, 0.14)) * (1 - 0.15 * Math.abs(m)), low = c0 - gap - 0.05 * lens2 ** 0.62
    if (y < top + 0.004 && y > low - 0.004) {
      const lip = y > c0 ? 0.2 : 0.34, edge = soft(Math.min(top - y, y - low), -0.004, 0.006)
      v = mix(1, small ? 0.3 : lip, edge)
      if (y < c0 + gap * 0.6 && y > c0 - gap) v = M.parts > 0.25 ? 0.96 : 0.1
      v = Math.min(v, mix(0.08, 1, soft(Math.min(Math.abs(y - c0 - gap * 0.6), Math.abs(y - c0 + gap)), 0.004, 0.011)))
    }
  }
  return [v, air]
}

/** Her body from the neck down, upright: how far down, half as wide, half as deep, and how far it bends to the side and forward there (times the pose's `sway`, `arch`). */
const TRUNK = along([[0.1, 0.16, 0.16, 0, 0], [-0.1, 0.2, 0.17, 0, 0], [-0.26, 0.4, 0.2, 0, 0], [-0.5, 0.76, 0.25, 0, 0], [-0.95, 0.62, 0.34, 0.02, 0.05], [-1.45, 0.45, 0.3, 0.05, 0.08], [-1.95, 0.36, 0.26, 0, 0.02], [-2.65, 0.58, 0.4, -0.22, -0.08], [-3.3, 0.55, 0.42, -0.24, -0.04], [-4.6, 0.4, 0.35, -0.05, 0.05], [-5.6, 0.36, 0.33, 0.1, 0], [-7.6, 0.6, 0.5, 0, -0.2]])

const ARM = [1.42, 1.28], HAND = 0.36
/** Where the elbow is, from the shoulder and the wrist, out toward `pole`; a wrist out of reach is drawn in. */
function elbowOf(S, wrist, pole) {
  const d = add(wrist, S, -1), l = Math.min(len(d), (ARM[0] + ARM[1]) * 0.985), a = unit(d), x = (ARM[0] ** 2 - ARM[1] ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, ARM[0] ** 2 - x * x)), o = unit(add(pole, a, -dot(pole, a)))
  return { elbow: add(add(S, a, x), o, h), wrist: add(S, a, l) }
}
/** A hand: long and fine. `way`: where it points, `palm`: where its palm faces; curl: how far each finger is bent (index first), fan: how far they are apart. */
function handOf(wrist, { way, palm, curl = [0.3, 0.35, 0.45, 0.55], fan = 0.16, thumb = 0.6, long = 1 }, side) {
  const f = unit(way), n = unit(add(palm, f, -dot(palm, f))), b = cross(n, f).map(x => x * side), parts = [], at = (k, u) => add(add(wrist, f, k), b, u)
  parts.push([at(0.02, 0), at(HAND, 0.055), 0.085, 0.07], [at(0.02, 0), at(HAND, -0.055), 0.085, 0.066])
  curl.forEach((c, i) => {
    let p = at(HAND * (1 - 0.05 * Math.abs(i - 1)), 0.105 - 0.07 * i), g = c * 0.6
    const o = (1.5 - i) * fan, l = [0.21, 0.23, 0.215, 0.17][i] * long
    for (let k = 0; k < 3; k++) { const v = unit(add(add(f.map(x => x * Math.cos(g)), n, Math.sin(g)), b, o * Math.cos(g))), q = add(p, v, l * [1, 0.8, 0.75][k]); parts.push([p, q, [0.044, 0.038, 0.032][k], [0.038, 0.032, 0.014][k]]); p = q; g += c * [0.9, 0.7, 0][k] }
  })
  let p = at(0.08, 0.07), v = unit(add(add(f, b, 0.9), n, thumb * 0.6))
  for (const [l, r] of [[0.19, 0.045], [0.17, 0.036]]) { const q = add(p, v, l * long); parts.push([p, q, r, r * 0.75]); p = q; v = unit(add(v, f, 0.5)) }
  return parts
}

/**
 * All that is solid of her in a pose, as a few shapes, each with what it is made of. A pose: neck: where her neck comes out of the body; body, head: how those are turned (yaw, pitch, roll);
 * sway, arch: how much her body bends; arms (the one at the left as we see it first): wrist: where that is, pole: where the elbow points, hand, up: how high the shoulder is drawn.
 */
function solids(P, M) {
  const B = frame(P.neck, ...P.body), at = P.look ?? [0, 0, 0], neck = B.out([0, 0, 0]), over = B.way([0.1 * at[0], 0.52, 0.16 + (P.juts ?? 0)]), Hd = frame(add(neck, over), ...P.head)
  const spine = q => { const y = clamp(q[1], -7.6, 0.1); return [q[0] - TRUNK(y, 3) * P.sway, q[2] - TRUNK(y, 4) * P.arch] }
  const all = [], shoulders = P.arms.map((A, k) => { const side = k ? 1 : -1, S = B.out([side * 0.73, -0.58 + (A.up ?? 0), 0]), { elbow } = elbowOf(S, A.wrist, A.pole); return [S, add(S, add(elbow, S, -1), 0.3), B.out([side * 0.2, -0.22, -0.04])] })
  all.push({ kind: 'head', c: Hd.out([0, 0, 0]), r: 0.62, d: p => headOf(Hd.in(p), M) })
  const throat = Hd.out([0, -0.2, -0.12])
  all.push({ kind: 'skin', c: add(neck, over, 0.4), r: 0.75, d: p => limb(p, B.out([0, -0.15, -0.02]), throat, 0.15, 0.122) })
  all.push({
    kind: 'body', c: B.out([0, -3.4, 0]), r: 4.4,
    d: p => {
      const q = B.in(p), [x, z] = spine(q), y = clamp(q[1], -7.6, 0.1), a = TRUNK(y, 1), b = TRUNK(y, 2), k = Math.hypot(x / a, z / b)
      let d = Math.max((k - 1) * Math.min(a, b) * 0.85, q[1] - 0.1, -7.6 - q[1])
      if (q[1] > -1.8 && q[1] < -0.3) for (const s of [-1, 1]) d = melt(d, egg([x, q[1], z], [s * 0.235, -1.0, 0.24], [0.235, 0.24, 0.2]), 0.12)
      if (q[1] > -1.3) for (const [S, arm, by] of shoulders) d = melt(melt(d, limb(p, S, arm, 0.17, 0.14), 0.16), limb(p, by, S, 0.1, 0.13), 0.12)
      return d
    },
  })
  const joints = P.arms.map((A, k) => {
    const side = k ? 1 : -1, S = B.out([side * 0.73 + TRUNK(-0.5, 3) * P.sway, -0.58 + (A.up ?? 0), 0]), { elbow, wrist } = elbowOf(S, A.wrist, A.pole)
    const mids = add(elbow, S, -1), belly = add(S, mids, 0.35)
    all.push({ kind: 'skin', arm: k, c: S.map((x, i) => (x + elbow[i]) / 2), r: ARM[0] / 2 + 0.25, d: p => melt(limb(p, S, elbow, 0.16, 0.105), limb(p, belly, elbow, 0.13, 0.1), 0.08) })
    all.push({ kind: 'skin', arm: k, c: wrist.map((x, i) => (x + elbow[i]) / 2), r: ARM[1] / 2 + 0.2, d: p => melt(limb(p, elbow, wrist, 0.1, 0.066), limb(p, add(elbow, add(wrist, elbow, -1), 0.12), add(elbow, add(wrist, elbow, -1), 0.45), 0.115, 0.09), 0.08) })
    const parts = handOf(wrist, A.hand, -side)
    all.push({ kind: 'hand', arm: k, c: add(wrist, unit(A.hand.way), 0.4), r: 0.75, d: p => { let d = 9; parts.forEach((l, i) => { const e = limb(p, ...l); d = i < 2 ? melt(d, e, 0.05) : Math.min(d, e) }); return d } })
    return { S, elbow, wrist }
  })
  return { all, B, Hd, spine, joints }
}

/** The light on her face, from above and to the left, softer than that on the rest. */
const KEY = unit([-0.42, 0.5, 0.8])
const SUN = unit([-0.78, 0.42, 0.42])
/** The halter's edge: at the throat, and from there down to under the arms. */
const NECK = x => -0.36 - 0.86 * Math.abs(x) ** 0.95

/**
 * Her hair: long locks that lie over one another, from the parting over her head to the sides and down, as if in slow water: they hang, but weigh nothing, so all of it drifts, bellies out
 * and lifts at the ends. Each part of a lock does what the part nearer the root did a moment ago. When she is cross it rises and spreads (`wild`).
 * side: which side it falls to; z: how far to the front its root is; low: how far from her it hangs, in heads; front: whether it falls before her shoulder.
 */
const HAIR = (() => {
  const R = rng(12), all = []
  const lock = (side, z, low, long, wide, own, front = 0) => all.push({ side, z, low, long, wide, own, front, tone: 0.8 + 0.4 * R(), p: R() * TAU, q: R() * TAU, slow: 0.8 + 0.5 * R(), z0: R(), up: R() * 2 - 1 })
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) lock(side, -0.42 + 0.05 * i, 0.3 + 0.2 * i + 0.08 * R(), 2.2 + 0.5 * R(), 0.24, 0.5)
    for (let i = 0; i < 4; i++) lock(side, -0.2 + 0.07 * i, 0.22 + 0.16 * i + 0.08 * R(), 2 + 0.6 * R(), 0.16, 0.75)
    for (let i = 0; i < 3; i++) lock(side, 0.06 + 0.055 * i, 0.12 + 0.1 * i, 1.7 + 0.5 * R(), 0.11, 0.8, i === 1 ? 1 : 0)
    for (let i = 0; i < 3; i++) lock(side, -0.15 + 0.12 * i, 0.5 + 0.25 * i, 2.3 + 0.4 * R(), 0.032, 1.3)
  }
  return all
})()
/** Where the hair ends on her forehead. */
const inHair = ([x, y, z], by = 0) => z < -0.02 - by - 0.5 * Math.max(0, -y - 0.1) || y > 0.325 + by - 1.35 * x * x - 0.25 * Math.max(0, 0.18 - z)

/** A lock at the moment `t`: the places it goes through, in heads, from the root on. `P.hair`: which way all of it drifts (to the right), how strongly it waves, how long it is, how `wild` it is (0 to 1). */
function lockOf(L, t, Hd, P) {
  const N = 48, { lean = 0, wave = 1, long = 1, wild = 0 } = P.hair ?? {}, S = L.side, R = 0.4
  const top = Hd.out([S * 0.015, 0.13 + 0.385 * Math.sqrt(Math.max(0.05, 1 - ((L.z + 0.08) / 0.47) ** 2)), L.z]), out = [top], l = (L.long * long) / N; let p = top
  const lift = L.front ? 0.2 * wild : wild * (0.7 + 0.9 * L.z0) // how far its end rises when she is cross
  for (let k = 1; k <= N; k++) {
    const u = k / N, at = k * l, then = t - 2.2 * u, free = soft(at, 0.45, 1.15) // over her head first, then as it likes
    const all = 0.5 * Math.sin(TAU * (0.07 * then - 0.55 * at) + 0.8) + 0.2 * Math.sin(TAU * (0.12 * then - 0.9 * at) + 2)
    const own = L.own * (0.4 * Math.sin(TAU * (0.09 * L.slow * then - 0.6 * at) + L.p) + 0.7 * Math.sin(TAU * 0.06 * L.slow * then + L.q) * u ** 3)
    const over = S * (Math.PI / 2) * (1 + Math.min(1, at / (R * 1.5 + 0.35 * L.low))) // round her head and down
    const hang = over - S * (0.75 * L.low * bump(at, 0.95, 0.45) + (0.35 + 0.8 * L.low + 0.35 * L.up) * soft(u, 0.5, 1.05) + lift * 2 * soft(u, 0.12, 0.95)) // away from her, and up again at the end
    const g = hang + (free * (wave * (all * 0.7 + own)) - lean * free * soft(u, 0.2, 1))
    const h = Hd.way([Math.sin(g), Math.cos(g), 0]), d = unit([mix(h[0], Math.sin(g), free), mix(h[1], Math.cos(g), free), mix(h[2], 0, free)]), to = L.front ? 0.42 : -0.42 - 0.3 * (0.3 - L.z)
    p = add(p, d, l); p[2] += (to - p[2]) * (L.front ? 0.05 : 0.07) * soft(at, 0.35, 0.9) + 0.004 * Math.sin(TAU * (0.08 * then - 0.6 * u) + L.q); out.push([...p])
  }
  return out
}

/** Draws her in a pose at the moment `t`: `cols` by `rows` characters. P.at: where her neck is in the box, in pixels from its middle; P.size: how many pixels a head is. */
export function draw(P, t = 0, cols = COLS, rows = ROWS, raw = 0) {
  const SX = raw || 3, SY = raw ? raw * 2 : 5, w = cols * SX, h = rows * SY, light = new Float32Array(w * h), deep = new Float32Array(w * h).fill(-99), what = new Int8Array(w * h), D = P.far ?? 13
  const mood = typeof P.mood === 'string' ? MOODS[P.mood] : P.mood, S = solids(P, mood), small = P.size < 90
  const px = W / 2 + P.at[0], py = H / 2 + P.at[1]
  const cam = [0, 0, D], sees = p => { const k = D / (D - p[2]); return [((px + p[0] * k * P.size) / W) * w, ((py - p[1] * k * P.size) / H) * h, k] }
  // which shapes there may be at a point of the picture
  const reach = S.all.map(o => { const [x, y, k] = sees(o.c); return { o, x, y, rx: (o.r * k * 1.15 * P.size * w) / W, ry: (o.r * k * 1.15 * P.size * h) / H } })
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const own = reach.filter(r => ((i + 0.5 - r.x) / r.rx) ** 2 + ((j + 0.5 - r.y) / r.ry) ** 2 < 1).map(r => r.o)
    if (!own.length) continue
    const X = (((i + 0.5) / w) * W - px) / P.size, Y = (py - ((j + 0.5) / h) * H) / P.size, dir = unit([X, Y, -D]), whole = p => { let d = 9; for (const o of own) { const e = o.d(p); if (e < d) d = e } return d }
    let s = D - 4.5, p = null, hit = null
    for (let k = 0; k < 90 && s < D + 4; k++) { p = add(cam, dir, s); const d = whole(p); if (d < 0.004) { hit = p; break } s += Math.max(0.004, d * 0.85) }
    if (!hit) continue
    let o = own[0], least = 9
    for (const e of own) { const d = e.d(p); if (d < least) { least = d; o = e } }
    const e = 0.012, n = unit([0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return whole(a) - whole(b) }))
    const sun = dot(n, SUN), lit = soft(sun, 0.02, 0.5), rim = (1 - Math.abs(dot(n, dir))) ** 3
    let v = plain(mix(0.3, 0.8, lit) + 0.12 * Math.max(0, sun)), id = 1
    if (o.kind === 'head') {
      const q = S.Hd.in(p)
      if (inHair(q)) { v = 0.03; id = 3 } else {
        const [own, air] = face(q, mood, small), key = dot(n, KEY), shine = Math.max(0, dot(n, unit(add(KEY, [0, 0, 1])))) ** 14
        v = own * air * (0.42 + 0.52 * soft(key, -0.25, 0.85)) + 0.1 * shine * own; id = 2
      }
    } else if (o.kind === 'body') {
      const q = S.B.in(p), [x, z] = S.spine(q)
      if (q[1] < NECK(x) && (z > -0.1 || q[1] < -0.9)) {
        id = 4
        // the dress: darker than her skin, with folds that run down from the hips
        const fold = Math.sin(7 * x + 2.2 * q[1] + 1.5 * Math.sin(0.9 * q[1] + 0.5 * t)) * soft(-q[1], 1.6, 3)
        v = plain(0.13 + 0.24 * lit + 0.12 * Math.max(0, sun) + 0.08 * fold + 0.12 * rim) * (small ? 1.5 : 1.15)
        if (q[1] > NECK(x) - 0.05) v = 0.05
        // and from the knees on it is smoke
        const gone = soft(-q[1], P.smoke?.[0] ?? 3.7, P.smoke?.[1] ?? 5.6)
        if (gone > 0) { const c = cloud(1.5 * x + 3, 1.1 * q[1] + 0.5 * t, z + 0.2 * t); if (c < 0.18 + 0.52 * gone) continue; v = mix(v, plain(0.12 + 0.55 * (c - 0.3)), gone) }
      }
    } else id = o.kind === 'hand' ? 6 : 5
    if (o.arm !== undefined) id = 5 + 2 * o.arm
    const at = j * w + i; light[at] = v; deep[at] = p[2]; what[at] = id
  }
  hem(P, t, S, { w, h, light, deep, what, sees })
  // ---- her hair ----
  const cx = w / W, cy = h / H
  HAIR.forEach((L, n) => {
    const way = lockOf(L, t, S.Hd, P).map(p => [...sees(p), p[2]]), N = way.length - 1
    for (let k = 1; k <= N; k++) {
      const [x0, y0, , z0] = way[k - 1], [x1, y1, near, z1] = way[k], u = k / N
      const full = L.wide * near * P.size * (0.55 + 0.45 * soft(u, 0, 0.3)) * (1 - soft(u, 0.22, 1.04) ** 1.05), r = Math.max(small ? 1.8 : 3.2 - 1.4 * u, full) // half as wide, in pixels
      const X0 = x0 / cx, Y0 = y0 / cy, dx = x1 / cx - X0, dy = y1 / cy - Y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, steps = Math.ceil(l * 1.4)
      const lit = 0.5 + 0.5 * (nx * SUN[0] - ny * SUN[1] > 0 ? 1 : -1) * Math.abs(nx * SUN[0] - ny * SUN[1])
      const shine = 0.75 + 0.5 * bump((u * 1.1 + 0.17 * n) % 1, 0.4, 0.2), deepIn = mix(0.42, 1.12, soft(L.z, -0.4, 0.12)) * mix(0.25, 1, soft(u * L.long, 0.02, 0.2))
      for (let m = 0; m <= steps; m++) {
        const X = X0 + (dx * m) / steps, Y = Y0 + (dy * m) / steps
        for (let q = -Math.ceil(r); q <= r; q += 0.6) {
          const e = q / r, i = Math.floor((X + nx * q) * cx), j = Math.floor((Y + ny * q) * cy)
          if (i < 0 || j < 0 || i >= w || j >= h || Math.abs(e) > 1) continue
          const at = j * w + i, zz = mix(z0, z1, m / steps) + 0.05 * Math.sqrt(1 - e * e) + 0.01 * L.z0
          if (zz < deep[at] - 0.02) continue
          const big = soft(r, 5, 12), rib = mix(0.9, 0.12 + 0.88 * (0.5 + 0.5 * Math.cos(Math.PI * clamp(e + 0.12 * Math.sin(5 * u + L.p), -1, 1))) ** 0.8, big), edge = 1 - soft(Math.abs(e), 0.7, 1)
          deep[at] = zz; what[at] = 10 + n; light[at] = (small ? 0.3 : 0.32) * L.tone * shine * deepIn * rib * mix(1, edge, big) * mix(0.85, 1.15, 0.5 + 0.5 * e * (lit - 0.5) * 2)
        }
      }
    }
  })
  // ---- what lies in front of something else stands out from it by a dark edge ----
  const shade = Float32Array.from(light), gap = small ? [2, 2] : [3, 3]
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = j * w + i, id = what[at]
    if (!id) continue
    let near = 0
    for (let b = -gap[1]; b <= gap[1]; b++) for (let a = -gap[0]; a <= gap[0]; a++) {
      const x = i + a, y = j + b
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      const k = y * w + x, other = what[k]
      if (other && other !== id && !((id >= 10 || id === 3) && (other >= 10 || other === 3)) && deep[k] > deep[at] + 0.07) near = Math.max(near, 1 - Math.hypot(a / (gap[0] + 1), b / (gap[1] + 1)))
    }
    if (near > 0) shade[at] *= 1 - 0.95 * soft(near, 0, 0.5)
  }
  if (raw) return { w, h, shade }
  // ---- as characters ----
  const cell = new Float32Array(cols * rows), parts = new Float32Array(cols * rows * 15)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let n = 0; for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) { const v = Math.min(1, shade[(r * SY + j) * w + c * SX + i]); parts[(r * cols + c) * 15 + j * 3 + i] = v; n += v } cell[r * cols + c] = n / 15 }
  const lines = []
  for (let r = 0; r < rows; r++) {
    let line = ''
    for (let c = 0; c < cols; c++) {
      const v = cell[r * cols + c]
      if (v < 0.055) { line += ' '; continue }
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

/**
 * The smoke that her dress goes up in: billows that roll up like scrolls, light along the outside of each turn, thinning out. P.smokes: where each is from her neck, in heads, how big, how thick, how far
 * in front, and which way it turns.
 */
function hem(P, t, S, { w, h, light, deep, what, sees }) {
  for (const [x, y, r, much, z = -0.6, way = x < 0 ? -1 : 1] of P.smokes ?? []) {
    const c = S.B.out([x, y, z]), [X, Y, k] = sees(c), R = r * k * P.size, rx = (R * w) / W, ry = (R * 0.8 * h) / H
    for (let j = Math.max(0, Math.floor(Y - ry)); j < Math.min(h, Y + ry); j++) for (let i = Math.max(0, Math.floor(X - rx)); i < Math.min(w, X + rx); i++) {
      const a = ((i - X) / rx) * way, b = (j - Y) / ry, d = Math.hypot(a, b)
      if (d >= 1) continue
      const at = j * w + i, rough = cloud(2.4 * a + 5 * x, 2.4 * b + 5 * y, 0.35 * t), f = Math.atan2(b, a) / TAU
      const turn = ((((d * 2.1 + 0.9 * (rough - 0.5) - f - 0.1 * t) % 1) + 1) % 1), roll = soft(turn, 0, 0.55) * (1 - soft(turn, 0.72, 0.95)) // one turn of the scroll after another
      const v = much * soft(1 - d + 0.6 * (rough - 0.5), 0.02, 0.4) * (0.12 + 0.75 * roll) * soft(rough, 0.22, 0.5)
      if (v > 0.05 && c[2] > deep[at] - (what[at] === 4 ? 0.2 : 0)) { if (what[at] === 9) light[at] = Math.max(light[at], plain(v * 0.95)); else light[at] = plain(v * 0.95); if (v > 0.1) { deep[at] = c[2]; what[at] = 9 } }
    }
  }
}

/** Some ways she holds herself. */
export const POSES = {
  // large: leaning on her elbows, her chin on her hands
  leans: {
    at: [-4, 104], size: 252, neck: [0, 0, 0], body: [-0.1, 0.45, -0.05], head: [0.16, 0.02, 0.2], juts: 0.25, sway: 0.4, arch: 0, mood: 'playful', hair: { lean: -0.25 },
    arms: [
      { wrist: [-0.36, -0.36, 0.95], pole: [-1, -1, 0.2], up: 0.06, hand: { way: [0.8, 0.22, 0.05], palm: [0.1, -1, 0.3], curl: [0.55, 0.65, 0.75, 0.8], fan: 0.12, thumb: 0.2 } },
      { wrist: [0.52, -0.34, 0.8], pole: [1, -1, 0.2], up: 0.06, hand: { way: [-0.05, 0.95, -0.05], palm: [-1, 0, 0.3], curl: [0.3, 0.4, 0.55, 0.65], fan: 0.12, thumb: 0.1 } },
    ],
  },
  // large: upright, her head to one side, a hand lifted toward us
  tilts: {
    at: [-44, 104], size: 252, neck: [0, 0, 0], body: [0.3, 0.08, -0.06], head: [0.32, -0.06, 0.3], juts: 0.12, sway: 0.5, arch: 0, mood: 'interested', hair: { lean: -0.2 },
    arms: [{ wrist: [-1.3, -2.6, 0.2], pole: [-1, 0, -0.3], hand: { way: [0, -1, 0.1], palm: [1, 0, 0] } }, { wrist: [0.86, -0.62, 1.1], pole: [0.9, -1, -0.1], hand: { way: [0.35, 0.9, 0.2], palm: [-0.7, -0.1, 0.7], curl: [0.1, 0.3, 0.5, 0.6], fan: 0.26, thumb: 0.3 } }],
  },
  // large: looking down at us, cross
  glares: {
    at: [0, 104], size: 256, neck: [0, 0, 0], body: [0, 0.15, 0], head: [0.04, -0.16, -0.06], juts: 0.2, sway: 0, arch: 0, mood: 'annoyed', hair: { wild: 0.8, wave: 1.1 },
    arms: [{ wrist: [-1.25, -2.7, 0.3], pole: [-1, 0, -0.2], up: 0.06, hand: { way: [0, -1, 0], palm: [1, 0, 0] } }, { wrist: [1.25, -2.7, 0.3], pole: [1, 0, -0.2], up: 0.06, hand: { way: [0, -1, 0], palm: [-1, 0, 0] } }],
  },
  // large: bored, her chin on one hand, the fingers of the other tapping
  taps: {
    at: [72, 44], size: 200, neck: [0, 0, 0], body: [-0.2, 0.25, 0.1], head: [-0.22, 0.02, 0.2], juts: 0.2, sway: 0.3, arch: 0, mood: 'bored', hair: { lean: 0.15 },
    arms: [{ wrist: [-0.9, -0.42, 1.1], pole: [-1, -1, -0.4], hand: { way: [-0.85, 0.05, 0.35], palm: [0.1, -1, 0.1], curl: [0.35, 0.95, 1.1, 1.2], fan: 0.34, thumb: 0.7 } }, { wrist: [0.5, -0.36, 0.72], pole: [0.9, -1, 0.2], up: 0.06, hand: { way: [-0.25, 0.85, 0], palm: [-0.9, -0.3, 0.1], curl: [0.7, 0.8, 0.9, 1], fan: 0.08, thumb: 0.2 } }],
  },
  // small: a hand on her hip
  stands: {
    at: [0, -134], size: 65, neck: [0, 0, 0], body: [0.12, 0, 0.02], head: [0.15, -0.05, 0.1], juts: 0, sway: 1, arch: 1, mood: 'playful', hair: { lean: -0.2, long: 1.15 },
    arms: [{ wrist: [-1.02, -2.75, 0.15], pole: [-1, 0, -0.4], hand: { way: [-0.15, -1, 0.1], palm: [1, 0, 0], fan: 0.3 } }, { wrist: [0.42, -2.18, 0.42], pole: [1, 0.05, -0.3], hand: { way: [-0.8, -0.35, 0.4], palm: [0, -0.4, -1], fan: 0.2 } }],
    smokes: [[-2.5, -4.9, 0.8, 0.55], [2.4, -4.7, 0.75, 0.55], [-1.5, -5.3, 1.1, 0.8], [1.4, -5.2, 1.15, 0.8], [-0.6, -5.7, 1, 0.9, 0.6], [0.6, -5.9, 1.05, 0.95, 0.7]],
  },
  // small: afloat, her arms spread
  floats: {
    at: [6, -134], size: 63, neck: [0, 0, 0], body: [-0.35, 0.05, -0.12], head: [-0.4, 0.06, -0.12], juts: 0, sway: -1.3, arch: 1.2, mood: 'interested', hair: { lean: -0.3, wave: 1.2, long: 1.2 },
    arms: [{ wrist: [-1.95, -2.05, 0.5], pole: [-0.6, -1, -0.2], hand: { way: [-0.85, -0.5, 0.2], palm: [0, -1, 0.3], curl: [0.1, 0.2, 0.3, 0.35], fan: 0.4 } }, { wrist: [2.0, -0.35, 0.2], pole: [0.2, -1, -0.2], hand: { way: [0.8, 0.6, 0.1], palm: [0.3, -0.6, 0.5], curl: [0.1, 0.25, 0.35, 0.4], fan: 0.35 } }],
    smokes: [[-3, -4.6, 0.85, 0.5], [2.2, -4.9, 0.9, 0.6], [-1.9, -5.1, 1.2, 0.75], [1.1, -5.4, 1.15, 0.8], [-0.9, -5.7, 1.1, 0.9, 0.6], [0.3, -5.9, 1.05, 0.95, 0.7]],
  },
}
