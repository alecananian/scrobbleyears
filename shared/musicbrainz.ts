import { cleanTitle, normalize } from './albums.ts'

export interface AlbumRef {
  key: string
  artist: string
  title: string
}

interface ReleaseGroup {
  title: string
  'first-release-date'?: string
  'primary-type'?: string
  'secondary-types'?: string[]
  'artist-credit'?: { name: string; artist: { name: string } }[]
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
          !g['secondary-types']?.includes('Compilation') &&
          g['artist-credit']?.some((c) => normalize(c.name) === artist || normalize(c.artist.name) === artist),
      )
      .map((g) => ({ year: Number(g['first-release-date']?.slice(0, 4)), rank: versionRank(g) }))
      .filter(({ year }) => year >= 1900 && year <= thisYear)
      .sort((a, b) => a.rank - b.rank || a.year - b.year)
    years.set(album.key, candidates[0]?.year ?? null)
  }
  return years
}
