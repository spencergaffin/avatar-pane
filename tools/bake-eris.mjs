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
const RAMP = ' .,-~:;=!*#$@', TAU = Math.PI * 2 
/** The characters by how light they are (as the RAMP has them), and how much more of each lies in the upper half of its place than in the lower (−1 to 1): where a place is light at one end only, one that is so too is taken. */
const SIGNS = [['.', 1, -0.9], [',', 2, -0.9], ["'", 1.6, 1], ['-', 3, 0], ['~', 4, 0.1], ['"', 4.6, 1], [':', 5, 0], [';', 6, -0.25], ['^', 5.6, 0.6], ['=', 7, 0], ['!', 8, 0], ['*', 8.4, 0.5], ['#', 10, 0], ['$', 11, 0], ['@', 12, 0]]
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

/** Her head: the skull, high cheekbones, a narrow jaw, a pointed chin, a fine straight nose. */
function headOf(q) {
  let d = egg(q, [0, 0.13, -0.08], [0.345, 0.385, 0.41])
  d = melt(d, egg(q, [0, -0.13, 0.1], [0.262, 0.32, 0.235]), 0.16)
  d = melt(d, limb(q, [0, -0.36, 0.17], [0, -0.41, 0.2], 0.1, 0.075), 0.14)
  for (const s of [-1, 1]) d = melt(d, egg(q, [s * 0.185, -0.035, 0.17], [0.115, 0.1, 0.12]), 0.1)
  return melt(d, limb(q, [0, 0.08, 0.29], [0, -0.115, 0.395], 0.03, 0.042), 0.06)
}

/**
 * How she looks. brow: how far the inner ends are drawn down (−1 raised, 1 cross), for the brow on the left and that on the right as we see it; arch: how high each rises;
 * open: how far her eyes are; gaze: where she looks; smile: the corners of her mouth, each; parts: how far it is open.
 */
export const MOODS = {
  playful: { brow: [0.55, 0.1], arch: [0.35, 1.25], open: [0.72, 0.95], gaze: [0.35, -0.1], smile: [0.55, 1.25], parts: 0.75 },
  interested: { brow: [-0.1, -0.2], arch: [0.8, 1], open: [0.95, 1], gaze: [0.45, 0.1], smile: [0.5, 0.7], parts: 0.15 },
  annoyed: { brow: [1.15, 0.85], arch: [0.2, 0.95], open: [0.5, 0.62], gaze: [0, -0.05], smile: [-0.75, -0.55], parts: 0 },
  bored: { brow: [-0.1, -0.15], arch: [0.35, 0.5], open: [0.42, 0.42], gaze: [-0.55, -0.35], smile: [-0.35, -0.3], parts: 0 },
  thoughtful: { brow: [0.35, -0.2], arch: [0.4, 1.1], open: [0.8, 0.95], gaze: [0.6, 0.6], smile: [0.1, 0.35], parts: 0 },
}
/** What is painted on her face at a place of her head: how bright that is, 1 the skin itself; null where there is nothing. */
function face([x, y, z], M, small) {
  if (z < 0.05) return 1
  let v = 1
  const s = x < 0 ? 0 : 1, sign = s ? 1 : -1, a = Math.abs(x)
  const by = small ? 1.6 : 1 // from afar only what is boldest is left, and that has to be bolder
  // the shadow under the brow, beside the nose
  v = Math.min(v, 1 - 0.35 * bump(a, 0.075, 0.03) * soft(y, 0.0, 0.07) * (1 - soft(y, 0.1, 0.17)))
  // brows: from beside the nose up in a high arch, and down again to a point
  const u = (a - 0.055) / 0.25
  if (u > -0.08 && u < 1.12) {
    const low = 0.165 - 0.06 * M.brow[s], top = 0.03 + 0.065 * M.arch[s], line = mix(low, 0.18, soft(u, 0, 0.7)) + top * Math.sin(Math.PI * clamp(u) ** 1.35 * 0.82), t = by * 0.027 * (1.2 - 0.7 * clamp(u))
    v = Math.min(v, mix(0.02, 1, soft(Math.abs(y - line), t * 0.8, t * 1.4)))
  }
  // eyes: long and narrow, their outer ends higher; a heavy upper lid, and lashes beyond it
  const ex = 0.146, e = (a - ex) / 0.102, tilt = 0.028 * e, open = M.open[s], mid = 0.012 + tilt
  if (Math.abs(e) < 1.5) {
    const lens = Math.max(0, 1 - e * e), up = mid + 0.066 * open * lens ** 0.6 * by ** 0.5, down = mid - 0.042 * lens ** 0.8
    if (y < up && y > down) {
      const ix = ex + sign * M.gaze[0] * 0.036, iy = mid + 0.012 + 0.012 * M.gaze[1], r = Math.hypot((a - ix) / 0.036, (y - iy) / 0.05)
      v = small ? 0.1 : r < 1 ? 0.02 : 1.35
    }
    const lash = e > 0.6 ? 0.035 * (e - 0.6) : 0
    if (e > -1.02 && e < 1.42) v = Math.min(v, mix(0.0, 1, soft(Math.abs(y - up - 0.014 - lash), 0.017 * by, 0.03 * by)))
    if (Math.abs(e) < 1) v = Math.min(v, mix(0.5, 1, soft(Math.abs(y - down), 0.004, 0.014)))
  }
  // nose: the shadow at one side of it, and below
  if (!small) v = Math.min(v, 1 - 0.4 * bump(x, 0.052, 0.02) * soft(y, -0.12, -0.06) * (1 - soft(y, 0, 0.07)), 1 - 0.75 * bump(y, -0.158, 0.017) * bump(x, 0, 0.055))
  // the mouth: full lips, a corner drawn up, and teeth where it opens
  const w = 0.13 + 0.024 * Math.max(...M.smile), m = (x - 0.012 * (M.smile[1] - M.smile[0])) / w
  if (Math.abs(m) < 1.06) {
    const c = -0.252 + 0.05 * M.smile[s] * Math.abs(m) ** 1.7 - 0.012 * Math.max(0, M.smile[s]), lens = Math.sqrt(Math.max(0, 1 - m * m)), gap = 0.036 * M.parts * lens
    const top = c + gap * 0.6 + 0.044 * lens * (1 - 0.35 * bump(m, 0, 0.16)), low = c - gap - 0.052 * lens
    if (y < top && y > low) v = small ? 0.2 : y < c + gap * 0.6 && y > c - gap ? (M.parts > 0.4 ? 1.35 : 0.02) : 0.16
    if (!small && Math.abs(y - c) < 0.009 && M.parts <= 0.4) v = 0.04
  }
  return v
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
function solids(P) {
  const B = frame(P.neck, ...P.body), at = P.look ?? [0, 0, 0], neck = B.out([0, 0, 0]), over = B.way([0.1 * at[0], 0.52, 0.16 + (P.juts ?? 0)]), Hd = frame(add(neck, over), ...P.head)
  const spine = q => { const y = clamp(q[1], -7.6, 0.1); return [q[0] - TRUNK(y, 3) * P.sway, q[2] - TRUNK(y, 4) * P.arch] }
  const all = [], shoulders = P.arms.map((A, k) => { const side = k ? 1 : -1, S = B.out([side * 0.73, -0.58 + (A.up ?? 0), 0]), { elbow } = elbowOf(S, A.wrist, A.pole); return [S, add(S, add(elbow, S, -1), 0.3), B.out([side * 0.2, -0.22, -0.04])] })
  all.push({ kind: 'head', c: Hd.out([0, 0, 0]), r: 0.62, d: p => headOf(Hd.in(p)) })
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

const SUN = unit([-0.78, 0.42, 0.42])
/** The halter's edge: at the throat, and from there down to under the arms. */
const NECK = x => -0.36 - 0.86 * Math.abs(x) ** 0.95

/**
 * Her hair: big smooth locks that lie over one another, widest a little way out and running to a point that curls, and a few thin ones that go their own way. All of them root on her
 * head (`from`: how far round, -1 her right ear, 0 the crown, 1 her left; `back`: how far behind). They drift as one in slow water, each a little in its own way, and
 * each part does what the part nearer the root did a moment ago.
 */
const HAIR = (() => {
  const R = rng(7), all = []
  const lock = (from, back, to, long, wide, own) => all.push({ from, back, to, long, wide, own, tone: (back > 0.8 ? 0.5 : back > 0.4 ? 0.85 : 1.15) * (0.8 + 0.4 * R()), p: R() * TAU, q: R() * TAU, slow: 0.8 + 0.5 * R(),  z: R() })
  const row = (n, back, spread, reach, long, wide, own) => { for (let i = 0; i < n; i++) { const u = (i / (n - 1)) * 2 - 1; lock(u * spread, back, u * reach + 0.16 * (R() - 0.5), long * (0.82 + 0.36 * R()), wide * (0.8 + 0.4 * R()), own) } }
  row(8, 0.9, 0.95, 1.35, 2.2, 0.24, 0.45)
  row(6, 0.5, 0.9, 1.1, 1.95, 0.16, 0.7)
  row(5, 0.05, 0.6, 0.75, 1.6, 0.11, 0.95)
  row(6, 0.3, 0.9, 1.25, 2.4, 0.04, 1.3)
  return all
})()
/** Where the hair ends on her forehead. */
const inHair = ([x, y, z], by = 0) => z < -0.02 - by - 0.5 * Math.max(0, -y - 0.1) || y > 0.325 + by - 1.35 * x * x - 0.25 * Math.max(0, 0.18 - z)

/** A lock at the moment `t`: the places it goes through, in heads, from the root on. `P.hair`: which way all of it drifts (0: up; to the right), how far it spreads, how strongly it waves, how long it is. */
function lockOf(L, t, Hd, P) {
  const N = 40, { lean = 0, spread = 1, wave = 1, long = 1 } = P.hair ?? {}
  const a = L.from * 1.6, b = L.back * 1.25, root = Hd.out([0.33 * Math.sin(a), 0.13 + 0.37 * Math.cos(a) * Math.cos(b), -0.08 - 0.38 * Math.sin(b)]), out = [root]
  const first = Hd.way(unit([Math.sin(a), Math.max(0.25, Math.cos(a)), -0.8 * L.back])), roll = Math.atan2(first[0], first[1]), l = (L.long * long) / N; let p = root
  for (let k = 1; k <= N; k++) {
    const u = k / N, then = t - 2 * u
    const all = 0.85 * Math.sin(TAU * (0.07 * then - 0.62 * u) + 0.8) * u ** 0.7 + 0.25 * Math.sin(TAU * (0.12 * then - 1.0 * u) + 2) * u
    const own = L.own * (0.55 * Math.sin(TAU * (0.09 * L.slow * then - 0.75 * u) + L.p) * u + 0.9 * Math.sin(TAU * 0.06 * L.slow * then + L.q) * u ** 3)
    const g = mix(roll * 0.75, L.to * spread * 0.85, soft(u, 0, 0.5)) + 0.6 * L.to * soft(u, 0.35, 1.1) + lean * soft(u, 0.05, 0.9) + wave * (all + own)
    const z = mix(first[2], -0.25 * L.back, soft(u, 0, 0.4)) + 0.2 * Math.sin(TAU * (0.08 * then - 0.6 * u) + L.q)
    p = add(p, unit([Math.sin(g), Math.cos(g), z]), l); out.push(p)
  }
  return out
}

/** Draws her in a pose at the moment `t`: `cols` by `rows` characters. P.at: where her neck is in the box, in pixels from its middle; P.size: how many pixels a head is. */
export function draw(P, t = 0, cols = COLS, rows = ROWS, raw = 0) {
  const SX = raw || 3, SY = raw ? raw * 2 : 5, w = cols * SX, h = rows * SY, light = new Float32Array(w * h), deep = new Float32Array(w * h).fill(-99), what = new Int8Array(w * h), D = P.far ?? 13
  const S = solids(P), mood = typeof P.mood === 'string' ? MOODS[P.mood] : P.mood, small = P.size < 90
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
    let v = o.kind === 'head' ? mix(0.66, 0.96, soft(sun, -0.55, 0.3)) + 0.05 * Math.max(0, sun) : mix(0.3, 0.8, lit) + 0.12 * Math.max(0, sun), id = 1
    if (o.kind === 'head') {
      const q = S.Hd.in(p)
      if (inHair(q)) { v = (0.2 + 0.1 * lit) * (0.75 + 0.55 * Math.cos(9 * Math.atan2(q[0], q[1] + 0.25) + 1)); if (!inHair(q, small ? 0.03 : 0.055)) v = 0.02; id = 3 } else { v *= face(q, mood, small); id = 2 }
      if (id === 2) v = Math.min(1, v)
    } else if (o.kind === 'body') {
      const q = S.B.in(p), [x, z] = S.spine(q)
      if (q[1] < NECK(x) && (z > -0.1 || q[1] < -0.9)) {
        id = 4
        // the dress: darker than her skin, with folds that run down from the hips
        const fold = Math.sin(7 * x + 2.2 * q[1] + 1.5 * Math.sin(0.9 * q[1] + 0.5 * t)) * soft(-q[1], 1.6, 3)
        v = 0.13 + 0.24 * lit + 0.12 * Math.max(0, sun) + 0.08 * fold + 0.12 * rim
        if (q[1] > NECK(x) - 0.05) v = 0.05
        // and from the knees on it is smoke
        const gone = soft(-q[1], P.smoke?.[0] ?? 3.7, P.smoke?.[1] ?? 5.6)
        if (gone > 0) { const c = cloud(1.5 * x + 3, 1.1 * q[1] + 0.5 * t, z + 0.2 * t); if (c < 0.18 + 0.52 * gone) continue; v = mix(v, 0.12 + 0.55 * (c - 0.3), gone) }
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
      const shine = 0.75 + 0.5 * bump((u * 1.1 + 0.17 * n) % 1, 0.4, 0.2), deepIn = mix(1, 0.6, soft(L.back, 0.2, 0.9) * (1 - soft(u, 0.2, 0.6)))
      for (let m = 0; m <= steps; m++) {
        const X = X0 + (dx * m) / steps, Y = Y0 + (dy * m) / steps
        for (let q = -Math.ceil(r); q <= r; q += 0.6) {
          const e = q / r, i = Math.floor((X + nx * q) * cx), j = Math.floor((Y + ny * q) * cy)
          if (i < 0 || j < 0 || i >= w || j >= h || Math.abs(e) > 1) continue
          const at = j * w + i, zz = mix(z0, z1, m / steps) + 0.05 * Math.sqrt(1 - e * e) + 0.02 * L.z
          if (zz < deep[at] - 0.02) continue
          const big = soft(r, 5, 12), rib = mix(0.9, 0.12 + 0.88 * (0.5 + 0.5 * Math.cos(Math.PI * clamp(e + 0.12 * Math.sin(5 * u + L.p), -1, 1))) ** 0.8, big), edge = 1 - soft(Math.abs(e), 0.7, 1)
          deep[at] = zz; what[at] = 10 + n; light[at] = (small ? 0.5 : 0.56) * L.tone * shine * deepIn * rib * mix(1, edge, big) * mix(0.85, 1.15, 0.5 + 0.5 * e * (lit - 0.5) * 2)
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
  const cell = new Float32Array(cols * rows), tilt = new Float32Array(cols * rows)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let up = 0, low = 0, n = 0
    for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) { const v = shade[(r * SY + j) * w + c * SX + i], k = clamp((SY / 2 - j) * 1, 0, 1); up += v * k; low += v * (1 - k); n += k }
    cell[r * cols + c] = (up + low) / (SX * SY); tilt[r * cols + c] = up / n - low / (SX * SY - n)
  }
  const lines = []
  for (let r = 0; r < rows; r++) {
    let line = ''
    for (let c = 0; c < cols; c++) {
      const v = cell[r * cols + c], lean = tilt[r * cols + c]
      if (v < 0.045) { line += ' '; continue }
      // a little more of what tells it from what is round it, or thin dark lines are lost
      let sum = 0, all = 0
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = c + a, y = r + b; if (x < 0 || y < 0 || x >= cols || y >= rows) continue; const q = cell[y * cols + x]; if (q > 0.012) { sum += q; all++ } }
      const g = clamp(clamp(v + 0.7 * (v - sum / all)) ** 0.92 * 12, 1, 12), k = Math.abs(lean) / (v + 0.12)
      if (k < 0.45) { line += RAMP[Math.round(g)]; continue }
      let best = ' ', least = 1e9
      for (const [ch, at, up] of SIGNS) { const d = (at - g) ** 2 + 5 * k * (up - Math.sign(lean) * Math.min(1, k)) ** 2; if (d < least) { least = d; best = ch } }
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
      if (v > 0.05 && c[2] > deep[at] - (what[at] === 4 ? 0.2 : 0)) { if (what[at] === 9) light[at] = Math.max(light[at], v * 0.8); else light[at] = v * 0.8; if (v > 0.1) { deep[at] = c[2]; what[at] = 9 } }
    }
  }
}

/** Some ways she holds herself. */
export const POSES = {
  // large: leaning on her elbows, her chin on her hands
  leans: {
    at: [-6, 74], size: 196, neck: [0, 0, 0], body: [-0.1, 0.45, -0.05], head: [0.16, 0.02, 0.2], juts: 0.25, sway: 0.4, arch: 0, mood: 'playful', hair: { lean: -0.35, long: 0.95 },
    arms: [
      { wrist: [-0.36, -0.36, 0.95], pole: [-1, -1, 0.2], up: 0.06, hand: { way: [0.8, 0.22, 0.05], palm: [0.1, -1, 0.3], curl: [0.55, 0.65, 0.75, 0.8], fan: 0.12, thumb: 0.2 } },
      { wrist: [0.52, -0.34, 0.8], pole: [1, -1, 0.2], up: 0.06, hand: { way: [-0.05, 0.95, -0.05], palm: [-1, 0, 0.3], curl: [0.3, 0.4, 0.55, 0.65], fan: 0.12, thumb: 0.1 } },
    ],
  },
  // large: upright, her head to one side, a hand lifted toward us
  tilts: {
    at: [-30, 62], size: 186, neck: [0, 0, 0], body: [0.3, 0.08, -0.06], head: [0.32, -0.06, 0.3], juts: 0.12, sway: 0.5, arch: 0, mood: 'interested', hair: { lean: -0.35, wave: 1.1, long: 0.95 },
    arms: [{ wrist: [-1.3, -2.6, 0.2], pole: [-1, 0, -0.3], hand: { way: [0, -1, 0.1], palm: [1, 0, 0] } }, { wrist: [1.12, -0.62, 1.1], pole: [0.9, -1, -0.1], hand: { way: [0.35, 0.9, 0.2], palm: [-0.7, -0.1, 0.7], curl: [0.1, 0.3, 0.5, 0.6], fan: 0.26, thumb: 0.3 } }],
  },
  // large: looking down at us, cross
  glares: {
    at: [0, 58], size: 200, neck: [0, 0, 0], body: [0, 0.15, 0], head: [0.04, -0.16, -0.06], juts: 0.2, sway: 0, arch: 0, mood: 'annoyed', hair: { lean: 0.1, spread: 1.05, wave: 1.2, long: 0.95 },
    arms: [{ wrist: [-1.25, -2.7, 0.3], pole: [-1, 0, -0.2], up: 0.06, hand: { way: [0, -1, 0], palm: [1, 0, 0] } }, { wrist: [1.25, -2.7, 0.3], pole: [1, 0, -0.2], up: 0.06, hand: { way: [0, -1, 0], palm: [-1, 0, 0] } }],
  },
  // large: bored, her chin on one hand, the fingers of the other tapping
  taps: {
    at: [66, 26], size: 164, neck: [0, 0, 0], body: [-0.2, 0.25, 0.1], head: [-0.22, 0.02, 0.2], juts: 0.2, sway: 0.3, arch: 0, mood: 'bored', hair: { lean: 0.2, wave: 0.9 },
    arms: [{ wrist: [-1.0, -0.66, 1.25], pole: [-1, -1, -0.4], hand: { way: [-0.85, 0.05, 0.35], palm: [0.1, -1, 0.1], curl: [0.35, 0.95, 1.1, 1.2], fan: 0.34, thumb: 0.7 } }, { wrist: [0.5, -0.36, 0.72], pole: [0.9, -1, 0.2], up: 0.06, hand: { way: [-0.25, 0.85, 0], palm: [-0.9, -0.3, 0.1], curl: [0.7, 0.8, 0.9, 1], fan: 0.08, thumb: 0.2 } }],
  },
  // small: a hand on her hip
  stands: {
    at: [0, -98], size: 57, neck: [0, 0, 0], body: [0.12, 0, 0.02], head: [0.15, -0.05, 0.1], juts: 0, sway: 1, arch: 1, mood: 'playful', hair: { lean: -0.35, spread: 1, wave: 1, long: 1.15 },
    arms: [{ wrist: [-1.02, -2.75, 0.15], pole: [-1, 0, -0.4], hand: { way: [-0.15, -1, 0.1], palm: [1, 0, 0], fan: 0.3 } }, { wrist: [0.42, -2.18, 0.42], pole: [1, 0.05, -0.3], hand: { way: [-0.8, -0.35, 0.4], palm: [0, -0.4, -1], fan: 0.2 } }],
    smokes: [[-2.5, -4.9, 0.8, 0.55], [2.4, -4.7, 0.75, 0.55], [-1.5, -5.3, 1.1, 0.8], [1.4, -5.2, 1.15, 0.8], [-0.6, -5.7, 1, 0.9, 0.6], [0.6, -5.9, 1.05, 0.95, 0.7]],
  },
  // small: afloat, her arms spread
  floats: {
    at: [6, -96], size: 55, neck: [0, 0, 0], body: [-0.35, 0.05, -0.12], head: [-0.4, 0.06, -0.12], juts: 0, sway: -1.3, arch: 1.2, mood: 'interested', hair: { lean: -0.2, spread: 1.05, wave: 1.2, long: 1.2 },
    arms: [{ wrist: [-1.95, -2.05, 0.5], pole: [-0.6, -1, -0.2], hand: { way: [-0.85, -0.5, 0.2], palm: [0, -1, 0.3], curl: [0.1, 0.2, 0.3, 0.35], fan: 0.4 } }, { wrist: [2.0, -0.35, 0.2], pole: [0.2, -1, -0.2], hand: { way: [0.8, 0.6, 0.1], palm: [0.3, -0.6, 0.5], curl: [0.1, 0.25, 0.35, 0.4], fan: 0.35 } }],
    smokes: [[-3, -4.6, 0.85, 0.5], [2.2, -4.9, 0.9, 0.6], [-1.9, -5.1, 1.2, 0.75], [1.1, -5.4, 1.15, 0.8], [-0.9, -5.7, 1.1, 0.9, 0.6], [0.3, -5.9, 1.05, 0.95, 0.7]],
  },
}
