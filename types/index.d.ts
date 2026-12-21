export type Mode = 'idle' | 'thinking' | 'talking' | 'tool' | 'done'
export type Mood = { mode: Mode; tool: string | null }
/** What the tuner shows: which skin and state, and how the last bake went. */
export type Tune = { skin: string; mode: Mode; status: string; busy: boolean }

/** One instant of the avatar: which way it faces and how its drawing is placed. */
export type Pose = {
  /** Degrees it has turned (unbounded: a spin keeps counting). */
  yaw: number
  /** Up/down, as a share of the drawing's height (negative is up). */
  dy: number
  /** Degrees of tilt of the drawing (2D). */
  tilt: number
  /** Width and height scale of the drawing (a hop squashes and stretches). */
  sx: number
  sy: number
}

/** A state's motion: a named recipe, how fast and how big, and which way it faces. */
export type MotionSpec = { name: string; speed: number; amount: number; facing: number }

/**
 * A stretch of motion as one layer plays it: from `t0` (seconds), ease out of `p0`
 * (moving at `v0` per second) into `to` over `blend` seconds, then `to` alone, looping;
 * `phase` is where in its loop `to` starts, `spin` whole turns added to its yaw.
 */
export type Segment = {
  to: MotionSpec
  t0: number
  blend: number
  p0: Pose | null
  v0: Pose | null
  phase: number
  spin: number
}

/**
 * One drawn copy of the avatar. A turntable skin's layer carries its segment of motion;
 * a hand-drawn skin's has none. While the state changes the new one fades in over the old.
 */
export type Layer = { id: number; skin: string; mode: Mode; seg: Segment | null }
export type Stage = { next: number; layers: Layer[] }

declare module 'claude-code' {
  interface PluginState {
    'avatar-pane': {
      mood: Shaped<Mood>
      skin: string
      view: string
      tune: Shaped<Tune>
      rev: number
      width: number
      stage: Shaped<Stage>
    }
  }
}
