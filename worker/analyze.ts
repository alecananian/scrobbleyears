import artistEras from '../data/artist-eras.json'
import heydayData from '../data/heydays.json'
import typicalData from '../data/typical.json'
import { type DatedAlbum, isThin, listeningAge, toShares, type YearShares } from '../shared/age.ts'
import { albumKey, cleanTitle, datable, isCompilation, isHoliday, type KeyedAlbum } from '../shared/albums.ts'
import type { Done, FriendsResponse, LoadingAlbum, Reading, SharedDone, Working, YearAge, YearResponse } from '../shared/api.ts'
import { byArtist, countLateAlbumsAsEra, type EraTable, type Heyday } from '../shared/eras.ts'
import { type AlbumRef, BATCH_SIZE } from '../shared/musicbrainz.ts'
import { calendarYear, type Range, thisYear } from '../shared/ranges.ts'
import { type TypicalData, typicalMix } from '../shared/typical.ts'
import type { Env } from './env.ts'
import { Lastfm } from './lastfm.ts'
import { readYears } from './years.ts'

/** Enough covers to fill the background, which uses four. */
const TOP_COVERS = 4
const USER_ALBUMS = 200
/** Share of a year's plays we need dates for before putting it on the all-time chart. */
const MIN_YEAR_COVERAGE = 0.5
const ERA_ALBUMS = 8
const SHARED_ALBUMS = 4
/** How long one request spends on lookups before reporting progress. */
const LOOKUP_BUDGET_MS = 6_000

const ERAS: EraTable = artistEras
const HEYDAYS: Record<string, Heyday> = heydayData
const TYPICAL = typicalData as TypicalData

type Years = Map<string, number | null>

const plays = (albums: { plays: number }[]) => albums.reduce((sum, a) => sum + a.plays, 0)

/** Looks up missing years until the time budget runs out. Returns true once none are missing. */
async function lookUpMissing(env: Env, albums: KeyedAlbum[], years: Years, deadline: number): Promise<boolean> {
  const missing = new Map<string, AlbumRef>()
  for (const { key, artist, title } of albums) if (!years.has(key)) missing.set(key, { key, artist, title })
  const todo = [...missing.values()]
  const queue = env.MUSICBRAINZ_QUEUE.getByName('global')
  let next = 0
  while (next < todo.length && Date.now() < deadline) {
    if (!(await queue.resolve(todo.slice(next, next + BATCH_SIZE)))) break
    next += BATCH_SIZE
  }
  if (next) for (const [key, year] of await readYears(env.DB, todo.map((a) => a.key))) years.set(key, year)
  return todo.every((a) => years.has(a.key))
}

const withYears = (albums: KeyedAlbum[], years: Years, asOf: number): DatedAlbum[] =>
  albums.flatMap(({ key, artist, title, plays }) => {
    const year = years.get(key)
    return year && year <= asOf ? [{ artist, title, plays, year }] : []
  })

const toEra = (album: DatedAlbum) => countLateAlbumsAsEra(album, ERAS)

function read(albums: DatedAlbum[], typical: YearShares, asOf: number): Omit<Reading, 'eraAlbums'> & { inEra: DatedAlbum[] } {
  const result = listeningAge(albums, typical, asOf)
  const inEra = albums
    .filter((a) => result && a.year >= result.era.start && a.year <= result.era.end)
    .sort((a, b) => b.plays - a.plays)
  return { result, mine: toShares(albums), typical, inEra, eraPlays: plays(inEra) }
}

/** The comparison gets the same treatment as the listener, or it wouldn't be a fair one. */
function readBothWays(albums: DatedAlbum[], range: Range, asOf: number) {
  const mix = typicalMix(TYPICAL, range, asOf)
  return {
    listeners: mix.listeners,
    byRelease: read(albums, mix.byRelease, asOf),
    withEras: read(albums.map(toEra), mix.withEras, asOf),
  }
}

const loading = (albums: KeyedAlbum[], years: Years, art: Record<string, string>): LoadingAlbum[] =>
  albums
    // Albums we looked for and couldn't date have nothing to show.
    .filter((a) => years.get(a.key) !== null)
    .map(({ key, artist, title }) => ({ artist, title, image: art[key], year: years.get(key) ?? undefined }))

export interface Options {
  /** Return what's already known straight away, so the page has something to show. */
  first: boolean
  /** Stop looking things up and settle for the albums dated so far. */
  partial: boolean
}

export async function analyze(
  env: Env & { LASTFM_API_KEY: string },
  user: string,
  range: Range,
  options: Options,
): Promise<Working | Done> {
  const lastfm = new Lastfm(env.LASTFM_API_KEY, env.DB)
  try {
    return await run(env, lastfm, user, range, options)
  } finally {
    await lastfm.flush()
  }
}

/** Just the age for one calendar year, worked out exactly as the full report does, without artwork. */
export async function analyzeYear(
  env: Env & { LASTFM_API_KEY: string },
  user: string,
  year: number,
  partial: boolean,
): Promise<YearResponse> {
  const deadline = Date.now() + LOOKUP_BUDGET_MS
  const lastfm = new Lastfm(env.LASTFM_API_KEY, env.DB)
  try {
    const range: Range = `${year}`
    const played = await lastfm.albums(user, range, USER_ALBUMS)
    const mine = datable(played)
    const years = await readYears(env.DB, mine.map((a) => a.key))
    if (!partial && !(await lookUpMissing(env, mine, years, deadline)))
      return { status: 'working', dated: mine.filter((a) => years.has(a.key)).length, total: mine.length }

    const dated = withYears(mine, years, year)
    const enough = plays(dated) >= plays(mine) * MIN_YEAR_COVERAGE
    const { byRelease, withEras } = readBothWays(dated, range, year)
    const age = ({ result, eraPlays }: ReturnType<typeof read>): YearAge | null =>
      enough && result && !isThin(eraPlays) ? { age: result.age, start: result.era.start, end: result.era.end } : null
    return { status: 'done', year, withEras: age(withEras), byRelease: age(byRelease) }
  } finally {
    await lastfm.flush()
  }
}

/** Albums both people play. Ranked by whoever plays it less, so one person's obsession doesn't count for two. */
export async function sharedAlbums(
  env: Env & { LASTFM_API_KEY: string },
  users: [string, string],
  range: Range,
): Promise<SharedDone> {
  const lastfm = new Lastfm(env.LASTFM_API_KEY, env.DB)
  try {
    const [first, second, ...art] = await Promise.all([
      lastfm.albums(users[0], range, USER_ALBUMS),
      lastfm.albums(users[1], range, USER_ALBUMS),
      lastfm.chartArt(users[0], range),
      lastfm.chartArt(users[1], range),
    ])
    const theirs = new Map(datable(second).map((a) => [a.key, a.plays]))
    const shared = datable(first)
      .flatMap((a) => {
        const plays = theirs.get(a.key)
        return plays ? [{ ...a, plays: [a.plays, plays] as [number, number] }] : []
      })
      .sort((a, b) => Math.min(...b.plays) - Math.min(...a.plays) || b.plays[0] + b.plays[1] - a.plays[0] - a.plays[1])
    const top = shared.slice(0, SHARED_ALBUMS)
    const known = { ...art[1], ...art[0] }
    const covers = { ...known, ...(await lastfm.albumArt(top.filter((a) => !known[a.key]))) }
    return {
      status: 'done',
      count: shared.length,
      albums: top.map(({ key, artist, title, plays }) => ({ artist, title: cleanTitle(title), image: covers[key], plays })),
    }
  } finally {
    await lastfm.flush()
  }
}

async function run(
  env: Env,
  lastfm: Lastfm,
  user: string,
  range: Range,
  { first, partial }: Options,
): Promise<Working | Done> {
  const deadline = Date.now() + LOOKUP_BUDGET_MS
  const [played, art] = await Promise.all([lastfm.albums(user, range, USER_ALBUMS), lastfm.chartArt(user, range)])
  const mine = datable(played)
  const years = await readYears(env.DB, mine.map((a) => a.key))

  const ready = first ? mine.every((a) => years.has(a.key)) : partial || (await lookUpMissing(env, mine, years, deadline))
  if (!ready)
    return {
      status: 'working',
      dated: mine.filter((a) => years.has(a.key)).length,
      total: mine.length,
      albums: loading(mine, years, art),
    }

  const asOf = calendarYear(range) ?? thisYear()
  const myDated = withYears(mine, years, asOf)

  const releaseYears = new Map(myDated.map((a) => [albumKey(a.artist, a.title), a.year]))
  const { listeners, byRelease, withEras } = readBothWays(myDated, range, asOf)

  const listed = [...byRelease.inEra.slice(0, ERA_ALBUMS), ...withEras.inEra.slice(0, ERA_ALBUMS)]
  // Covers for the listed albums, and for the album that leads each heyday.
  const heydayOf = (a: DatedAlbum) =>
    releaseYears.get(albumKey(a.artist, a.title)) === a.year ? undefined : byArtist(HEYDAYS, a.artist)
  const wanted = listed.flatMap((a) => {
    const heyday = heydayOf(a)
    return [a, ...(heyday ? [{ artist: a.artist, title: heyday.topTitle }] : [])]
  })
  const coverless = new Map(
    wanted.map(({ artist, title }) => [albumKey(artist, title), { artist, title }] as const).filter(([key]) => !art[key]),
  )
  const covers: Record<string, string> = {
    ...art,
    ...(await lastfm.albumArt([...coverless].map(([key, album]) => ({ key, ...album })))),
  }
  const finish = ({ inEra, ...reading }: ReturnType<typeof read>): Reading => ({
    ...reading,
    eraAlbums: inEra.slice(0, ERA_ALBUMS).map((a) => {
      const key = albumKey(a.artist, a.title)
      const released = releaseYears.get(key)
      const heyday = heydayOf(a)
      return {
        ...a,
        image: covers[key],
        released: released === a.year ? undefined : released,
        heyday: heyday && { ...heyday, image: covers[albumKey(a.artist, heyday.topTitle)] },
      }
    }),
  })

  return {
    status: 'done',
    user,
    range,
    asOf,
    listeners,
    since: range === 'all' ? await lastfm.since(user) : undefined,
    topCovers: [...new Set(played.flatMap((a) => art[albumKey(a.artist, a.title)] ?? []))].slice(0, TOP_COVERS),
    coverage: {
      albums: played.length,
      dated: myDated.length,
      playShare: played.length ? plays(myDated) / plays(played) : 0,
      holiday: played.filter(isHoliday).length,
      compilations: played.filter((a) => !isHoliday(a) && isCompilation(a)).length,
    },
    moved: myDated
      .map((a) => ({ ...a, countedAs: toEra(a).year }))
      .filter((a) => a.countedAs !== a.year)
      .sort((a, b) => b.plays - a.plays)
      .map(({ artist, title, year, countedAs }) => ({ artist, title, released: year, countedAs })),
    withEras: finish(withEras),
    byRelease: finish(byRelease),
  }
}

/** The people someone might want to compare with. */
export async function friendsOf(env: Env & { LASTFM_API_KEY: string }, user: string): Promise<FriendsResponse> {
  const lastfm = new Lastfm(env.LASTFM_API_KEY, env.DB)
  try {
    return { status: 'done', friends: await lastfm.friends(user) }
  } finally {
    await lastfm.flush()
  }
}
