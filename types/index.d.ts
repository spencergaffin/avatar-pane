export type Mode = 'idle' | 'thinking' | 'talking' | 'tool' | 'done'
export type Mood = { mode: Mode; tool: string | null }
/** One drawing on the pane, from the bottom up: a loop, or one of the drawings of a flight into a loop. */
export type Layer = {
  id: number
  skin: string
  mode: Mode
  /** The frame its loop starts on, or, for a loop a flight lands in, the one it is on as the flight ends. */
  start: number
  /** When it is on that frame, in `$.clock.now()` ms, to know which frame it is on later. */
  at: number
  /** For a loop that comes in without a flight: what the layer under it was showing then (that loop's skin, state and frame), drawn under its fade. */
  carry?: { skin: string; mode: Mode; frame: number }
  /** For a loop that goes up under a flight into it: how long after they go up that flight ends, in ms. */
  lands?: number
  /** For a drawing of a flight rather than a loop: which flight, and which of its drawings. */
  flight?: { id: number; part: number }
}
export type Stage = { next: number; layers: Layer[] }
/** What the tuner shows: which skin and state, and how the last bake went. */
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
