import { describe, expect, it } from 'vitest'
import { ageForEra, averageShares, type DatedAlbum, isThin, listeningAge, toShares, type YearShares } from '../shared/age.ts'

const NOW = 2026
const albums = (start: number, end: number, count: number, plays = 10): DatedAlbum[] =>
  Array.from({ length: count }, (_, i) => ({
    artist: `Artist ${start}-${i}`,
    title: `Album ${i}`,
    plays,
    year: start + (i % (end - start + 1)),
  }))
const total = (s: YearShares) => Object.values(s).reduce((a, b) => a + b, 0)

/** Mostly recent, with a tail going back to 1970, like real charts. */
const typical: YearShares = {}
for (let y = 1970; y <= NOW; y++) typical[y] = 0.94 ** (NOW - y)
const sum = total(typical)
for (const y of Object.keys(typical)) typical[Number(y)]! /= sum

describe('shares', () => {
  it('always add up to 1', () => {
    const a = toShares(albums(1990, 1999, 20))
    const b = toShares(albums(2010, 2019, 20))
    expect(total(a)).toBeCloseTo(1)
    expect(total(averageShares([a, b]))).toBeCloseTo(1)
  })
})

describe('ageForEra', () => {
  it('assumes you were 18 in the year the listening centres on', () => {
    expect(ageForEra({ middle: 1978 }, NOW)).toBe(66)
    expect(ageForEra({ middle: 2024 }, NOW)).toBe(20)
    expect(ageForEra({ middle: NOW }, NOW)).toBe(18)
    expect(ageForEra({ middle: 1927 }, NOW)).toBe(100)
  })
})

describe('listeningAge', () => {
  it('finds an unusual era even when recent music has more plays', () => {
    const mine = [...albums(2022, 2026, 25), ...albums(1994, 1998, 18)]
    const result = listeningAge(mine, typical, NOW)!
    expect(result.era).toMatchObject({ start: 1994, end: 1998 })
    expect(result.age).toBe(48)
  })
  it('gives a young age to someone who mostly plays new releases', () => {
    expect(listeningAge([...albums(2022, 2026, 40), ...albums(1980, 2015, 10)], typical, NOW)!.age).toBe(20)
  })
  it('can go below 20 for someone who mostly plays this year’s releases', () => {
    const mine = [...albums(2026, 2026, 40), ...albums(2022, 2025, 4), ...albums(1980, 2015, 10)]
    const result = listeningAge(mine, typical, NOW)!
    expect(result.era).toMatchObject({ start: 2022, end: 2026, middle: 2026 })
    expect(result.age).toBe(18)
  })
  it('places the age where the plays sit within the span', () => {
    const mine = [...albums(1994, 1994, 12, 40), ...albums(1995, 1998, 8), ...albums(2022, 2026, 25)]
    const result = listeningAge(mine, typical, NOW)!
    expect(result.era.start).toBeLessThanOrEqual(1994)
    expect(result.age).toBe(NOW - result.era.middle + 18)
    expect(result.era.middle).toBeLessThan(1996)
  })
  it('is not decided by one old album on repeat', () => {
    const mine = [...albums(2008, 2012, 30), { artist: 'A', title: 'B', plays: 1000, year: 1965 }]
    expect(listeningAge(mine, typical, NOW)!.era.start).toBe(2008)
  })
  it('changes with the comparison group', () => {
    const mine = [...albums(1994, 1998, 20), ...albums(2012, 2016, 15)]
    const ninetiesCrowd = toShares(albums(1992, 2000, 40))
    expect(listeningAge(mine, typical, NOW)!.era.start).toBe(1994)
    expect(listeningAge(mine, averageShares([ninetiesCrowd, ninetiesCrowd, typical]), NOW)!.era.start).toBe(2012)
  })
  describe('near-ties', () => {
    const flat: YearShares = Object.fromEntries(Array.from({ length: 57 }, (_, i) => [1970 + i, 1 / 57]))
    const favourite = (year: number, plays: number): DatedAlbum => ({ artist: 'Favourite', title: 'Album', plays, year })
    // 2001 and 2006 sit either side of the shared years 2002-2005, so 2001-2005 and 2002-2006 nearly tie.
    const shared = [...albums(2002, 2005, 20), ...albums(1975, 1994, 20)]
    it('go to the overlapping span with more plays', () => {
      const many = Array.from({ length: 4 }, (_, i) => ({ ...favourite(2001, 4), title: `Minor ${i}` }))
      const result = listeningAge([...shared, ...many, favourite(2006, 60)], flat, NOW)!
      expect(result.era).toMatchObject({ start: 2002, end: 2006 })
    })
    it('leave a clear winner alone, however many plays a weaker span has', () => {
      const result = listeningAge([...albums(2001, 2005, 30), ...albums(1975, 1994, 20), favourite(2007, 400)], flat, NOW)!
      expect(result.era.start).toBeLessThanOrEqual(2003)
      expect(listeningAge([...albums(1996, 2000, 30), ...albums(1975, 1994, 20), favourite(2012, 2000)], flat, NOW)!.era).toMatchObject({ start: 1996, end: 2000 })
    })
  })
  it('offers a runner-up that does not overlap the winner', () => {
    const r = listeningAge([...albums(1974, 1978, 20), ...albums(1994, 1998, 20)], typical, NOW)!
    expect(r.runnerUp!.start > r.era.end || r.runnerUp!.end < r.era.start).toBe(true)
  })
  it('flags results that rest on few plays', () => {
    expect(isThin(10)).toBe(true)
    expect(isThin(59)).toBe(false)
  })
  it('declines to guess from too little listening', () => {
    expect(listeningAge(albums(1990, 1994, 9), typical, NOW)).toBeNull()
    expect(listeningAge([], typical, NOW)).toBeNull()
    expect(listeningAge(Array.from({ length: 12 }, (_, i) => albums(1950 + i * 6, 1950 + i * 6, 1)[0]!), typical, NOW)).toBeNull()
  })
})
