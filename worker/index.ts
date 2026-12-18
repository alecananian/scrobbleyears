import { type Context, Hono } from 'hono'
import type { ApiResponse, Failure, FriendsResponse, SharedResponse, YearResponse } from '../shared/api.ts'
import { defaultRange, isRange, type Range } from '../shared/ranges.ts'
import { analyze, analyzeYear, friendsOf, sharedAlbums } from './analyze.ts'
import type { Env } from './env.ts'
import { LastfmError, NOT_FOUND, PRIVATE } from './lastfm.ts'

export { MusicBrainzQueue } from './musicbrainz-queue.ts'

const app = new Hono<{ Bindings: Env }>()

const failure = (code: Failure['code'], message: string): Failure => ({ status: 'error', code, message })

const USERNAME = /^[\w.-]{2,40}$/

/** Checks what every report needs, and turns anything that goes wrong into a message people can read. */
async function respond(
  c: Context<{ Bindings: Env }>,
  range: string,
  work: (env: Env & { LASTFM_API_KEY: string }, user: string, range: Range) => Promise<ApiResponse | YearResponse | SharedResponse | FriendsResponse>,
): Promise<Response> {
  const user = (c.req.query('user') ?? '').trim()
  if (!USERNAME.test(user)) return c.json(failure('bad_request', 'That doesn’t look like a Last.fm username.'), 400)
  if (!isRange(range)) return c.json(failure('bad_request', 'Unknown time range.'), 400)
  const { LASTFM_API_KEY } = c.env
  if (!LASTFM_API_KEY) return c.json(failure('setup', 'The server has no Last.fm API key. Set LASTFM_API_KEY.'), 500)
  try {
    return c.json(await work({ ...c.env, LASTFM_API_KEY }, user, range))
  } catch (error) {
    if (error instanceof LastfmError) {
      if (error.code === NOT_FOUND) return c.json(failure('not_found', `Last.fm has no user called “${user}”.`), 404)
      if (error.code === PRIVATE)
        return c.json(failure('private', `${user} keeps their listening private, so there’s nothing to read.`), 403)
      console.error('Last.fm error', error.code, error.message)
      return c.json(failure('unavailable', 'Last.fm isn’t responding properly. Try again in a minute.'), 502)
    }
    console.error(error)
    return c.json(failure('unavailable', 'Something went wrong on our side. Try again in a minute.'), 500)
  }
}

app.get('/api/listening-age', (c) =>
  respond(c, c.req.query('range') ?? defaultRange(), (env, user, range) =>
    analyze(env, user, range, { first: c.req.query('first') === '1', partial: c.req.query('partial') === '1' }),
  ),
)

app.get('/api/year', (c) => {
  const year = c.req.query('year') ?? ''
  return respond(c, /^\d{4}$/.test(year) ? year : '', (env, user) =>
    analyzeYear(env, user, Number(year), c.req.query('partial') === '1'),
  )
})

app.get('/api/shared', async (c) => {
  const other = (c.req.query('with') ?? '').trim()
  if (!USERNAME.test(other)) return c.json(failure('bad_request', 'That doesn’t look like a Last.fm username.'), 400)
  return respond(c, c.req.query('range') ?? defaultRange(), (env, user, range) => sharedAlbums(env, [user, other], range))
})

app.get('/api/friends', (c) => respond(c, defaultRange(), (env, user) => friendsOf(env, user)))

app.all('/api/*', (c) => c.json(failure('bad_request', 'Not found.'), 404))

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Env>
