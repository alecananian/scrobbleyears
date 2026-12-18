import type { AgeResult, DatedAlbum, YearShares } from './age.ts'
import type { Heyday } from './eras.ts'
import type { Range } from './ranges.ts'

export interface LoadingAlbum {
  artist: string
  title: string
  image?: string
  /** Missing until we've looked it up. */
  year?: number
}

export interface Working {
  status: 'working'
  dated: number
  total: number
  albums: LoadingAlbum[]
}

export type EraAlbum = DatedAlbum & {
  image?: string
  /** When the album came out, if it counts towards a different year. */
  released?: number
  /** Why it counts towards that year, with the cover of the heyday's most played album. */
  heyday?: Heyday & { image?: string }
}

/** A late-career album that counts towards its artist's main era. */
export interface MovedAlbum {
  artist: string
  title: string
  released: number
  countedAs: number
}

/** One way of reading the same listening. */
export interface Reading {
  result: AgeResult | null
  mine: YearShares
  typical: YearShares
  /** The most played albums from the winning span. */
  eraAlbums: EraAlbum[]
  /** Plays of every album in the winning span, not just the ones listed. */
  eraPlays: number
}

/** Everything about a report that doesn't depend on how albums are dated. */
interface ReportBase {
  user: string
  range: Range
  /** The year the age applies to: the chosen calendar year, or this year. */
  asOf: number
  /** How many people's listening makes up the typical mix. */
  listeners: number
  coverage: { albums: number; dated: number; playShare: number; holiday: number; compilations: number }
  /** Late-career albums, most played first. */
  moved: MovedAlbum[]
  /** For all-time reports, the first year this person could have scrobbled. */
  since?: number
  /**
   * Covers of the most played albums, for the background when there are no standout albums
   * to take it from. Missing from reports saved before it existed.
   */
  topCovers?: string[]
}

export interface Done extends ReportBase {
  status: 'done'
  /** Late-career albums count towards their artist's main era. */
  withEras: Reading
  /** Every album counts as the year it came out. */
  byRelease: Reading
}

/** A report with one reading chosen, ready to show. */
export type Report = ReportBase & Reading & { useEras: boolean }

export function chooseReading({ withEras, byRelease, status: _, ...base }: Done, useEras: boolean): Report {
  return { ...base, ...(useEras ? withEras : byRelease), useEras }
}

/** Someone's listening age in one past year. */
export interface YearAge {
  age: number
  start: number
  end: number
}

/** One point on the all-time chart. An age is null when that year has too little listening to judge. */
export interface YearDone {
  status: 'done'
  year: number
  withEras: YearAge | null
  byRelease: YearAge | null
}

export type YearResponse = YearDone | Pick<Working, 'status' | 'dated' | 'total'> | Failure

export interface SharedAlbum {
  artist: string
  title: string
  image?: string
  /** Plays by each person, in the order they were asked for. */
  plays: [number, number]
}

/** What two people both play, from the top albums of each. */
export interface SharedDone {
  status: 'done'
  count: number
  /** The ones that mean most to both, best first. */
  albums: SharedAlbum[]
}

export type SharedResponse = SharedDone | Failure

export interface Failure {
  status: 'error'
  code: 'not_found' | 'private' | 'bad_request' | 'unavailable' | 'setup'
  message: string
}

export type ApiResponse = Working | Done | Failure

/** Someone to suggest comparing with. */
export interface Friend {
  name: string
  realname?: string
  /** A small profile picture, when they have one. */
  image?: string
}

export interface FriendsResponse {
  status: 'done'
  friends: Friend[]
}
