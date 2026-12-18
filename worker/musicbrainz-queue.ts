import { DurableObject } from 'cloudflare:workers'
import { type AlbumRef, matchYears, searchUrl } from '../shared/musicbrainz.ts'
import type { Env } from './env.ts'
import { readYears, writeYears } from './years.ts'

/** MusicBrainz allows one request per second per app. */
const SPACING_MS = 1100
/** MusicBrainz often sheds load with a 503, so a few patient retries usually get through. */
const MAX_ATTEMPTS = 5
const MAX_WAITING = 20

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * The single place that talks to MusicBrainz. Every visitor shares one instance,
 * so the rate limit holds no matter how many people are using the app.
 */
export class MusicBrainzQueue extends DurableObject<Env> {
  private tail: Promise<unknown> = Promise.resolve()
  private waiting = 0
  private nextAt = 0

  /** Looks up one batch and saves the answers. Returns false if MusicBrainz was too busy. */
  async resolve(albums: AlbumRef[]): Promise<boolean> {
    if (this.waiting >= MAX_WAITING) return false
    this.waiting++
    const run = this.tail.then(() => this.lookUp(albums))
    this.tail = run.catch(() => {})
    try {
      return await run
    } finally {
      this.waiting--
    }
  }

  private async lookUp(albums: AlbumRef[]): Promise<boolean> {
    // Another visitor may have resolved some of these while we were in line.
    const known = await readYears(this.env.DB, albums.map((a) => a.key))
    const missing = albums.filter((a) => !known.has(a.key))
    if (!missing.length) return true

    const contact = this.env.APP_CONTACT ? ` ( ${this.env.APP_CONTACT} )` : ''
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      await sleep(Math.max(0, this.nextAt - Date.now()))
      this.nextAt = Date.now() + SPACING_MS
      try {
        const response = await fetch(searchUrl(missing), {
          headers: { 'User-Agent': `ScrobbleYears/0.1.0${contact}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        })
        if (response.ok) {
          await writeYears(this.env.DB, matchYears(missing, await response.json()))
          return true
        }
        await response.body?.cancel()
        console.warn('MusicBrainz responded', response.status)
        if (response.status !== 503 && response.status !== 429) return false
        const retryAfter = Number(response.headers.get('retry-after'))
        if (retryAfter > 0) this.nextAt = Math.max(this.nextAt, Date.now() + Math.min(retryAfter, 10) * 1000 + 100)
      } catch (error) {
        console.warn('MusicBrainz request failed', error)
      }
    }
    return false
  }
}
