/** D1 allows 100 bound values per statement. */
const CHUNK = 90
const RETRY_UNKNOWN_AFTER = 30 * 24 * 60 * 60 * 1000

/** Known years by album key. A null means we looked and found nothing; a missing key means we haven't looked. */
export async function readYears(db: D1Database, keys: string[]): Promise<Map<string, number | null>> {
  const found = new Map<string, number | null>()
  const staleBefore = Date.now() - RETRY_UNKNOWN_AFTER
  const statements = []
  for (let i = 0; i < keys.length; i += CHUNK) {
    const part = keys.slice(i, i + CHUNK)
    statements.push(
      db
        .prepare(
          `SELECT key, year FROM album_years
           WHERE key IN (${part.map(() => '?').join(',')}) AND (year IS NOT NULL OR checked_at > ?)`,
        )
        .bind(...part, staleBefore),
    )
  }
  if (!statements.length) return found
  for (const { results } of await db.batch<{ key: string; year: number | null }>(statements))
    for (const row of results) found.set(row.key, row.year)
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
