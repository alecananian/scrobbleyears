import { describe, expect, it } from 'vitest'
import { defaultRange, rangeChoices } from '../shared/ranges.ts'
import { parseRoute, reportUrl } from '../src/route.ts'

const parse = (path: string) => parseRoute(new URL(path, 'https://example.com'))

describe('report addresses', () => {
  it('look clean', () => {
    expect(reportUrl({ user: 'rappzula', range: '2026', useEras: true })).toBe('/rappzula/2026')
    expect(reportUrl({ user: 'rappzula', range: 'quarter', useEras: false })).toBe('/rappzula/past-3-months?dates=release')
  })
  it('survive a round trip for every range, with heydays on or off', () => {
    for (const user of ['rappzula', 'Some_User-1', 'api'])
      for (const range of [...rangeChoices(), '2015' as const])
        for (const useEras of [true, false])
          expect(parse(reportUrl({ user, range, useEras }))).toEqual({ user, versus: '', range, useEras })
  })
  it('fall back to this year when the range is missing or unknown', () => {
    for (const path of ['/rappzula', '/rappzula/', '/rappzula/nonsense', '/rappzula/1999'])
      expect(parse(path)).toEqual({ user: 'rappzula', versus: '', range: defaultRange(), useEras: true })
  })
  it('still understand older links', () => {
    expect(parse('/?user=rappzula&range=week&dates=release')).toEqual({ user: 'rappzula', versus: '', range: 'week', useEras: false })
  })
  it('treat the homepage and broken addresses as no listener', () => {
    expect(parse('/').user).toBe('')
    expect(parse('/%E0%A4%A').user).toBe('')
  })

  it('name both people in a comparison', () => {
    const both = { user: 'rappzula', versus: 'JoshuaOliver', useEras: true }
    expect(reportUrl({ ...both, range: 'all' })).toBe('/rappzula/vs/JoshuaOliver/all-time')
    for (const user of ['rappzula', 'api'])
      for (const range of rangeChoices()) expect(parse(reportUrl({ ...both, user, range }))).toEqual({ ...both, user, range })
    expect(parse('/rappzula/vs/JoshuaOliver')).toEqual({ ...both, range: defaultRange() })
  })
  it('turn unfinished or self comparisons into a normal report', () => {
    expect(parse('/rappzula/vs')).toMatchObject({ user: 'rappzula', versus: '' })
    expect(parse('/rappzula/vs/RAPPZULA/2025')).toMatchObject({ user: 'rappzula', versus: '', range: '2025' })
    expect(parse('/vs/2025')).toMatchObject({ user: 'vs', versus: '', range: '2025' })
  })
})
