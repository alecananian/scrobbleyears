import { albumKey, type PlayedAlbum } from '../shared/albums.ts'
import type { Friend } from '../shared/api.ts'
import { calendarYear, type Range, ROLLING_DAYS, thisYear } from '../shared/ranges.ts'

const DAY = 24 * 60 * 60
const CACHE_SECONDS = 6 * 60 * 60
const ART_CACHE_SECONDS = 30 * DAY
/** Finished years hardly change. */
const PAST_CACHE_SECONDS = 30 * DAY
const isPast = (range: Range) => (calendarYear(range) ?? Infinity) < thisYear()
/** Last.fm's grey star, served when an album has no cover. */
const PLACEHOLDER = '2a96cbd8b46e442fc41c2b86b821562f'

export class LastfmError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message)
  }
}
export const NOT_FOUND = 6
export const PRIVATE = 17

interface RawAlbum {
  name: string
  playcount: string
  artist: { name?: string; '#text'?: string }
  image?: Image[]
}
interface RawFriend {
  name: string
  realname?: string
  image?: Image[]
}
interface Image {
  size: string
  '#text': string
}

const coverUrl = (images: Image[] | undefined): string | undefined => {
  const url = images?.find((i) => i.size === 'large')?.['#text']
  return url && !url.includes(PLACEHOLDER) ? url : undefined
}

const asList = <T>(value: T | T[] | undefined): T[] => (value === undefined ? [] : Array.isArray(value) ? value : [value])

/** D1 allows 100 bound values per statement, and each saved row uses three. */
const ROWS_PER_INSERT = 30

const coverKey = (key: string) => `cover:${key}`

export class Lastfm {
  /** Rows read ahead of time. A null means we checked and it isn't saved. */
  private readonly ahead = new Map<string, string | null>()
  private unsaved: { key: string; body: string; expires: number }[] = []

  constructor(
    private readonly apiKey: string,
    private readonly db: D1Database,
  ) {}

  /** Loads several saved rows in one query instead of one each. */
  private async readAhead(keys: string[]): Promise<void> {
    if (!keys.length) return
    const { results } = await this.db
      .prepare(`SELECT key, body FROM lastfm_cache WHERE key IN (${keys.map(() => '?').join(',')}) AND expires_at > ?`)
      .bind(...keys, Math.floor(Date.now() / 1000))
      .all<{ key: string; body: string }>()
    for (const key of keys) this.ahead.set(key, null)
    for (const row of results) this.ahead.set(row.key, row.body)
  }

  /** Saves everything fetched during this request, and clears out expired rows. */
  async flush(): Promise<void> {
    const rows = this.unsaved
    this.unsaved = []
    if (!rows.length) return
    const statements = [this.db.prepare('DELETE FROM lastfm_cache WHERE expires_at < ?').bind(Math.floor(Date.now() / 1000))]
    for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
      const part = rows.slice(i, i + ROWS_PER_INSERT)
      statements.push(
        this.db
          .prepare(`INSERT OR REPLACE INTO lastfm_cache (key, body, expires_at) VALUES ${part.map(() => '(?, ?, ?)').join(',')}`)
          .bind(...part.flatMap((r) => [r.key, r.body, r.expires])),
      )
    }
    await this.db.batch(statements)
  }

  /** Albums the user played in the range, most played first. */
  async albums(user: string, range: Range, limit: number): Promise<PlayedAlbum[]> {
    return this.cached(`albums:${range}:${limit}:${user.toLowerCase()}`, async () => {
      const body =
        range === 'all'
          ? await this.call('user.getTopAlbums', { user, period: 'overall', limit })
          : await this.call('user.getWeeklyAlbumChart', { user, limit, ...window(range) })
      const chart = (body.topalbums ?? body.weeklyalbumchart) as { album?: RawAlbum | RawAlbum[] } | undefined
      return asList(chart?.album)
        .map((a) => ({ artist: a.artist.name ?? a.artist['#text'] ?? '', title: a.name, plays: Number(a.playcount) }))
        .filter((a) => a.artist && a.title && a.plays > 0)
        .slice(0, limit)
    }, isPast(range) ? PAST_CACHE_SECONDS : CACHE_SECONDS)
  }

  /** Someone's Last.fm friends, in the order Last.fm lists them. No friends is an empty list, not an error. */
  async friends(user: string): Promise<Friend[]> {
    return this.cached(`friends:${user.toLowerCase()}`, async () => {
      let body: Record<string, unknown>
      try {
        body = await this.call('user.getFriends', { user, limit: 200 })
      } catch (error) {
        // Last.fm answers "no such page" for someone with no friends, so check the person exists.
        if (error instanceof LastfmError && error.code === NOT_FOUND) {
          await this.since(user)
          return []
        }
        throw error
      }
      const list = asList((body.friends as { user?: RawFriend | RawFriend[] } | undefined)?.user)
      return list
        .filter((f) => f.name)
        .map((f) => {
          const image = f.image?.find((i) => i.size === 'medium')?.['#text']
          return { name: f.name, ...(f.realname ? { realname: f.realname } : {}), ...(image ? { image } : {}) }
        })
    })
  }

  /** The year someone joined Last.fm. */
  async since(user: string): Promise<number> {
    return this.cached(
      `since:${user.toLowerCase()}`,
      async () => {
        const body = await this.call('user.getInfo', { user })
        const joined = Number((body.user as { registered?: { unixtime?: string } } | undefined)?.registered?.unixtime)
        return joined ? new Date(joined * 1000).getUTCFullYear() : thisYear()
      },
      PAST_CACHE_SECONDS,
    )
  }

  /**
   * Cover art by album key. Date-ranged charts don't include images, so this reads the
   * closest rolling chart that does. Art is decoration: if Last.fm fails, we go without.
   */
  async chartArt(user: string, range: Range): Promise<Record<string, string>> {
    const year = calendarYear(range)
    const period = year
      ? year === thisYear() ? '12month' : 'overall'
      : { week: '7day', month: '1month', quarter: '3month', half: '6month', year: '12month', all: 'overall' }[range as string]!
    try {
      return await this.cached(`art:${period}:${user.toLowerCase()}`, async () => {
        const body = await this.call('user.getTopAlbums', { user, period, limit: 200 })
        const chart = body.topalbums as { album?: RawAlbum | RawAlbum[] } | undefined
        const art: Record<string, string> = {}
        for (const a of asList(chart?.album)) {
          const url = coverUrl(a.image)
          if (url) art[albumKey(a.artist.name ?? '', a.name)] = url
        }
        return art
      })
    } catch {
      return {}
    }
  }

  /** Looks up covers one album at a time, for the few that chartArt misses. */
  async albumArt(albums: { key: string; artist: string; title: string }[]): Promise<Record<string, string>> {
    await this.readAhead(albums.map((a) => coverKey(a.key)))
    const found = await Promise.all(
      albums.map(async ({ key, artist, title }) => {
        try {
          const url = await this.cached(
            coverKey(key),
            async () => {
              const body = await this.call('album.getInfo', { artist, album: title, autocorrect: 1 })
              return coverUrl((body.album as { image?: Image[] } | undefined)?.image) ?? ''
            },
            ART_CACHE_SECONDS,
          )
          return [key, url] as const
        } catch {
          return [key, ''] as const
        }
      }),
    )
    return Object.fromEntries(found.filter(([, url]) => url))
  }

  private async cached<T>(key: string, load: () => Promise<T>, seconds = CACHE_SECONDS): Promise<T> {
    if (!this.ahead.has(key)) await this.readAhead([key])
    const saved = this.ahead.get(key)
    if (saved) return JSON.parse(saved) as T
    const value = await load()
    const body = JSON.stringify(value)
    this.ahead.set(key, body)
    this.unsaved.push({ key, body, expires: Math.floor(Date.now() / 1000) + seconds })
    return value
  }

  private async call(method: string, params: Record<string, string | number>): Promise<Record<string, unknown>> {
    const url = new URL('https://ws.audioscrobbler.com/2.0/')
    for (const [k, v] of Object.entries({ ...params, method, format: 'json', api_key: this.apiKey }))
      url.searchParams.set(k, String(v))
    let last: LastfmError | undefined
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 400 * attempt))
      try {
        const response = await fetch(url, {
          headers: { 'User-Agent': 'ScrobbleYears/0.1.0' },
          signal: AbortSignal.timeout(15_000),
        })
        const body = (await response.json()) as Record<string, unknown>
        if (typeof body.error !== 'number') return body
        last = new LastfmError(body.error, String(body.message))
      } catch {
        last = new LastfmError(0, 'Last.fm did not respond')
      }
      // 8, 11 and 16 are Last.fm's temporary failures; 0 is our own "no usable response".
      if (![0, 8, 11, 16].includes(last.code)) break
    }
    throw last
  }
}

function window(range: Range): { from: number; to: number } {
  const now = Math.floor(Date.now() / 1000)
  const year = calendarYear(range)
  if (year) {
    const start = (y: number) => Date.UTC(y, 0, 1) / 1000
    return { from: start(year), to: Math.min(now, start(year + 1) - 1) }
  }
  return { from: now - ROLLING_DAYS[range]! * DAY, to: now }
}
