import { describe, expect, it } from 'vitest'
import { albumKey, cleanTitle, isCompilation, isHoliday } from '../shared/albums.ts'
import { matchYears } from '../shared/musicbrainz.ts'

describe('cleanTitle', () => {
  it.each([
    ['Nimrod (25th Anniversary Edition)', 'Nimrod'],
    ['Abbey Road (Remastered)', 'Abbey Road'],
    ['Saviors (édition de luxe)', 'Saviors'],
    ['Hybrid Theory (Bonus Edition) [Explicit]', 'Hybrid Theory'],
    ['Espresso - Single', 'Espresso'],
    ['1989 (Taylor’s Version) [Deluxe]', '1989'],
    ['(What’s the Story) Morning Glory?', '(What’s the Story) Morning Glory?'],
    ['Deluxe', 'Deluxe'],
  ])('%s -> %s', (input, output) => expect(cleanTitle(input)).toBe(output))
})

describe('albumKey', () => {
  it('matches editions and punctuation variants', () => {
    expect(albumKey('Beyoncé', 'I Am… Sasha Fierce (Deluxe Edition)')).toBe(albumKey('Beyonce', 'I Am... Sasha Fierce'))
  })
  it('keeps symbol-only titles distinct', () => {
    expect(albumKey('Ed Sheeran', '÷')).not.toBe(albumKey('Ed Sheeran', '+'))
  })
})

it('sets aside holiday music and collections, but not lookalikes', () => {
  expect(isHoliday({ title: 'Merry Christmas (Deluxe)' })).toBe(true)
  expect(isHoliday({ title: 'American Holiday' })).toBe(false)
  expect(isCompilation({ artist: 'Queen', title: 'Greatest Hits' })).toBe(true)
  expect(isCompilation({ artist: 'Various Artists', title: 'Lost in Translation' })).toBe(true)
  expect(isCompilation({ artist: 'Adele', title: '21' })).toBe(false)
})

describe('matchYears', () => {
  const group = (title: string, artist: string, date: string, secondary: string[] = []) => ({
    title,
    'first-release-date': date,
    'secondary-types': secondary,
    'artist-credit': [{ name: artist, artist: { name: artist } }],
  })
  it('takes the earliest exact match and ignores other titles, artists and compilations', () => {
    const album = { key: 'k', artist: 'Green Day', title: 'Dookie (30th Anniversary Deluxe Edition)' }
    const body = {
      'release-groups': [
        group('Dookie', 'Green Day', '2001-01-01'),
        group('Dookie', 'Green Day', '1994-02-01'),
        group('Dookie', 'Green Day', '1990', ['Compilation']),
        group('Dookie', 'Someone Else', '1980'),
        group('Dookie Demos', 'Green Day', '1993'),
      ],
    }
    expect(matchYears([album], body).get('k')).toBe(1994)
  })
  it('records albums it could not find', () => {
    expect(matchYears([{ key: 'k', artist: 'A', title: 'B' }], { 'release-groups': [] }).get('k')).toBeNull()
  })
})
