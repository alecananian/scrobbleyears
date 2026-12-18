/**
 * Dates the best-known albums of Last.fm's most popular artists, and writes:
 *   data/artist-eras.json  artists who were clearly biggest in one stretch of years
 *   data/heydays.json      why, for the report to explain
 *   data/seed.sql          every release year we know, to preload into D1
 *
 * Takes a couple of hours because MusicBrainz allows one request per second and is often
 * busy. Progress is saved, so it can be stopped and run again.
 */
import { writeFileSync } from 'node:fs'
import { albumKey, cleanTitle, isCompilation, isHoliday, normalize } from '../shared/albums.ts'
import { type ArtistEra, artistEra, type Heyday } from '../shared/eras.ts'
import { dateAlbums, lastfm, loadCache, loadYears, saveCache } from './lib.ts'

const ARTISTS = Number(process.argv[2] ?? 3000)
const ALBUMS_PER_ARTIST = 5
/**
 * Artists who seem to have a heyday get a closer look at more albums. Otherwise someone still
 * popular, like Beyoncé, can look past their peak because newer albums don't make the top five.
 */
const ALBUMS_TO_CONFIRM = 8
const CACHE = 'data/.artists-cache.json'

type Album = { artist: string; title: string; plays: number }
/** read is how many albums we asked for per artist, since some have fewer. */
const cache = loadCache<{ artists: string[]; albums: Record<string, Album[]>; read: Record<string, number> }>(CACHE, {
  artists: [],
  albums: {},
  read: {},
})

if (cache.artists.length < ARTISTS) {
  const chart: string[] = []
  for (let page = 1; chart.length < ARTISTS; page++) {
    const body = await lastfm('chart.getTopArtists', { limit: '1000', page: String(page) })
    if (!body?.artists?.artist?.length) break
    chart.push(...body.artists.artist.map((a: any) => a.name))
  }
  if (!chart.length) throw new Error('Could not load the global artist chart')
  cache.artists = [...new Set(chart)]
}
const artists = cache.artists.slice(0, ARTISTS)

const years = loadYears()

/** Reads the top albums of each artist that doesn't have enough yet, then dates them. */
async function loadAlbums(names: string[], count: number): Promise<void> {
  const missing = names.filter((name) => (cache.read[name] ?? 0) < count)
  for (const [i, name] of missing.entries()) {
    const body = await lastfm('artist.getTopAlbums', { artist: name, limit: '30' })
    if (body) {
      cache.albums[name] = [body.topalbums?.album ?? []]
        .flat()
        .map((a: any) => ({ artist: name, title: a.name, plays: Number(a.playcount) }))
        .filter((a: Album) => a.title && a.title !== '(null)' && a.plays > 0 && !isHoliday(a) && !isCompilation(a))
        .slice(0, count)
      cache.read[name] = count
    }
    if (i % 100 === 0) {
      saveCache(CACHE, cache)
      console.log(`${i}/${missing.length} artists read`)
    }
  }
  saveCache(CACHE, cache)
  await dateAlbums(
    names.flatMap((name) => (cache.albums[name] ?? []).map((a) => ({ key: albumKey(a.artist, a.title), ...a }))),
    years,
  )
}

function eraOf(name: string): ArtistEra | null {
  const albums = new Map<string, { title: string; year: number | null; plays: number }>()
  for (const a of cache.albums[name] ?? []) {
    const key = albumKey(a.artist, a.title)
    const seen = albums.get(key)
    if (seen) seen.plays += a.plays
    else albums.set(key, { title: cleanTitle(a.title), year: years[key] ?? null, plays: a.plays })
  }
  return artistEra([...albums.values()], new Date().getUTCFullYear())
}

await loadAlbums(artists, ALBUMS_PER_ARTIST)
const likely = artists.filter(eraOf)
console.log(`${likely.length} artists may have a heyday, checking more of their albums`)
await loadAlbums(likely, ALBUMS_TO_CONFIRM)

const eras: Record<string, [middle: number, lateFrom: number]> = {}
const heydays: Record<string, Heyday> = {}
for (const name of likely) {
  const era = eraOf(name)
  if (!era) continue
  eras[normalize(name)] ??= [era.middle, era.lateFrom]
  heydays[normalize(name)] ??= era.heyday
}
writeFileSync('data/artist-eras.json', `${JSON.stringify(eras).replaceAll('],"', '],\n"')}\n`)
writeFileSync('data/heydays.json', `${JSON.stringify(heydays).replaceAll('},"', '},\n"')}\n`)

const sql = (text: string) => `'${text.replaceAll("'", "''")}'`
const rows = Object.entries(years).filter(([, year]) => year !== null)
const statements = []
for (let i = 0; i < rows.length; i += 200)
  statements.push(
    `INSERT OR REPLACE INTO album_years (key, year, checked_at) VALUES\n${rows
      .slice(i, i + 200)
      .map(([key, year]) => `(${sql(key)},${year},${Date.now()})`)
      .join(',\n')};`,
  )
writeFileSync('data/seed.sql', `${statements.join('\n')}\n`)
console.log(`Done: ${Object.keys(eras).length} of ${artists.length} artists have a clear heyday, ${rows.length} albums dated`)
