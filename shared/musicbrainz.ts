import { cleanTitle, normalize } from './albums.ts'

export interface AlbumRef {
  key: string
  artist: string
  title: string
}

export interface ReleaseGroup {
  title: string
  'first-release-date'?: string
  'primary-type'?: string
  'secondary-types'?: string[]
  'artist-credit'?: { name: string; joinphrase?: string; artist: { name: string } }[]
}

export const BATCH_SIZE = 15

const quote = (text: string) => `"${text.replace(/([\\"])/g, '\\$1')}"`

export function searchUrl(albums: AlbumRef[]): string {
  const query = albums
    .map((a) => `(releasegroup:${quote(cleanTitle(a.title))} AND artist:${quote(a.artist)})`)
    .join(' OR ')
  return `https://musicbrainz.org/ws/2/release-group?fmt=json&limit=100&query=${encodeURIComponent(query)}`
}

/** Versions that can share a title with the album people actually mean. */
const OTHER_VERSIONS = new Set(['Demo', 'Live', 'Interview', 'DJ-mix', 'Remix'])

/** Lower is better. Deftones' 1992 demo shouldn't stand in for their 2003 album of the same name. */
function versionRank(group: ReleaseGroup): number {
  if (group['secondary-types']?.some((t) => OTHER_VERSIONS.has(t))) return 2
  return group['primary-type'] === 'Album' ? 0 : 1
}

/**
 * A release group's year and how good a stand-in it is (lower is better), or null if it
 * shouldn't be used at all. Shared with scripts/build-release-years.ts, so both agree.
 */
export function candidate(group: ReleaseGroup, thisYear: number): { year: number; rank: number } | null {
  if (group['secondary-types']?.includes('Compilation')) return null
  const year = Number(group['first-release-date']?.slice(0, 4))
  return year >= 1900 && year <= thisYear ? { year, rank: versionRank(group) } : null
}

/** Picks the earliest release of the best-matching version, or null if there isn't one. */
export function matchYears(albums: AlbumRef[], body: unknown): Map<string, number | null> {
  const groups = (body as { 'release-groups'?: ReleaseGroup[] })['release-groups'] ?? []
  const thisYear = new Date().getUTCFullYear()
  const years = new Map<string, number | null>()
  for (const album of albums) {
    const title = normalize(cleanTitle(album.title))
    const artist = normalize(album.artist)
    const candidates = groups
      .filter(
        (g) =>
          normalize(cleanTitle(g.title)) === title &&
          g['artist-credit']?.some((c) => normalize(c.name) === artist || normalize(c.artist.name) === artist),
      )
      .flatMap((g) => candidate(g, thisYear) ?? [])
      .sort((a, b) => a.rank - b.rank || a.year - b.year)
    years.set(album.key, candidates[0]?.year ?? null)
  }
  return years
}
