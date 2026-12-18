import { describe, expect, it } from 'vitest'
import { artistEra } from '../shared/eras.ts'
import { matchYears } from '../shared/musicbrainz.ts'

const albums = (...rows: [number | null, number][]) => rows.map(([year, plays]) => ({ title: `Album ${year}`, year, plays }))

describe('artistEra', () => {
  it('finds a clear era and when albums start to count as late', () => {
    expect(artistEra(albums([1994, 25], [1997, 15], [2000, 10], [2004, 40], [2024, 5]), 2026)).toEqual({
      middle: 2000,
      lateFrom: 2014,
      heyday: { from: 1994, to: 2004, share: 0.947, topTitle: 'Album 2004', topYear: 2004, topPlays: 40 },
    })
  })
  it('leaves current artists alone', () => {
    expect(artistEra(albums([2021, 44], [2023, 34], [2026, 20]), 2026)).toBeNull()
  })
  it('leaves artists popular across decades alone', () => {
    expect(artistEra(albums([1975, 30], [1987, 20], [1999, 20], [2012, 30]), 2026)).toBeNull()
  })
  it('needs enough dated albums', () => {
    expect(artistEra(albums([1990, 50], [1992, 50]), 2026)).toBeNull()
    expect(artistEra(albums([1990, 20], [1991, 20], [1992, 20], [null, 40]), 2026)).toBeNull()
  })
})

it('prefers the studio album over an older demo with the same title', () => {
  const group = (date: string, primary: string, secondary: string[]) => ({
    title: 'Deftones', 'first-release-date': date, 'primary-type': primary, 'secondary-types': secondary,
    'artist-credit': [{ name: 'Deftones', artist: { name: 'Deftones' } }],
  })
  const body = { 'release-groups': [group('1992', 'EP', ['Demo']), group('2003-05-19', 'Album', [])] }
  expect(matchYears([{ key: 'k', artist: 'Deftones', title: 'Deftones' }], body).get('k')).toBe(2003)
})
