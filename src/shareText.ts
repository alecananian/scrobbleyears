import { type Range, rangePhrase } from '../shared/ranges.ts'
import type { Meeting } from './meeting.ts'

/** Where people can get their own. Every share says it. */
export const SITE = 'scrobbleyears.com'

const apart = (years: number) => `${years} ${years === 1 ? 'year' : 'years'} apart`
/** "in 2026", "over the past week", or nothing for all time, with a space in front when there is one. */
const when = (range: Range) => (rangePhrase(range) ? ` ${rangePhrase(range)}` : '')

/** What goes with one person's share image. */
export function reportShareText(user: string, age: number, range: Range): string {
  const whose = range === 'all' ? `${user}’s all-time listening age is ${age}` : `${user}’s listening age${when(range)} is ${age}`
  return `${whose}. What’s yours? Find out at ${SITE}`
}

/** What goes with a side-by-side comparison for one period. */
export function halvesShareText(users: [string, string], ages: [number, number], range: Range): string {
  const gap = Math.abs(ages[0] - ages[1])
  const story = gap
    ? `${users[0]} and ${users[1]}’s music is ${apart(gap)}${when(range)} (${ages[0]} vs ${ages[1]})`
    : `${users[0]} and ${users[1]} have the same listening age${when(range)}: ${ages[0]}`
  return `${story}. Compare yours at ${SITE}`
}

/** What goes with two whole histories: the same story the page leads with. */
export function linesShareText(users: [string, string], meeting: Meeting): string {
  return `${users[0]} and ${users[1]}: ${meeting.headline}. ${meeting.detail} Compare yours at ${SITE}`
}

/**
 * The same text with the page's own link where the site's name was, for shares that are only text:
 * "…is 39. What’s yours? https://scrobbleyears.com/rappzula/2026".
 */
export function withLink(text: string, url: string): string {
  return text.replace(` Find out at ${SITE}`, ` ${url}`).replace(` at ${SITE}`, `: ${url}`)
}
