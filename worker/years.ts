const CHUNK = 90
const RETRY_UNKNOWN_AFTER = 30 * 24 * 60 * 60 * 1000

/** Runs one keyed query per chunk of keys, since D1 allows 100 bound values per statement. */
async function inChunks(
  db: D1Database,
  keys: string[],
  query: (marks: string) => string,
  extra: unknown[] = [],
): Promise<{ key: string; year: number | null }[]> {
  const statements = []
  for (let i = 0; i < keys.length; i += CHUNK) {
    const part = keys.slice(i, i + CHUNK)
    statements.push(db.prepare(query(part.map(() => '?').join(','))).bind(...part, ...extra))
  }
  if (!statements.length) return []
  return (await db.batch<{ key: string; year: number | null }>(statements)).flatMap(({ results }) => results)
}

/**
 * Known years by album key. A null means we looked and found nothing; a missing key means we haven't looked.
 * The MusicBrainz dump comes first: it sees every release, while live search only sees its top hundred
 * matches and so now and then picks a reissue. Live lookups fill in what the dump doesn't have.
 */
export async function readYears(db: D1Database, keys: string[]): Promise<Map<string, number | null>> {
  const found = new Map<string, number | null>()
  for (const row of await inChunks(db, keys, (marks) => `SELECT key, year FROM release_years WHERE key IN (${marks})`))
    found.set(row.key, row.year)
  const rest = keys.filter((key) => !found.has(key))
  const staleBefore = Date.now() - RETRY_UNKNOWN_AFTER
  const live = await inChunks(
    db,
    rest,
    (marks) => `SELECT key, year FROM album_years WHERE key IN (${marks}) AND (year IS NOT NULL OR checked_at > ?)`,
    [staleBefore],
  )
  for (const row of live) found.set(row.key, row.year)
  return found
}

export async function writeYears(db: D1Database, years: Map<string, number | null>): Promise<void> {
  if (!years.size) return
  const insert = db.prepare(
    `INSERT INTO album_years (key, year, checked_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET year = excluded.year, checked_at = excluded.checked_at`,
  )
  const now = Date.now()
  await db.batch([...years].map(([key, year]) => insert.bind(key, year, now)))
}
