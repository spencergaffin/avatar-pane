export type Mode = 'idle' | 'thinking' | 'talking' | 'tool' | 'done'
export type Mood = { mode: Mode; tool: string | null }
/** What Claude is doing, since when (`$.clock.now()` ms), and whether what swims about is facing the other way: kept over a reload. */
export type Doing = { mode: Mode; at: number; flip: boolean }
/** One drawing on the pane, from the bottom up: which change it went up with, and which of that change's drawings it is. */
export type Layer = { change: number; part: number; skin: string; mode: Mode }
/** All that is up on the desktop app; `turn` counts the times it was all taken away. */
export type Stage = { layers: Layer[]; turn: number }
/** One drawing on a surface that doesn't fly: a state's loop. */
export type PlainLayer = {
  id: number
  skin: string
  mode: Mode
  /** The frame its loop starts on: the one closest to what was showing. */
  start: number
  /** When it is on that frame, in `$.clock.now()` ms, to know which frame it is on later. */
  at: number
  /** What the layer under it was showing when it came in (that loop's skin, state and frame): drawn under its fade. */
  carry?: { skin: string; mode: Mode; frame: number }
}
export type Plain = { next: number; layers: PlainLayer[] }
/** What the tuner shows: which skin and state, and how the last bake went. */
export type Tune = { skin: string; mode: Mode; status: string; busy: boolean }

declare module 'claude-code' {
  interface PluginState {
    'avatar-pane': {
      mood: Shaped<Mood>
      doing: Shaped<Doing>
      skin: string
      view: string
      tune: Shaped<Tune>
      rev: number
      width: number
      stage: Shaped<Stage>
      plain: Shaped<Plain>
    }
  }
}
