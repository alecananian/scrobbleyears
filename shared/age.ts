/** Plays by original release year. Values are shares that add up to 1. */
export type YearShares = Record<number, number>

export interface DatedAlbum {
  artist: string
  title: string
  plays: number
  year: number
}

export interface Era {
  start: number
  end: number
  /** Share of the listener's plays that fall in this span. */
  share: number
  /** Share of the comparison group's plays that fall in this span. */
  typicalShare: number
  albums: number
  /** Every play of those albums, without softening repeats. */
  plays: number
  /** Release year at the centre of the listening in this span, weighted like the shares. */
  middle: number
  score: number
}

export const SPAN = 5
/** Middle of the 16-21 range in which people tend to bond with music, rounded down. */
export const FORMATIVE_AGE = 18
export const MIN_ALBUMS_IN_ERA = 5
export const MIN_DATED_ALBUMS = 10
/** Overlapping spans that score at least this much of the best are too close to call. */
const NEAR_TIE = 0.95
const MIN_AGE = 16
const MAX_AGE = 100

/**
 * The square root softens repeat plays: 100 plays of one album count 10 times
 * as much as a single play, not 100 times, so one obsession can't set the age alone.
 */
export const weight = (plays: number) => Math.sqrt(plays)

export function toShares(albums: { plays: number; year: number }[]): YearShares {
  const shares: YearShares = {}
  let total = 0
  for (const a of albums) {
    shares[a.year] = (shares[a.year] ?? 0) + weight(a.plays)
    total += weight(a.plays)
  }
  for (const y of Object.keys(shares)) shares[Number(y)]! /= total
  return shares
}

/** Everyone counts equally, however much they listen. */
export function averageShares(all: YearShares[]): YearShares {
  const out: YearShares = {}
  for (const shares of all)
    for (const [y, s] of Object.entries(shares)) out[Number(y)] = (out[Number(y)] ?? 0) + s / all.length
  return out
}

const sumSpan = (shares: YearShares, start: number) => {
  let sum = 0
  for (let y = start; y < start + SPAN; y++) sum += shares[y] ?? 0
  return sum
}

/**
 * Scores every five-year span by how big a part of the listening it is, multiplied
 * by how many times (in doublings) it exceeds the comparison group. A span has to be
 * both substantial and unusual to win.
 */
export function rankEras(albums: DatedAlbum[], typical: YearShares, currentYear: number): Era[] {
  if (!albums.length) return []
  const mine = toShares(albums)
  const first = Math.min(...albums.map((a) => a.year))
  const eras: Era[] = []
  for (let start = Math.min(first, currentYear - SPAN + 1); start + SPAN - 1 <= currentYear; start++) {
    const end = start + SPAN - 1
    const inSpan = albums.filter((a) => a.year >= start && a.year <= end)
    if (inSpan.length < MIN_ALBUMS_IN_ERA) continue
    const plays = inSpan.reduce((sum, a) => sum + a.plays, 0)
    const weights = inSpan.reduce((sum, a) => sum + weight(a.plays), 0)
    const middle = Math.round(inSpan.reduce((sum, a) => sum + a.year * weight(a.plays), 0) / weights)
    const share = sumSpan(mine, start)
    const typicalShare = sumSpan(typical, start)
    const score = share * Math.log2((share + 0.005) / (typicalShare + 0.005))
    eras.push({ start, end, share, typicalShare, albums: inSpan.length, plays, middle, score })
  }
  return eras.sort((a, b) => b.score - a.score || b.share - a.share)
}

/**
 * Uses where the plays actually sit within the span, not its centre. Otherwise the newest span
 * (say 2022-2026) could never give less than 20, however new the music.
 */
export function ageForEra(era: { middle: number }, currentYear: number): number {
  return Math.min(MAX_AGE, Math.max(MIN_AGE, currentYear - era.middle + FORMATIVE_AGE))
}

/** Below this many plays in the winning span, a couple of albums either way could change the age. */
export const THIN_PLAYS = 30
export const isThin = (eraPlays: number) => eraPlays < THIN_PLAYS

const overlaps = (a: Era, b: Era) => a.start <= b.end && a.end >= b.start

/**
 * The best-scoring span, unless an overlapping one is practically level with it. Then the
 * one with more plays wins, so someone's favourites settle what would be a coin flip.
 */
function pickEra(ranked: Era[]): Era | undefined {
  const best = ranked[0]
  if (!best || best.score <= 0) return best
  return ranked
    .filter((e) => overlaps(e, best) && e.score >= best.score * NEAR_TIE)
    .reduce((winner, e) => (e.plays > winner.plays ? e : winner))
}

export interface AgeResult {
  age: number
  era: Era
  /** Best-scoring span that doesn't overlap the winner, if it's also above typical. */
  runnerUp: (Era & { age: number }) | null
}

export function listeningAge(albums: DatedAlbum[], typical: YearShares, currentYear: number): AgeResult | null {
  if (albums.length < MIN_DATED_ALBUMS) return null
  const eras = rankEras(albums, typical, currentYear)
  const era = pickEra(eras)
  if (!era) return null
  const second = eras.find((e) => !overlaps(e, era) && e.score > 0)
  return {
    age: ageForEra(era, currentYear),
    era,
    runnerUp: second ? { ...second, age: ageForEra(second, currentYear) } : null,
  }
}
