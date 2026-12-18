import { describe, expect, it } from 'vitest'
import { findMeeting } from '../src/meeting.ts'
import { halvesShareText, linesShareText, reportShareText, withLink } from '../src/shareText.ts'

describe('reportShareText', () => {
  it('names the year', () => {
    expect(reportShareText('rappzula', 39, '2026')).toBe(
      'rappzula’s listening age in 2026 is 39. What’s yours? Find out at scrobbleyears.com',
    )
  })
  it('reads naturally for rolling periods and all time', () => {
    expect(reportShareText('rj', 45, 'week')).toBe('rj’s listening age over the past week is 45. What’s yours? Find out at scrobbleyears.com')
    expect(reportShareText('rj', 45, 'all')).toBe('rj’s all-time listening age is 45. What’s yours? Find out at scrobbleyears.com')
  })
})

describe('halvesShareText', () => {
  it('leads with the gap', () => {
    expect(halvesShareText(['rappzula', 'JoshuaOliver'], [39, 59], '2026')).toBe(
      'rappzula and JoshuaOliver’s music is 20 years apart in 2026 (39 vs 59). Compare yours at scrobbleyears.com',
    )
  })
  it('says one year, not one years', () => {
    expect(halvesShareText(['a', 'b'], [30, 31], 'month')).toContain('is 1 year apart over the past month')
  })
  it('celebrates the same age', () => {
    expect(halvesShareText(['a', 'b'], [40, 40], '2025')).toBe(
      'a and b have the same listening age in 2025: 40. Compare yours at scrobbleyears.com',
    )
  })
})

describe('linesShareText', () => {
  it('tells the same story as the page', () => {
    const meeting = findMeeting(
      [{ year: 2009, age: 22 }, { year: 2026, age: 39 }],
      [{ year: 2009, age: 22 }, { year: 2026, age: 59 }],
      2026,
    )
    expect(linesShareText(['rappzula', 'JoshuaOliver'], meeting)).toBe(
      'rappzula and JoshuaOliver: They were both 22 in 2009. Their music is 20 years apart now. Compare yours at scrobbleyears.com',
    )
  })
})

describe('withLink', () => {
  const url = 'https://scrobbleyears.com/rappzula/2026'
  it('puts the link where the site name was', () => {
    expect(withLink(reportShareText('rappzula', 39, '2026'), url)).toBe(
      `rappzula’s listening age in 2026 is 39. What’s yours? ${url}`,
    )
  })
  it('works for comparisons', () => {
    expect(withLink(halvesShareText(['rappzula', 'JoshuaOliver'], [39, 59], '2026'), url)).toBe(
      `rappzula and JoshuaOliver’s music is 20 years apart in 2026 (39 vs 59). Compare yours: ${url}`,
    )
  })
})
