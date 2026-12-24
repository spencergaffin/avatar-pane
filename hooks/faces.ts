/**
 * An avatar that has several pictures for one state (see `faces` in skins.ts), and which of them comes next. Some are linked: there is a way drawn from one into the
 * other, and she just moves. Those are taken while they last, one after another; from the last of them the flock flies to where she has not been for the longest.
 */
export type Ways = Record<string, unknown>
/** The way from a face to another, if there is one, by the number of each (the first is 0). */
export const wayBetween = (from: number, to: number) => `${from + 1}-${to + 1}`

/** For each of `n` faces, the first of those that it is linked with, by whichever way. */
function groups(n: number, ways: Ways): number[] {
  const of = Array.from({ length: n }, (_, i) => i)
  for (let changed = true; changed; ) {
    changed = false
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if (of[b]! > of[a]! && (wayBetween(a, b) in ways || wayBetween(b, a) in ways)) { of[b] = of[a]!; changed = true }
    }
  }
  return of
}

/**
 * The face that comes next, given those there have been (`seen`, the last one at the end). `flies`: it comes from another state, so no way leads there.
 * The very first is the first there is.
 */
export function nextFace(n: number, ways: Ways, seen: number[], random: () => number, flies = false): number {
  const now = seen.at(-1)
  if (now === undefined || n < 2) return 0
  const any = (of: number[]) => of[Math.min(of.length - 1, Math.floor(random() * of.length))]!
  const of = groups(n, ways), all = of.map((_, i) => i), size = (f: number) => of.filter(g => g === of[f]).length
  if (!flies) {
    // (not one it has been to since it came to these)
    let since = seen.length - 1
    while (since > 0 && of[seen[since - 1]!] === of[now] && seen.length - since < size(now)) since--
    const on = all.filter(f => wayBetween(now, f) in ways && !seen.slice(since).includes(f))
    if (on.length) return any(on)
  }
  const last = (f: number) => Math.max(...all.filter(g => of[g] === of[f]).map(g => seen.lastIndexOf(g)))
  const others = all.filter(f => of[f] !== of[now])
  if (!others.length) return any(all.filter(f => f !== now))
  // one of the two that were seen the longest ago, by one of its ends: so all of its ways can follow
  const old = [...new Set(others.map(f => of[f]!))].map(g => [last(g), random(), g] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 2)
  const group = old.length > 1 && old[0]![0] >= 0 && random() < 0.35 ? old[1]![2] : old[0]![2]
  const its = all.filter(f => of[f] === group), links = (f: number) => its.filter(g => wayBetween(f, g) in ways).length, least = Math.min(...its.map(links))
  return any(its.filter(f => links(f) === least))
}
