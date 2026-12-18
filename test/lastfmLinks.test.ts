import { describe, expect, it } from 'vitest'
import { rangeDates } from '../shared/ranges.ts'
import { albumUrl, playsUrl } from '../src/lastfmLinks.ts'

describe('Last.fm links', () => {
  it('match how Last.fm writes names', () => {
    expect(albumUrl('Bob Marley & The Wailers', 'Legend')).toBe('https://www.last.fm/music/Bob+Marley+&+The+Wailers/Legend')
    expect(albumUrl('AC/DC', "Who Made Who?")).toBe('https://www.last.fm/music/AC%2FDC/Who+Made+Who%3F')
    expect(albumUrl('Ed Sheeran', '+')).toBe('https://www.last.fm/music/Ed+Sheeran/%252B')
  })
  it('limit plays to the dates of the report', () => {
    expect(playsUrl('rappzula', 'Thrice', 'Vheissu', '2025')).toBe(
      'https://www.last.fm/user/rappzula/library/music/Thrice/Vheissu?from=2025-01-01&to=2025-12-31',
    )
    expect(playsUrl('rappzula', 'Thrice', 'Vheissu', 'all')).not.toContain('?')
    expect(rangeDates('week', new Date('2026-12-15T12:00:00Z'))).toEqual({ from: '2026-12-08', to: '2026-12-15' })
  })
})
