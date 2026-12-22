// The dance: how a loop baked with the "dance" motion is played. Its frames are three clips (see
// DANCE in tools/bake-ascii.mjs): winding up from the ring into an endless eight, spinning like
// a top, and unwinding, slowly, back through the ring. Each clip begins where the one before it
// ends, and spinning ends where it began, so a twist can spin for as long as it likes; and played
// backwards, frame for frame, the same twist goes the other way round. So one short film makes
// a dance that need never come out the same way twice.

import type { Play } from './svg'

/** The three clips' lengths in frames, and how many times the spinning clip goes round in one full turn. */
export type Dance = { clips: [number, number, number]; round: number }

/** Numbers from 0 to 1 that look random but are the same for the same seed. */
export function chance(seed: number) {
  let n = (seed * 7919 + 104729) % 2147483647 || 1
  return () => (n = (n * 16807) % 2147483647) / 2147483647
}

/** One twist with `turns` full turns as a top, forwards or backwards. */
export function twist({ clips: [up, spin, down], round }: Dance, turns: number, backwards = false): number[] {
  const order: number[] = []
  for (let f = 0; f < up; f++) order.push(f)
  for (let k = 0; k < turns * round; k++) for (let f = 0; f < spin; f++) order.push(up + f)
  for (let f = 0; f < down; f++) order.push(up + spin + f)
  return backwards ? order.reverse() : order
}

/**
 * A dance: twist after twist, most with one more turn at the top, some with two or three, never
 * three of a kind in a row. With `backwards`, it starts with that many twists the other way round
 * and then turns, at the ring, where a twist goes slowest.
 */
export function dance(d: Dance, seed: number, backwards = 0, twists = 6): Play {
  const random = chance(seed)
  let last = 0
  let before = 0
  const turns = () => {
    let n = 1
    do {
      const r = random()
      n = r < 0.48 ? 1 : r < 0.8 ? 2 : 3
    } while (n === last && n === before)
    before = last
    last = n
    return n
  }
  const intro = Array.from({ length: backwards }, () => twist(d, Math.min(2, turns()), true)).flat()
  const loop = Array.from({ length: twists }, () => twist(d, turns())).flat()
  return { intro, loop }
}

/**
 * A storm: its calm, over and over, and now and then a burst, sooner the first time than after that, and never
 * the same number of rounds apart as the time before.
 */
export function storm({ calm, burst }: { calm: number; burst: number }, seed: number, bursts = 3): Play {
  const random = chance(seed)
  const loop: number[] = []
  let last = 0
  for (let n = 0; n < bursts; n++) {
    let rounds = 0
    do rounds = n ? 2 + Math.floor(random() * 4) : 1 + Math.floor(random() * 2)
    while (rounds === last)
    last = rounds
    for (let k = 0; k < rounds; k++) for (let f = 0; f < calm; f++) loop.push(f)
    for (let f = 0; f < burst; f++) loop.push(calm + f)
  }
  return { intro: [], loop }
}
