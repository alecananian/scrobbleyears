const ROLLING = {
  week: 'Past week',
  month: 'Past month',
  quarter: 'Past 3 months',
  half: 'Past 6 months',
  year: 'Past year',
  all: 'All time',
} as const

/** A rolling period, or a calendar year such as "2026". */
export type Range = keyof typeof ROLLING | `${number}`

/** The first full year of Last.fm scrobbles. */
const FIRST_YEAR = 2003

export const thisYear = () => new Date().getUTCFullYear()

export const calendarYear = (range: Range): number | null => (/^\d{4}$/.test(range) ? Number(range) : null)

export function isRange(value: string): value is Range {
  if (Object.hasOwn(ROLLING, value)) return true
  return /^\d{4}$/.test(value) && Number(value) >= FIRST_YEAR && Number(value) <= thisYear()
}

export const defaultRange = (): Range => `${thisYear()}`

/** What the picker offers, default first. */
export const rangeChoices = (): Range[] => [
  `${thisYear()}`,
  `${thisYear() - 1}`,
  ...(Object.keys(ROLLING) as Range[]),
]

export const rangeLabel = (range: Range): string => ROLLING[range as keyof typeof ROLLING] ?? range

/** Reads naturally at the end of a sentence: "in 2025", "over the past week". Empty for all time. */
export function rangePhrase(range: Range): string {
  if (range === 'all') return ''
  return calendarYear(range) ? `in ${range}` : `over the ${rangeLabel(range).toLowerCase()}`
}

/** How far back each rolling period goes. */
export const ROLLING_DAYS: Partial<Record<Range, number>> = { week: 7, month: 30, quarter: 91, half: 182, year: 365 }

/** First and last day of a range as YYYY-MM-DD, or null for all time. */
export function rangeDates(range: Range, now = new Date()): { from: string; to: string } | null {
  const year = calendarYear(range)
  if (year) return { from: `${year}-01-01`, to: `${year}-12-31` }
  const days = ROLLING_DAYS[range]
  if (!days) return null
  const day = (date: Date) => date.toISOString().slice(0, 10)
  return { from: day(new Date(now.getTime() - days * 24 * 60 * 60 * 1000)), to: day(now) }
}
