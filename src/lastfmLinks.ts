import { rangeDates, type Range } from '../shared/ranges.ts'

const SITE = 'https://www.last.fm'

/** Writes names the way Last.fm does: spaces as "+", a real "+" escaped twice, and most punctuation left alone. */
const part = (name: string) =>
  encodeURIComponent(name)
    .replaceAll('%2B', '%252B')
    .replaceAll('%20', '+')
    .replace(/%(?:3A|26|2C|24|3B|3D|40)/g, decodeURIComponent)
    .replaceAll("'", '%27')

export const userUrl = (user: string) => `${SITE}/user/${part(user)}`
export const artistUrl = (artist: string) => `${SITE}/music/${part(artist)}`
export const albumUrl = (artist: string, title: string) => `${artistUrl(artist)}/${part(title)}`

/** The listener's own plays of an album, for the same dates as the report. */
export function playsUrl(user: string, artist: string, title: string, range: Range): string {
  const dates = rangeDates(range)
  return `${userUrl(user)}/library/music/${part(artist)}/${part(title)}${dates ? `?from=${dates.from}&to=${dates.to}` : ''}`
}
