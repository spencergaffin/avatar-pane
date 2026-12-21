// ─────────────────────────────────────────────────────────────────────────────
//  How the avatar moves.
//
//  A skin is one turntable: the model drawn at every angle of a full turn. A
//  state is a way of moving through it: a turn angle (yaw) over time, plus a
//  2D bob, tilt and squash applied to the drawing. Nothing here is a separate
//  animation, so a change of state is a change of motion: the pose eases from
//  wherever the model is into the new motion, keeping its speed, the way a
//  body would. The mod works the poses out as it runs and plays them back as
//  frames of that one turntable.
// ─────────────────────────────────────────────────────────────────────────────

import type { Mode, MotionSpec, Pose, Segment } from '../types'

import type { Placed } from './svg'

export type { MotionSpec, Pose, Segment }

/** A motion, as the tuner offers it. */
export const MOTIONS = ['float', 'look', 'talk', 'spin', 'hop', 'sway', 'still'] as const
export type MotionName = (typeof MOTIONS)[number]

/** The parts of a motion; every part repeats a whole number of times per `period`, so it loops. */
type Recipe = {
  period: number
  /** Whole turns per period (spin). */
  turns?: number
  /** Side-to-side turning, degrees either way, and how many times per period. */
  sway?: number
  swayN?: number
  /** Gentle up and down, share of the height, times per period. */
  bob?: number
  bobN?: number
  /** Hops: height and number per period. */
  hop?: number
  hopN?: number
  /** Tilt of the head, degrees, in time with the sway. */
  tilt?: number
  /** Breathing / speaking pulse in size, and times per period. */
  pulse?: number
  pulseN?: number
}

const RECIPES: Record<MotionName, Recipe> = {
  float: { period: 6, sway: 22, swayN: 1, bob: 0.03, bobN: 2, tilt: 2, pulse: 0.01, pulseN: 2 },
  look: { period: 4.8, sway: 48, swayN: 1, tilt: 4, bob: 0.012, bobN: 2 },
  talk: { period: 2.4, sway: 14, swayN: 1, bob: 0.012, bobN: 6, pulse: 0.018, pulseN: 6 },
  spin: { period: 2, turns: 1, bob: 0.015, bobN: 2 },
  hop: { period: 1.6, sway: 16, swayN: 1, hop: 0.075, hopN: 2 },
  sway: { period: 3.6, sway: 40, swayN: 1, tilt: 2.5 },
  still: { period: 2 },
}

/** What each state does unless the skin's settings say otherwise. */
export const DEFAULT_MOTION: Record<Mode, MotionName> = {
  idle: 'float',
  thinking: 'look',
  talking: 'talk',
  tool: 'spin',
  done: 'hop',
}

/** A motion ready to play: its loop length, and its pose at local time u (seconds). */
export type Motion = { period: number; at: (u: number) => Pose }

export function motion(spec: MotionSpec): Motion {
  const r = RECIPES[spec.name as MotionName] ?? RECIPES.still
  const k = Math.max(0.25, spec.amount)
  const period = r.period / Math.max(0.25, spec.speed)
  const TAU = Math.PI * 2
  return {
    period,
    at: u => {
      const w = (TAU * u) / period
      const hopPhase = r.hopN ? Math.abs(Math.sin((w * r.hopN) / 2)) : 0
      const hop = (r.hop ?? 0) * k * hopPhase
      // squash at the bottom of a hop, stretch at the top
      const squash = r.hop ? (1 - hopPhase) ** 6 * 0.06 * k : 0
      const pulse = (r.pulse ?? 0) * k * Math.sin(w * (r.pulseN ?? 1))
      return {
        yaw: spec.facing + (r.turns ?? 0) * 360 * (u / period) + (r.sway ?? 0) * k * Math.sin(w * (r.swayN ?? 1)),
        dy: (r.bob ?? 0) * k * Math.sin(w * (r.bobN ?? 1)) - hop,
        tilt: (r.tilt ?? 0) * k * Math.cos(w * (r.swayN ?? 1)),
        sx: 1 + pulse + squash,
        sy: 1 + pulse - squash,
      }
    },
  }
}

const KEYS = ['yaw', 'dy', 'tilt', 'sx', 'sy'] as const

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10))

/** The pose of a segment at time t (seconds, on the same clock as t0). */
export function poseAt(seg: Segment, t: number, m = motion(seg.to)): Pose {
  const local = t - seg.t0
  const target = m.at(local + seg.phase)
  target.yaw += seg.spin * 360
  if (!seg.p0 || !seg.v0 || local >= seg.blend) return target
  const e = smooth(local / seg.blend)
  // carry on as before (at the old speed, slowing), blending into the new motion
  const drift = (x: number, v: number) => x + v * (local - (local * local) / (2 * seg.blend))
  const out = { ...target }
  for (const key of KEYS) out[key] = drift(seg.p0[key], seg.v0[key]) * (1 - e) + target[key] * e
  return out
}

/** Where the pose is heading, per second, by a small step. */
export function velocityAt(seg: Segment, t: number): Pose {
  const m = motion(seg.to)
  const h = 1 / 60
  const a = poseAt(seg, t - h, m)
  const b = poseAt(seg, t + h, m)
  const v = { ...a }
  for (const key of KEYS) v[key] = (b[key] - a[key]) / (2 * h)
  return v
}

/**
 * Begin a new motion at time t from wherever `from` is then: pick the point in the new
 * motion's loop closest to the current pose and direction, so the blend is short and
 * natural.
 */
export function startFrom(from: Segment | null, to: MotionSpec, t: number, blend = 0.9): Segment {
  if (!from) return { to, t0: t, blend: 0, p0: null, v0: null, phase: 0, spin: 0 }
  const p0 = poseAt(from, t)
  const v0 = velocityAt(from, t)
  const m = motion(to)
  let best = 0
  let bestCost = Infinity
  const steps = 96
  for (let i = 0; i < steps; i++) {
    const u = (i / steps) * m.period
    const p = m.at(u)
    const q = m.at(u + 1 / 60)
    const turn = Math.round((p0.yaw - p.yaw) / 360)
    const dYaw = p.yaw + turn * 360 - p0.yaw
    const vYaw = (q.yaw - p.yaw) * 60
    const cost = dYaw * dYaw + 0.02 * (vYaw - v0.yaw) ** 2 + 4000 * (p.dy - p0.dy) ** 2
    if (cost < bestCost) {
      bestCost = cost
      best = u
    }
  }
  const spin = Math.round((p0.yaw - m.at(best).yaw) / 360)
  return { to, t0: t, blend, p0, v0, phase: best, spin }
}


/**
 * The frames a layer plays for a segment, at `fps`: the blend (played once), then one loop
 * of the new motion (repeated). `count` is the turntable's number of drawings.
 */
export function framesOf(seg: Segment, count: number, fps = 30) {
  const m = motion(seg.to)
  const place = (t: number): Placed => {
    const p = poseAt(seg, seg.t0 + t, m)
    return { index: Math.round((p.yaw / 360) * count), dy: p.dy, tilt: p.tilt, sx: p.sx, sy: p.sy }
  }
  const nL = seg.p0 ? Math.max(1, Math.round(seg.blend * fps)) : 0
  const lead = Array.from({ length: nL }, (_, i) => place((i * seg.blend) / nL))
  const nP = Math.max(1, Math.round(m.period * fps))
  const start = nL ? seg.blend : 0
  const loop = Array.from({ length: nP }, (_, j) => place(start + (j * m.period) / nP))
  return { lead, leadSeconds: nL ? seg.blend : 0, loop, loopSeconds: m.period }
}
