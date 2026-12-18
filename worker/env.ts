import type { MusicBrainzQueue } from './musicbrainz-queue.ts'

export interface Env {
  DB: D1Database
  MUSICBRAINZ_QUEUE: DurableObjectNamespace<MusicBrainzQueue>
  LASTFM_API_KEY?: string
  APP_CONTACT?: string
}
