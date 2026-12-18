/** An album as it appears in someone's Last.fm chart. */
export interface PlayedAlbum {
  artist: string
  title: string
  plays: number
}

export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’‘`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const EDITION_WORDS =
  'deluxe|de luxe|edition|édition|remaster(?:ed)?|expanded|anniversary|version|bonus|reissue|mono|stereo|explicit|soundtrack|motion picture|cast recording'
const BRACKETED_EDITION = new RegExp(`\\s*[([][^()[\\]]*(?:${EDITION_WORDS})[^()[\\]]*[)\\]]\\s*$`, 'iu')
const DASHED_EDITION = /\s+[-–]\s+(?:single|ep|[^-–]*(?:remaster|edition|anniversary|deluxe)[^-–]*)$/iu

/** "Nimrod (25th Anniversary Edition)" -> "Nimrod", so reissues get the original year. */
export function cleanTitle(title: string): string {
  let current = title.trim()
  for (;;) {
    const next = current.replace(BRACKETED_EDITION, '').replace(DASHED_EDITION, '').trim()
    if (!next || next === current) return current
    current = next
  }
}

export function albumKey(artist: string, title: string): string {
  // Titles made only of symbols normalize to nothing, so fall back to the raw text.
  const part = (text: string) => normalize(text) || text.trim().toLowerCase()
  return `${part(artist)}|${part(cleanTitle(title))}`
}

const HOLIDAY = /\b(?:christmas|xmas|x-mas|noël|navidad|weihnacht\w*|holiday (?:music|songs|hits|album|classics)|jingle bells?|santa|yuletide)\b/iu

export function isHoliday(album: { title: string }): boolean {
  return HOLIDAY.test(album.title)
}

const COMPILATION = /\b(?:greatest hits|best of|the essential|essentials|anthology|very best|the collection|gold collection|number ones|the hits|singles collection)\b/iu

/** Collections span many years, so their own release date says little about the songs. */
export function isCompilation(album: { artist: string; title: string }): boolean {
  return normalize(album.artist) === 'various artists' || COMPILATION.test(album.title)
}

export type KeyedAlbum = PlayedAlbum & { key: string }

/** Drops albums whose year would mislead, and merges editions of the same album. */
export function datable(albums: PlayedAlbum[]): KeyedAlbum[] {
  const merged = new Map<string, KeyedAlbum>()
  for (const album of albums) {
    if (isHoliday(album) || isCompilation(album)) continue
    const key = albumKey(album.artist, album.title)
    const existing = merged.get(key)
    if (existing) existing.plays += album.plays
    else merged.set(key, { ...album, key })
  }
  return [...merged.values()]
}
