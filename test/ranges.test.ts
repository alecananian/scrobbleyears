import { describe, expect, it } from 'vitest'
import { defaultRange, isRange, rangeChoices, rangeLabel, rangePhrase, thisYear } from '../shared/ranges.ts'
import { typicalMix } from '../shared/typical.ts'

describe('ranges', () => {
  it('defaults to this year and offers last year next', () => {
    expect(rangeChoices().slice(0, 2)).toEqual([defaultRange(), `${thisYear() - 1}`])
    expect(rangeLabel(defaultRange())).toBe(`${thisYear()}`)
  })
  it('accepts known periods and plausible years only', () => {
    for (const r of ['week', 'all', '2010', defaultRange()]) expect(isRange(r)).toBe(true)
    for (const r of ['', 'toString', '1999', `${thisYear() + 1}`, '20x5']) expect(isRange(r)).toBe(false)
  })
  it('reads naturally in a sentence', () => {
    expect(rangePhrase('2025')).toBe('in 2025')
    expect(rangePhrase('quarter')).toBe('over the past 3 months')
  })
})

describe('typicalMix', () => {
  const mix = (shares: Record<number, number>) => ({ listeners: 300, byRelease: shares, withEras: shares })
  const data = { builtIn: 2026, mixes: { 2026: mix({ 2026: 0.6, 2000: 0.4 }), 2025: mix({ 2025: 1 }), all: mix({ 2010: 1 }) } }
  it('uses the matching period', () => {
    expect(typicalMix(data, '2025', 2025).byRelease).toEqual({ 2025: 1 })
    expect(typicalMix(data, 'week', 2026).byRelease).toEqual({ 2026: 0.6, 2000: 0.4 })
    expect(typicalMix(data, 'all', 2026).byRelease).toEqual({ 2010: 1 })
  })
  it('moves the nearest period when there is no match', () => {
    expect(typicalMix(data, '2015', 2015).byRelease).toEqual({ 2015: 1 })
    expect(typicalMix(data, '2027', 2027).byRelease).toEqual({ 2027: 0.6, 2001: 0.4 })
  })
})
