export type Mode = 'idle' | 'thinking' | 'talking' | 'tool' | 'done'
export type Mood = { mode: Mode; tool: string | null }
/** What the tuner shows: which skin and state, and how the last bake went. */
/** One drawn copy of the avatar; while the state changes, the new one fades in over the old. */
export type Layer = {
  id: number
  skin: string
  mode: Mode
  /** The frame its loop starts on: the one closest to the pose showing when it came in. */
  start: number
  /** When it was drawn, in `$.clock.now()` ms, to know which frame it is on later. */
  at: number
  /** What the layer under it was showing when it came in (that loop's skin, state and frame): drawn under its fade. */
  carry?: { skin: string; mode: Mode; frame: number }
  /** A drawing of a flight into this loop (which flight, and which of its drawings) rather than the loop itself. */
  flight?: { id: number; part: number }
  /** Comes in at once, with no fade: the flight under it already shows its first frame. */
  cut?: boolean
}
export type Stage = { next: number; layers: Layer[] }
export type Tune = { skin: string; mode: Mode; status: string; busy: boolean }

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
