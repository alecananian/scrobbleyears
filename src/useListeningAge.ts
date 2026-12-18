import { useEffect, useState } from 'react'
import type { ApiResponse, Done, Failure, Working } from '../shared/api.ts'
import type { Range } from '../shared/ranges.ts'

/** After this long, settle for the albums dated so far. */
const PATIENCE_MS = 150_000

export interface Lookup {
  /** The last finished result. It stays up while another range loads. */
  done: Done | null
  progress: Working | null
  error: Failure | null
  loading: boolean
}

const IDLE: Lookup = { done: null, progress: null, error: null, loading: false }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function useListeningAge(user: string, range: Range, attempt: number): Lookup {
  const [state, setState] = useState<Lookup>(IDLE)

  useEffect(() => {
    if (!user) {
      setState(IDLE)
      return
    }
    const abort = new AbortController()
    setState((s) => ({
      done: s.done?.user.toLowerCase() === user.toLowerCase() ? s.done : null,
      progress: null,
      error: null,
      loading: true,
    }))

    const run = async () => {
      const started = Date.now()
      let previous = ''
      while (!abort.signal.aborted) {
        const params = new URLSearchParams({ user, range })
        if (!previous) params.set('first', '1')
        else if (Date.now() - started > PATIENCE_MS) params.set('partial', '1')
        const response = await fetch(`/api/listening-age?${params}`, { signal: abort.signal })
        const body = (await response.json()) as ApiResponse
        if (abort.signal.aborted) return
        if (body.status === 'done') return setState({ done: body, progress: null, error: null, loading: false })
        if (body.status === 'error') return setState({ done: null, progress: null, error: body, loading: false })
        setState((s) => ({ ...s, progress: body }))
        // No movement means MusicBrainz is busy, so give it a moment.
        const now = String(body.dated)
        await wait(now === previous ? 2000 : 100)
        previous = now
      }
    }
    run().catch(() => {
      if (abort.signal.aborted) return
      setState({
        done: null,
        progress: null,
        error: { status: 'error', code: 'unavailable', message: 'Couldn’t reach the server. Check your connection and try again.' },
        loading: false,
      })
    })
    return () => abort.abort()
  }, [user, range, attempt])

  return state
}
