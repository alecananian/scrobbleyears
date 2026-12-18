import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { type AlbumRef, BATCH_SIZE, matchYears, searchUrl } from '../shared/musicbrainz.ts'

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const apiKey =
  process.env.LASTFM_API_KEY ?? readFileSync('.env.local', 'utf8').match(/^LASTFM_API_KEY=["']?([^"'\r\n]+)/m)?.[1]?.trim()

/** Returns null when Last.fm has nothing to give, such as a private profile. */
export async function lastfm(method: string, params: Record<string, string>): Promise<any> {
  if (!apiKey) throw new Error('Set LASTFM_API_KEY in .env.local')
  const query = new URLSearchParams({ ...params, method, format: 'json', api_key: apiKey })
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(220 + attempt * 1000)
    try {
      const body: any = await (await fetch(`https://ws.audioscrobbler.com/2.0/?${query}`, { signal: AbortSignal.timeout(20_000) })).json()
      if (!body.error) return body
      if (![8, 11, 16, 29].includes(body.error)) return null
    } catch {
      // Try again.
    }
  }
  return null
}

export function loadCache<T>(path: string, empty: T): T {
  return existsSync(path) ? { ...empty, ...JSON.parse(readFileSync(path, 'utf8')) } : empty
}

/** Writes to one side first, so stopping halfway can't leave a broken file. */
export function saveCache(path: string, value: unknown): void {
  writeFileSync(`${path}.tmp`, JSON.stringify(value))
  renameSync(`${path}.tmp`, path)
}

/** Release years by album key. Shared by every script, and null when MusicBrainz has no match. */
export type Years = Record<string, number | null>
const YEARS = 'data/.years-cache.json'
export const loadYears = (): Years => loadCache<Years>(YEARS, {})

/** Looks up every missing year at MusicBrainz's pace, saving as it goes. */
export async function dateAlbums(albums: AlbumRef[], years: Years): Promise<void> {
  const todo = [...new Map(albums.filter((a) => !(a.key in years)).map((a) => [a.key, a])).values()]
  console.log(`${todo.length} albums to date`)
  let busy = 0
  for (let i = 0; i < todo.length; i += BATCH_SIZE) {
    const batch = todo.slice(i, i + BATCH_SIZE)
    for (let attempt = 0; attempt < 12; attempt++) {
      await sleep(1100 + Math.min(attempt, 4) * 400)
      const response = await fetch(searchUrl(batch), {
        headers: { 'User-Agent': 'ScrobbleYears/0.1.0' },
        signal: AbortSignal.timeout(20_000),
      }).catch(() => null)
      if (response?.ok) {
        const body = await response.json().catch(() => null)
        if (body) {
          for (const [key, year] of matchYears(batch, body)) years[key] = year
          break
        }
      }
      busy++
    }
    if ((i / BATCH_SIZE) % 20 === 0) {
      saveCache(YEARS, years)
      console.log(`${new Date().toTimeString().slice(0, 5)} ${Math.min(i + BATCH_SIZE, todo.length)}/${todo.length} (${busy} busy responses)`)
    }
  }
  saveCache(YEARS, years)
}
