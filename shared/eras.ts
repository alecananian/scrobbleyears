import { normalize } from './albums.ts'

/**
 * Some artists were clearly biggest in one stretch of years. Playing their new album often
 * says more about that stretch than about new music, so late albums count towards it.
 * This is deliberately strict: when an artist's heyday isn't obvious, they have none.
 */
export interface ArtistEra {
  /** Middle of the artist's heyday, weighted by plays. */
  middle: number
  /** Albums released in this year or later count towards the middle instead. */
  lateFrom: number
  heyday: Heyday
}

/** Why an artist's heyday is what it is, for people who want to know. */
export interface Heyday {
  from: number
  to: number
  /** Share of plays for the artist's top albums that fall in these years. */
  share: number
  /** The most played album from these years. */
  topTitle: string
  topYear: number
  topPlays: number
}

const MIN_ALBUMS = 3
/** Share of the artist's plays we need dates for before judging. */
const MIN_DATED = 0.7
/** The heyday is the stretch this many years long with the most plays. */
const HEYDAY_YEARS = 10
/** Share of the artist's plays it must hold to be obvious. */
const MIN_HEYDAY = 0.6
/** An album is late if it came out this long after the heyday's last album... */
const LATE_BY = 10
/** ...and at least this share of plays is for albums that much older than it. */
const MIN_OLDER = 0.75

export function artistEra(albums: { title: string; year: number | null; plays: number }[], thisYear: number): ArtistEra | null {
  const dated = albums.flatMap((a) => (a.year ? [{ title: a.title, year: a.year, plays: a.plays }] : [])).sort((a, b) => a.year - b.year)
  const sum = (list: { plays: number }[]) => list.reduce((total, a) => total + a.plays, 0)
  const total = sum(dated)
  if (dated.length < MIN_ALBUMS || total < sum(albums) * MIN_DATED) return null

  const stretches = dated.map(({ year }) => dated.filter((a) => a.year >= year && a.year <= year + HEYDAY_YEARS))
  const heyday = stretches.reduce((best, s) => (sum(s) > sum(best) ? s : best))
  const heydayPlays = sum(heyday)
  if (heydayPlays < total * MIN_HEYDAY) return null

  let running = 0
  const middle = heyday.find((a) => (running += a.plays) >= heydayPlays / 2)!.year
  const top = heyday.reduce((best, a) => (a.plays > best.plays ? a : best))
  const why: Heyday = {
    from: heyday[0]!.year,
    to: heyday.at(-1)!.year,
    share: Number((heydayPlays / total).toFixed(3)),
    topTitle: top.title,
    topYear: top.year,
    topPlays: top.plays,
  }
  for (let year = heyday.at(-1)!.year + LATE_BY; year <= thisYear; year++)
    if (sum(dated.filter((a) => a.year <= year - LATE_BY)) >= total * MIN_OLDER) return { middle, lateFrom: year, heyday: why }
  return null
}

/** [middle, lateFrom] by normalized artist name, as stored in data/artist-eras.json. */
export type EraTable = Record<string, number[]>

/** Dates a late-career album to its artist's heyday, and leaves every other album alone. */
export function countLateAlbumsAsEra<T extends { artist: string; year: number }>(album: T, eras: EraTable): T {
  const name = normalize(album.artist)
  const [middle, lateFrom] = Object.hasOwn(eras, name) ? eras[name]! : []
  return middle && lateFrom && album.year >= lateFrom ? { ...album, year: middle } : album
}

/** Looks up an artist by name in data keyed by normalized name. */
export function byArtist<T>(table: Record<string, T>, artist: string): T | undefined {
  const name = normalize(artist)
  return Object.hasOwn(table, name) ? table[name] : undefined
}
