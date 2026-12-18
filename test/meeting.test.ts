import { describe, expect, it } from 'vitest'
import { findMeeting } from '../src/meeting.ts'

const line = (start: number, ...ages: (number | null)[]) =>
  ages.flatMap((age, i) => (age === null ? [] : [{ year: start + i, age }]))

describe('findMeeting', () => {
  it('leads with the last year two people were the same age', () => {
    const m = findMeeting(line(2010, 20, 25, 30, 39), line(2010, 20, 25, 50, 58), 2013)
    expect(m).toEqual({ headline: 'They were both 25 in 2011', detail: 'Their music is 19 years apart now.', year: 2011 })
  })
  it('notices when they are the same age now', () => {
    expect(findMeeting(line(2025, 20, 39), line(2025, 30, 39), 2026).headline).toBe('They’re both 39 now')
  })
  it('falls back to the closest year', () => {
    const m = findMeeting(line(2010, 20, 24, 30), line(2010, 40, 25, 50), 2012)
    expect(m).toMatchObject({ headline: 'They were closest in 2011', year: 2011 })
    expect(m.detail).toBe('Their music was 1 year apart then, and it’s 20 years apart now.')
  })
  it('says so when they have never been closer', () => {
    expect(findMeeting(line(2010, 20, 30), line(2010, 50, 40), 2011).headline).toBe('They’ve never been closer')
  })
  it('only compares years they both have', () => {
    expect(findMeeting(line(2010, 20, null, 30), line(2011, 20), 2012).year).toBeNull()
    expect(findMeeting(line(2010, 20, 25), line(2010, 30), 2026).detail).toContain('in 2010')
  })
})
