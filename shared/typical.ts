import type { YearShares } from './age.ts'
import { calendarYear, type Range } from './ranges.ts'

interface Mix {
  /** How many people's listening was averaged. */
  listeners: number
  byRelease: YearShares
  withEras: YearShares
}

/** What ordinary Last.fm listeners play, by release year. Built by scripts/sample-listeners.ts. */
export interface TypicalData {
  builtIn: number
  /** Keyed by calendar year, plus "all" for all-time listening. */
  mixes: Record<string, Mix>
}

/**
 * Picks the sampled period closest to the one being judged. If the years don't match, the
 * mix is moved to fit, so "two years old" stays "two years old". That keeps results
 * sensible for older years, and in January before anyone has rebuilt the sample.
 */
export function typicalMix(data: TypicalData, range: Range, asOf: number): Mix {
  let key = 'all'
  let sampledIn = data.builtIn
  if (range !== 'all') {
    const wanted = calendarYear(range) ?? asOf
    const years = Object.keys(data.mixes).filter((k) => k !== 'all').map(Number)
    sampledIn = years.reduce((best, y) => (Math.abs(y - wanted) < Math.abs(best - wanted) ? y : best))
    key = String(sampledIn)
  }
  const mix = data.mixes[key]!
  const shift = (shares: YearShares): YearShares =>
    Object.fromEntries(Object.entries(shares).map(([year, share]) => [Number(year) + asOf - sampledIn, share]))
  return { listeners: mix.listeners, byRelease: shift(mix.byRelease), withEras: shift(mix.withEras) }
}
