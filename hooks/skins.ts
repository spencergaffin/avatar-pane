// ─────────────────────────────────────────────────────────────────────────────
//  AVATAR SKINS — edit this file to change how the avatar looks.
//
//  Each skin has, for every mode, a list of frames (drawn in turn, one per
//  tick) and a color. A frame is plain text; keep every frame of a skin the
//  same width and height so the avatar doesn't jump around.
//
//  Modes:
//    idle      nothing happening
//    thinking  Claude is reasoning / waiting on the model
//    talking   Claude is writing its reply
//    tool      Claude is running a tool (the tool's name is shown under it)
//    done      the turn just finished (shown for a few seconds)
//
//  To add a hand-drawn skin: copy one below, rename the key, and add the name
//  to the "options" list of "skin" in .claude-plugin/plugin.json.
//
//  To make a skin from a 3D model (Blender, GLB, ...): see README.md,
//  "ASCII animation skins", or use /avatar tune. Those live in ascii/<name>/.
//  Colors are hex strings like '#ff8800'.
// ─────────────────────────────────────────────────────────────────────────────

import type { Mode } from '../types'
import type { Course } from './course'

export type SkinMode = {
  color: string
  label: string
  /** Frames for the smallest pane, played in a loop. */
  frames: string[]
  /** How long each frame shows; defaults to the mod's "speed" setting. */
  msPerFrame?: number
  /** Optional bigger versions, keyed by width in characters; the widest that fits is used. */
  sizes?: Record<string, string[]>
  /**
   * Frames kept in files beside the mod (baked ASCII skins): `<dir>/<mode>-<name>.txt`,
   * frames separated by form feeds. `sizes` lists [file name, width in characters].
   */
  stream?: { dir: string; sizes: [number, number][]; count: number }
  /**
   * Shading for ASCII art: each character is colored by its place in `ramp`
   * (faint to heavy), from `ink2` (faint) to `ink` (heavy), with a soft glow.
   */
  ramp?: string
  /** A loop whose frames are a dance's clips, played by its rules (see dance.ts) rather than in order. */
  dance?: { clips: [number, number, number]; round: number }
  /** A loop that is as good begun anywhere in it, and begins somewhere else each time. */
  anywhere?: boolean
  /** A storm: `calm` frames, which can go round and round, and then a `burst` out of them and back, which comes now and then (see dance.ts). */
  storm?: { calm: number; burst: number }
  /**
   * A loop that comes to nothing: by `frame`, all of it has gone into a hole `at` a place (as shares of its width and height).
   * It is seen through to there, once, before the avatar goes back to "idle", which then comes out of that hole.
   * `opens`: the frame it begins on, as it opens out of the hole again.
   */
  gone?: { frame: number; at: [number, number]; opens?: number }
  /** There are so many of it, all alike but for how they go, in `<mode>-<draw>-2.txt` and on: each time it is another one. */
  takes?: number
  /** It has other pictures besides the first, in `<mode>-<draw>-2.txt` and on, each with its own `areas` and `water`. For as long as it lasts it goes from one to another now and then (see faces.ts). */
  faces?: { areas: Area[]; water: Water }[]
  /**
   * Between some of those there is a way drawn beforehand, in `<mode>-<draw>-<from>-<to>.txt`, by those two: she moves from the one into the other, and nothing flies. It begins with some frames of the loop it leaves,
   * the last of its round (so many: `after`), comes to the other's at the frame `lands`, and that is there the frame `opens` of its round.
   */
  ways?: Record<string, { after: number; lands: number; opens: number }>
  /** It has no picture of its own (yet): it goes on as this other state, whose loop just plays on; only the label changes. */
  as?: Mode
  /** States whose picture is much the same as this one's: from here to there it only shifts (see `shift` in murmur.ts), and nothing flies. */
  near?: Mode[]
  /** The characters that what is behind it is written in, where its picture has a background that fills the box: that doesn't fly, it goes and comes softly. */
  behind?: string
  /**
   * Where it moves, if all the rest of a picture that fills the box stands still: pieces beside each other, each [from row, to row, from column, to column] of the size
   * it is drawn at. Each piece is a drawing that has all of its movement, over one of what stands still: so none ever takes over from another.
   */
  areas?: Area[]
  /**
   * What lights up now and then, brighter than any character is by itself, where all the rest of it stands still (with `areas`): `at` these places, each [row, column, how many],
   * `when` in every `round` of so many ms: [from, how long it comes, how long it stays, how long it goes].
   */
  flares?: Flares
  /** What is behind it shifts all the time, as smoke does, or water (with `areas`): light and shade drift over it, and it swells and shrinks. */
  water?: Water
  /** On its way out of here into another state the flock goes round so many times more, all of it, as smoke, another way each time (see WAYS in murmur.ts), and takes a little longer. */
  whirls?: number
  /**
   * It swims about for as long as it likes, never the same twice over: its rounds in `<mode>-<draw>.txt`, `-2` and on, and after those
   * its clips (see course.ts). A state `near` it that has the same course goes on from the same moment of it, frame for frame.
   */
  course?: Course
  /** `<mode>-<draw>.txt` holds each of its pictures once, and this is the order they are shown in: from one frame to another, that one not included. What is seen twice stands here twice. */
  plays?: [number, number][]
  /** So many frames of it are seen once, and only what comes after them goes round. The avatar doesn't go back to "idle" before they have been. */
  once?: number
  ink?: string
  ink2?: string
}

/** A part of a loop's grid: from a row up to another, and from a column up to another. */
export type Area = [number, number, number, number]
/** Places beside each other on the grid: [row, column, how many]. */
export type Spot = [number, number, number]
/**
 * What is behind an avatar: the places that are its `own`, and stay out of all that; and how far that reaches from its middle `at`, all around it from the right on
 * by the clock, in units of the box: when it is at its widest, and at its narrowest.
 */
export type Water = { own: Spot[]; at: [number, number]; edge: [number, number][] }

export type Flares = { /** How much of it is to be seen in between, from 0 to 1. */ rest?: number; at: Spot[]; round: number; when: [number, number, number, number][] }

export type Skin = {
  /** Background tint of the avatar's card. */
  background: string
  /** Which of its baked sizes it is drawn at on the desktop app. */
  draw?: number
  /** Per-mode frames and color. */
  modes: Record<Mode, SkinMode>
}

// Hand-drawn skins below; ASCII-animation skins baked from 3D models
// (tools/bake-ascii.mjs) live in ./ascii and are added at the bottom.
const drawn: Record<string, Skin> = {
  robot: {
    background: '#1b2333',
    modes: {
      idle: {
        color: '#8fb3ff',
        label: 'Idle',
        frames: [
          ' .-----. \n | o o | \n |  -  | \n \'-----\' \n  /| |\\  ',
          ' .-----. \n | o o | \n |  -  | \n \'-----\' \n  /| |\\  ',
          ' .-----. \n | o o | \n |  -  | \n \'-----\' \n  /| |\\  ',
          ' .-----. \n | - - | \n |  -  | \n \'-----\' \n  /| |\\  ',
        ],
      },
      thinking: {
        color: '#c39bff',
        label: 'Thinking',
        frames: [
          ' .-----.  .\n | o o | \n |  ~  | \n \'-----\' \n  /| |\\  ',
          ' .-----. o \n | o o | \n |  ~  | \n \'-----\' \n  /| |\\  ',
          ' .-----.O  \n | o o | \n |  ~  | \n \'-----\' \n  /| |\\  ',
          ' .-----. o \n | ° ° | \n |  ~  | \n \'-----\' \n  /| |\\  ',
        ],
      },
      talking: {
        color: '#7ee0b5',
        label: 'Writing',
        frames: [
          ' .-----.   \n | o o |   \n |  o  | ) \n \'-----\'   \n  /| |\\    ',
          ' .-----.   \n | o o |   \n |  -  |  )\n \'-----\'   \n  /| |\\    ',
          ' .-----.   \n | o o |   \n |  O  | ))\n \'-----\'   \n  /| |\\    ',
          ' .-----.   \n | o o |   \n |  -  |   \n \'-----\'   \n  /| |\\    ',
        ],
      },
      tool: {
        color: '#ffb86b',
        label: 'Running',
        frames: [
          ' .-----.   \n | > < |   \n |  =  |   \n \'-----\'   \n  /| |\\_%  ',
          ' .-----.   \n | > < |   \n |  =  |   \n \'-----\'   \n  /| |\\-%  ',
          ' .-----.   \n | > < |   \n |  =  |   \n \'-----\'   \n  /| |\\/%  ',
          ' .-----.   \n | > < |   \n |  =  |   \n \'-----\'   \n  /| |\\-%  ',
        ],
      },
      done: {
        color: '#9be37b',
        label: 'Done',
        frames: [
          ' .-----. \n | ^ ^ | \n | \\_/ | \n \'-----\' \n \\/| |\\/ ',
          ' .-----. \n | ^ ^ | \n | \\_/ | \n \'-----\' \n  /| |\\  ',
        ],
      },
    },
  },

  cat: {
    background: '#2b2130',
    modes: {
      idle: {
        color: '#f5c2e7',
        label: 'Napping',
        frames: [
          ' /\\_/\\  \n( -.- ) z\n > ^ <  ',
          ' /\\_/\\  \n( -.- )Z \n > ^ <  ',
          ' /\\_/\\  \n( -.- )  \n > ^ <  ',
        ],
      },
      thinking: {
        color: '#cba6f7',
        label: 'Pondering',
        frames: [
          ' /\\_/\\ ?\n( o.o )  \n > ^ <  ',
          ' /\\_/\\  \n( o.o )? \n > ^ <  ',
          ' /\\_/\\  \n( O.O )  \n > ^ < ?',
        ],
      },
      talking: {
        color: '#a6e3a1',
        label: 'Meowing',
        frames: [
          ' /\\_/\\  \n( ^o^ )~ \n > ^ <  ',
          ' /\\_/\\  \n( ^-^ )  \n > ^ <  ',
        ],
      },
      tool: {
        color: '#fab387',
        label: 'Pawing at',
        frames: [
          ' /\\_/\\  \n( >.< )  \n >   <o ',
          ' /\\_/\\  \n( >.< )  \n >  o<  ',
          ' /\\_/\\  \n( >.< )  \n > o <  ',
        ],
      },
      done: {
        color: '#94e2d5',
        label: 'Purring',
        frames: [' /\\_/\\  \n( ^.^ ) ♥\n > ^ <  ', ' /\\_/\\ ♥\n( ^.^ )  \n > ^ <  '],
      },
    },
  },

  ghost: {
    background: '#202628',
    modes: {
      idle: {
        color: '#e0e0e0',
        label: 'Floating',
        frames: [
          '  .-.  \n (o o) \n | O | \n |   | \n \'~~~\' ',
          '  .-.  \n (o o) \n | O | \n |   | \n \'^~^\' ',
        ],
      },
      thinking: {
        color: '#9ad0ff',
        label: 'Haunting ideas',
        frames: [
          '  .-.  \n (° °) \n | o | \n |   | \n \'~~~\' ',
          '  .-.  \n (° °) \n | . | \n |   | \n \'^~^\' ',
          '  .-.  \n (- -) \n | o | \n |   | \n \'~^~\' ',
        ],
      },
      talking: {
        color: '#b9f6ca',
        label: 'Whispering',
        frames: [
          '  .-.  \n (o o) \n | O | \n |   | \n \'~~~\' ',
          '  .-.  \n (o o) \n | o | \n |   | \n \'^~^\' ',
        ],
      },
      tool: {
        color: '#ffcc80',
        label: 'Possessing',
        frames: [
          '  .-.  \n (> <) \n | = | \n |   |~\n \'~~~\' ',
          '  .-.  \n (> <) \n | = | \n |   |=\n \'^~^\' ',
        ],
      },
      done: {
        color: '#ccff90',
        label: 'Boo!',
        frames: ['  .-.  \n (^ ^) \n | D | \n |   | \n \'~~~\' '],
      },
    },
  },

  blob: {
    background: '#1f2a22',
    modes: {
      idle: {
        color: '#7bd88f',
        label: 'Chilling',
        frames: ['  ____  \n /    \\ \n| •  • |\n \\____/ ', '  ____  \n /    \\ \n| -  - |\n \\____/ ', '        \n  ____  \n/ •  • \\\n\\______/'],
      },
      thinking: {
        color: '#c792ea',
        label: 'Bubbling',
        frames: ['  ____ o\n /    \\ \n| •  • |\n \\____/ ', '  ____O \n /    \\ \n| •  • |\n \\____/ '],
      },
      talking: {
        color: '#82aaff',
        label: 'Blobbing',
        frames: ['  ____  \n /    \\ \n| •o • |\n \\____/ ', '  ____  \n /    \\ \n| •- • |\n \\____/ '],
      },
      tool: {
        color: '#ffcb6b',
        label: 'Squishing',
        frames: ['        \n  ____  \n/ >  < \\\n\\______/', '  ____  \n /    \\ \n| >  < |\n \\____/ '],
      },
      done: {
        color: '#c3e88d',
        label: 'Happy',
        frames: ['  ____  \n /    \\ \n| ^  ^ |\n \\_\\/_/ '],
      },
    },
  },
}

/** The hand-drawn skins. Baked skins are found in ascii/<name>/skin.json as the mod runs. */
export const skins: Record<string, Skin> = drawn

export const defaultSkin = 'monkey'
