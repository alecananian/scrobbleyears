import { useEffect, useState } from 'react'
import type { YearDone, YearResponse } from '../shared/api.ts'

/** After this long on one year, settle for the albums dated so far. */
const PATIENCE_MS = 60_000

export interface YearAges {
  /** Finished years, in any order. */
  done: YearDone[]
  /** The year being worked out, or null when there's nothing left to do. */
  current: number | null
}

/** Finished years by "user year", so coming back to the chart doesn't start it again. */
const finished = new Map<string, YearDone>()
const keyOf = (user: string, year: number) => `${user.toLowerCase()} ${year}`
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Works out each year in turn, newest first. One at a time, to be gentle on MusicBrainz. */
export function useYearAges(user: string, since: number, until: number): YearAges {
  const [state, setState] = useState<YearAges>({ done: [], current: until })

  useEffect(() => {
    const abort = new AbortController()
    const years = Array.from({ length: until - since + 1 }, (_, i) => until - i)
    const known = () => years.flatMap((y) => finished.get(keyOf(user, y)) ?? [])

    const run = async () => {
      for (const year of years) {
        if (finished.has(keyOf(user, year))) continue
        setState({ done: known(), current: year })
        const started = Date.now()
        let previous = -1
        while (!abort.signal.aborted) {
          const params = new URLSearchParams({ user, year: String(year) })
          if (Date.now() - started > PATIENCE_MS) params.set('partial', '1')
          const response = await fetch(`/api/year?${params}`, { signal: abort.signal })
          const body = (await response.json()) as YearResponse
          if (body.status === 'done') {
            finished.set(keyOf(user, year), body)
            break
          }
          // One bad year shouldn't stop the rest, so leave a gap and carry on.
          if (body.status === 'error') break
          await wait(body.dated > previous ? 100 : 2000)
          previous = body.dated
        }
        if (abort.signal.aborted) return
      }
      setState({ done: known(), current: null })
    }
    run().catch(() => {
      if (!abort.signal.aborted) setState({ done: known(), current: null })
    })
    return () => abort.abort()
  }, [user, since, until])

  return state
}
