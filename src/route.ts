import { defaultRange, isRange, type Range } from '../shared/ranges.ts'

export interface Route {
  /** Empty on the homepage. */
  user: string
  /** The second person in a comparison. Empty for one person's report. */
  versus: string
  range: Range
  /** Use an artist's heyday instead of the release date for late-career albums. */
  useEras: boolean
}

/** How rolling periods appear in the address bar. Calendar years are just the year. */
const SLUGS: Partial<Record<Range, string>> = {
  week: 'past-week',
  month: 'past-month',
  quarter: 'past-3-months',
  half: 'past-6-months',
  year: 'past-year',
  all: 'all-time',
}

const toRange = (text: string): Range => {
  const slug = text.toLowerCase()
  const match = (Object.keys(SLUGS) as Range[]).find((range) => SLUGS[range] === slug)
  return match ?? (isRange(slug) ? slug : defaultRange())
}

const decode = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return ''
  }
}

/** /api/ belongs to the server, so a listener with that name keeps the older kind of link. */
const RESERVED = new Set(['api'])

/** "/rappzula/vs/JoshuaOliver/2026". Comparisons always use heydays. */
function compareUrl(user: string, versus: string, range: Range): string {
  if (RESERVED.has(user.toLowerCase())) return `/?${new URLSearchParams({ user, vs: versus, range })}`
  return `/${encodeURIComponent(user)}/vs/${encodeURIComponent(versus)}/${SLUGS[range] ?? range}`
}

/** "/rappzula/2026", plus "?dates=release" when heydays are switched off. */
export function reportUrl({ user, versus = '', range, useEras }: Omit<Route, 'versus'> & { versus?: string }): string {
  if (versus) return compareUrl(user, versus, range)
  const dates = useEras ? '' : 'dates=release'
  if (RESERVED.has(user.toLowerCase())) return `/?${new URLSearchParams({ user, range })}${dates && `&${dates}`}`
  return `/${encodeURIComponent(user)}/${SLUGS[range] ?? range}${dates && `?${dates}`}`
}

/**
 * Reads a report's address. A missing or unknown range means this year. Links from before
 * reports had their own paths ("/?user=rappzula&range=2026") still work.
 */
export function parseRoute(url: { pathname: string; search: string }): Route {
  const params = new URLSearchParams(url.search)
  const parts = url.pathname.split('/').filter(Boolean).map(decode)
  const comparing = parts.length > 2 && parts[1]?.toLowerCase() === 'vs'
  const [user = '', range = ''] = comparing ? [parts[0], parts[3]] : parts
  const versus = ((comparing ? parts[2] : !user && params.get('vs')) || '').trim()
  const name = (user || params.get('user') || '').trim()
  return {
    user: name,
    // Comparing someone with themselves is just their report.
    versus: versus.toLowerCase() === name.toLowerCase() ? '' : versus,
    range: toRange(user ? range : (params.get('range') ?? '')),
    useEras: versus !== '' || params.get('dates') !== 'release',
  }
}
