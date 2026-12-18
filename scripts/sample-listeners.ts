/**
 * Builds data/typical.json: the average release-year mix of a few hundred real listeners.
 * Run scripts/preload-artists.ts first, since it supplies artists' heydays.
 *
 *   node scripts/sample-listeners.ts --find   only choose listeners and read their charts
 *   node scripts/sample-listeners.ts          do everything
 *
 * Listeners come from a random walk through public friend lists. Plain walks keep landing
 * on people with many friends, so moves towards them are accepted less often
 * (Metropolis-Hastings). Usernames are deleted at the end: only the averages are kept.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { averageShares, type DatedAlbum, toShares, type YearShares } from '../shared/age.ts'
import { datable } from '../shared/albums.ts'
import { countLateAlbumsAsEra, type EraTable } from '../shared/eras.ts'
import { dateAlbums, lastfm, loadCache, loadYears, saveCache } from './lib.ts'

const LISTENERS = 300
const START = 'rj'
/** Steps to take before choosing anyone, so the starting point stops mattering. */
const WARM_UP = 40
const TOP_ALBUMS = 200
const ALBUMS_EACH = 25
const MIN_ALBUMS = 20
const MIN_DATED = 8
const CACHE = 'data/.listeners-cache.json'

const thisYear = new Date().getUTCFullYear()
const periods = [String(thisYear), String(thisYear - 1), 'all']
type Album = { artist: string; title: string; plays: number; key: string }
interface Person {
  friends: string[]
  total: number
}
const cache = loadCache<{ people: Record<string, Person>; charts: Record<string, Record<string, Album[]>>; steps: number; at: string }>(
  CACHE,
  { people: {}, charts: {}, steps: 0, at: START },
)

async function person(name: string): Promise<Person> {
  if (!cache.people[name]) {
    const body = await lastfm('user.getFriends', { user: name, limit: '200' })
    const friends = [body?.friends?.user ?? []].flat().map((f: any) => f.name.toLowerCase())
    cache.people[name] = { friends, total: Math.max(friends.length, Number(body?.friends?.['@attr']?.total ?? 0)) }
  }
  return cache.people[name]
}
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!
const shuffled = <T>(list: T[]): T[] =>
  list.map((value) => ({ value, order: Math.random() })).sort((a, b) => a.order - b.order).map(({ value }) => value)

async function chart(user: string, period: string): Promise<Album[]> {
  const body =
    period === 'all'
      ? await lastfm('user.getTopAlbums', { user, period: 'overall', limit: String(TOP_ALBUMS) })
      : await lastfm('user.getWeeklyAlbumChart', {
          user,
          limit: String(TOP_ALBUMS),
          from: String(Date.UTC(Number(period), 0, 1) / 1000),
          to: String(Math.min(Math.floor(Date.now() / 1000), Date.UTC(Number(period) + 1, 0, 1) / 1000 - 1)),
        })
  const albums = datable(
    [(body?.topalbums ?? body?.weeklyalbumchart)?.album ?? []]
      .flat()
      .map((a: any) => ({ artist: a.artist.name ?? a.artist['#text'], title: a.name, plays: Number(a.playcount) }))
      .filter((a: any) => a.artist && a.title && a.plays > 0),
  )
  // A random handful stands in for the whole chart, which keeps MusicBrainz lookups manageable.
  return albums.length < MIN_ALBUMS ? [] : shuffled(albums).slice(0, ALBUMS_EACH)
}

const chosen = () => Object.values(cache.charts).filter((c) => c[periods[0]!]?.length).length
while (chosen() < LISTENERS && cache.steps < 20_000) {
  const here = await person(cache.at)
  if (!here.friends.length) {
    cache.at = START
    continue
  }
  const candidate = pick(here.friends)
  const there = await person(candidate)
  cache.steps++
  if (!there.friends.length || Math.random() > here.total / there.total) continue
  cache.at = candidate
  if (cache.steps < WARM_UP || cache.charts[candidate]) continue
  const first = await chart(candidate, periods[0]!)
  cache.charts[candidate] = { [periods[0]!]: first }
  if (first.length) for (const period of periods.slice(1)) cache.charts[candidate][period] = await chart(candidate, period)
  saveCache(CACHE, cache)
  if (chosen() % 20 === 0 && first.length) console.log(`${chosen()} listeners from ${Object.keys(cache.charts).length} tried, ${cache.steps} steps`)
}
const charts = Object.values(cache.charts)
const everything = charts.flatMap((c) => Object.values(c).flat())
console.log(`${chosen()} listeners, ${new Set(everything.map((a) => a.key)).size} different albums`)

if (!process.argv.includes('--find')) {
  const years = loadYears()
  await dateAlbums(everything, years)
  const eras: EraTable = JSON.parse(readFileSync('data/artist-eras.json', 'utf8'))
  const round = (shares: YearShares) =>
    Object.fromEntries(Object.entries(shares).map(([y, s]) => [y, Number(s.toFixed(5))]).filter(([, s]) => s))
  const mixes = Object.fromEntries(
    periods.map((period) => {
      const last = period === 'all' ? thisYear : Number(period)
      const people = charts
        .map((c) =>
          (c[period] ?? []).flatMap((a): DatedAlbum[] => {
            const year = years[a.key]
            return year && year <= last ? [{ artist: a.artist, title: a.title, plays: a.plays, year }] : []
          }),
        )
        .filter((albums) => albums.length >= MIN_DATED)
      return [
        period,
        {
          listeners: people.length,
          byRelease: round(averageShares(people.map(toShares))),
          withEras: round(averageShares(people.map((p) => toShares(p.map((a) => countLateAlbumsAsEra(a, eras)))))),
        },
      ]
    }),
  )
  writeFileSync('data/typical.json', `${JSON.stringify({ builtIn: thisYear, mixes }, null, 1)}\n`)
  rmSync(CACHE)
  console.log(`Done: ${Object.entries(mixes).map(([p, m]) => `${p} from ${m.listeners} listeners`).join(', ')}. Usernames deleted.`)
}
