export type Mode = 'idle' | 'thinking' | 'talking' | 'tool' | 'done'
export type Mood = { mode: Mode; tool: string | null }
/** What the tuner shows: which skin and state, and how the last bake went. */
/** One drawn copy of the avatar; while the state changes, the new one fades in over the old. */
export type Layer = { id: number; skin: string; mode: Mode }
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
