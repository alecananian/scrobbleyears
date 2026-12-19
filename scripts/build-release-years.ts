/**
 * Builds a release-year table for every album in MusicBrainz, from its JSON data dump, so
 * the site rarely has to wait for MusicBrainz's one-request-a-second search.
 *
 *   node scripts/build-release-years.ts <release-group.tar.xz>
 *
 * Download release-group.tar.xz (about 1 GB) from the latest folder under
 * https://data.metabrainz.org/pub/musicbrainz/data/json-dumps/ . Writes
 *   data/.release-years.tsv  one "artist|title<TAB>year" line per album key, sorted
 *   data/.release-years.sql  the same rows, to load into D1:
 *     npx wrangler d1 execute listening-age --remote --file data/.release-years.sql
 * It takes a few minutes and several GB of memory.
 */
import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { albumKey } from '../shared/albums.ts'
import { candidate, type ReleaseGroup } from '../shared/musicbrainz.ts'

const archive = process.argv[2]
if (!archive) throw new Error('Usage: node scripts/build-release-years.ts <release-group.tar.xz>')
const OUT = 'data/.release-years'
const ROWS_PER_INSERT = 500
const thisYear = new Date().getUTCFullYear()

/** Every name Last.fm might file the album under: each credited artist, and the whole credit. */
function artistNames(credit: NonNullable<ReleaseGroup['artist-credit']>): Set<string> {
  const names = new Set<string>()
  for (const c of credit) names.add(c.name).add(c.artist.name)
  if (credit.length > 1) names.add(credit.map((c) => c.name + (c.joinphrase ?? '')).join('').trim())
  return names
}

/** Best year by key, packed as rank * 10000 + year so one comparison picks it. */
const best = new Map<string, number>()
const tar = spawn('tar', ['-xJOf', archive, 'mbdump/release-group'], { stdio: ['ignore', 'pipe', 'inherit'] })

/** One record per line. readline would also split on the stray carriage returns some notes contain. */
async function* records(input: NodeJS.ReadableStream): AsyncGenerator<string> {
  let rest = ''
  for await (const chunk of input) {
    const lines = (rest + chunk).split('\n')
    rest = lines.pop()!
    yield* lines
  }
  if (rest) yield rest
}

let groups = 0
tar.stdout.setEncoding('utf8')
for await (const line of records(tar.stdout)) {
  if (!line) continue
  const group: ReleaseGroup = JSON.parse(line)
  if (++groups % 500_000 === 0) console.log(`${groups} release groups, ${best.size} albums`)
  const pick = candidate(group, thisYear)
  if (!pick || !group.title || !group['artist-credit']?.length) continue
  const packed = pick.rank * 10_000 + pick.year
  for (const artist of artistNames(group['artist-credit'])) {
    const key = albumKey(artist, group.title)
    const seen = best.get(key)
    if (seen === undefined || packed < seen) best.set(key, packed)
  }
}
const code: number | null = await new Promise((resolve) => tar.on('close', resolve))
if (code !== 0) throw new Error(`tar exited with ${code}`)

/** Writes line by line, waiting whenever the file falls behind. */
function writer(path: string) {
  const out = createWriteStream(path)
  return {
    write: async (text: string) => {
      if (!out.write(text)) await new Promise((resolve) => out.once('drain', resolve))
    },
    close: () => new Promise((resolve) => out.end(resolve)),
  }
}

const sql = (text: string) => `'${text.replaceAll("'", "''")}'`
const tsv = writer(`${OUT}.tsv`)
const inserts = writer(`${OUT}.sql`)
const keys = [...best.keys()].sort()
for (let i = 0; i < keys.length; i += ROWS_PER_INSERT) {
  const part = keys.slice(i, i + ROWS_PER_INSERT).map((key) => [key, best.get(key)! % 10_000] as const)
  // Keys never hold tabs or newlines, since normalize() turns those into spaces.
  await tsv.write(part.map(([key, year]) => `${key}\t${year}\n`).join(''))
  await inserts.write(
    `INSERT OR REPLACE INTO release_years (key, year) VALUES ${part.map(([key, year]) => `(${sql(key)},${year})`).join(',')};\n`,
  )
}
await Promise.all([tsv.close(), inserts.close()])
console.log(`Done: ${groups} release groups, ${best.size} albums written to ${OUT}.tsv and ${OUT}.sql`)
