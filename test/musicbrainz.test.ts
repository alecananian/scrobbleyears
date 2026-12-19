import { describe, expect, it } from 'vitest'
import { candidate, type ReleaseGroup } from '../shared/musicbrainz.ts'

const group = (extra: Partial<ReleaseGroup>): ReleaseGroup => ({ title: 'Album', 'first-release-date': '2003-05-01', ...extra })

describe('candidate', () => {
  it('ranks albums above other types, and demos and live versions last', () => {
    expect(candidate(group({ 'primary-type': 'Album' }), 2026)).toEqual({ year: 2003, rank: 0 })
    expect(candidate(group({ 'primary-type': 'EP' }), 2026)).toEqual({ year: 2003, rank: 1 })
    expect(candidate(group({ 'primary-type': 'Album', 'secondary-types': ['Live'] }), 2026)).toEqual({ year: 2003, rank: 2 })
  })

  it('skips compilations, missing dates and impossible years', () => {
    expect(candidate(group({ 'secondary-types': ['Compilation'] }), 2026)).toBeNull()
    expect(candidate(group({ 'first-release-date': '' }), 2026)).toBeNull()
    expect(candidate(group({ 'first-release-date': '2030' }), 2026)).toBeNull()
    expect(candidate(group({ 'first-release-date': '1066' }), 2026)).toBeNull()
  })
})
