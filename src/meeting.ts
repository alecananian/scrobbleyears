export interface AgePoint {
  year: number
  age: number
}

export interface Meeting {
  headline: string
  detail: string
  /** The year the headline is about, to mark on the chart. */
  year: number | null
}

const apart = (years: number) => `${years} ${years === 1 ? 'year' : 'years'} apart`

/**
 * Finds the best story in two people's histories: the last year they were the same age,
 * or failing that, the year they came closest.
 */
export function findMeeting(first: AgePoint[], second: AgePoint[], thisYear: number): Meeting {
  const theirs = new Map(second.map((p) => [p.year, p.age]))
  const both = first
    .flatMap(({ year, age }) => {
      const other = theirs.get(year)
      return other === undefined ? [] : [{ year, age, gap: Math.abs(age - other) }]
    })
    .sort((a, b) => a.year - b.year)
  const latest = both.at(-1)
  if (!latest)
    return { headline: 'Their years don’t overlap yet', detail: 'There’s no year with enough listening from both of them.', year: null }

  const when = latest.year === thisYear ? 'now' : `in ${latest.year}`
  const same = both.findLast((p) => p.gap === 0)
  if (same === latest)
    return { headline: `They’re both ${latest.age} ${when}`, detail: 'Their music is exactly the same age.', year: latest.year }
  if (same)
    return { headline: `They were both ${same.age} in ${same.year}`, detail: `Their music is ${apart(latest.gap)} ${when}.`, year: same.year }

  const closest = both.reduce((best, p) => (p.gap <= best.gap ? p : best))
  if (closest === latest)
    return { headline: 'They’ve never been closer', detail: `Their music is ${apart(latest.gap)} ${when}.`, year: latest.year }
  return {
    headline: `They were closest in ${closest.year}`,
    detail: `Their music was ${apart(closest.gap)} then, and it’s ${apart(latest.gap)} ${when}.`,
    year: closest.year,
  }
}
