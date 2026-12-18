import { useEffect, useMemo, useRef, useState } from 'react'
import type { LoadingAlbum, Working } from '../shared/api.ts'
import { thisYear } from '../shared/ranges.ts'
import { Cover } from './Cover.tsx'
import { possessive } from './format.ts'

const STACK_HEIGHT = 230
const DROP_EVERY = 420
const DROP_EVERY_WHEN_BEHIND = 240
const SPOTLIGHT_EVERY = 3200
/** All about the same length, so each one fits on a single line at every screen size. */
const LINES = [
  'Carbon dating your albums…',
  'Counting your records’ rings…',
  'Asking your albums their age…',
  'Checking your albums’ IDs…',
  'Dusting off your old records…',
]
const NEXT_LINE_EVERY = 12_000
const idOf = (a: LoadingAlbum) => `${a.artist}|${a.title}`

/** Covers that are ready to draw without popping in. False means it failed, so the plain sleeve is used. */
const covers = new Map<string, boolean | 'loading'>()
const kept: HTMLImageElement[] = []
function preload(url: string) {
  if (covers.has(url)) return
  covers.set(url, 'loading')
  const image = new Image()
  image.src = url
  // Holding on to the image keeps it in memory, so it paints at once when shown.
  kept.push(image)
  image.decode().then(
    () => covers.set(url, true),
    () => covers.set(url, false),
  )
}
const settled = (a: LoadingAlbum) => !a.image || typeof covers.get(a.image) === 'boolean'
const hasArt = (a: LoadingAlbum) => !!a.image && covers.get(a.image) === true

/**
 * Shows the actual work: albums drop into a stack for their era as they're dated, while
 * a larger view lingers on one every few seconds. Answers arrive in bursts, so a queue
 * spaces them out.
 */
export function Loading({ user, progress: current }: { user: string; progress: Working | null }) {
  // Progress is cleared when the report is ready, but this stays up a little longer to fade out.
  const [progress, setProgress] = useState(current)
  if (current && current !== progress) setProgress(current)
  const [shown, setShown] = useState<LoadingAlbum[]>([])
  // The outgoing album stays mounted so the two can crossfade.
  const [spotlight, setSpotlight] = useState<LoadingAlbum[]>([])
  const latest = useRef(progress)
  latest.current = progress

  useEffect(() => {
    const dropped: LoadingAlbum[] = []
    const seen = new Set<string>()
    const featured = new Set<string>()
    let dropTimer: ReturnType<typeof setTimeout>
    let spotlightTimer: ReturnType<typeof setTimeout>

    const drop = () => {
      const waiting = (latest.current?.albums ?? []).filter((a) => a.year && !seen.has(idOf(a)))
      for (const a of waiting.slice(0, 16)) if (a.image) preload(a.image)
      const next = waiting.slice(0, 16).find(settled)
      if (next) {
        seen.add(idOf(next))
        dropped.push(next)
        setShown([...dropped])
      }
      dropTimer = setTimeout(drop, !next ? 150 : waiting.length > 60 ? DROP_EVERY_WHEN_BEHIND : DROP_EVERY)
    }

    const feature = () => {
      const { albums = [] } = latest.current ?? {}
      const fresh = (a: LoadingAlbum) => !featured.has(idOf(a))
      const pending = albums.filter((a) => !a.year && fresh(a))
      for (const a of pending.slice(0, 4)) if (a.image) preload(a.image)
      const next = dropped.findLast((a) => fresh(a) && hasArt(a)) ?? pending.find(hasArt)
      if (next) {
        featured.add(idOf(next))
        setSpotlight((s) => [...s.slice(-1), next])
      }
      spotlightTimer = setTimeout(feature, next ? SPOTLIGHT_EVERY : 250)
    }

    drop()
    feature()
    return () => {
      clearTimeout(dropTimer)
      clearTimeout(spotlightTimer)
    }
  }, [])

  return (
    <section className="loading">
      <p className="sr-only" role="status">Dating {user}’s albums. This can take a minute or two.</p>
      <Headline />
      <progress
        aria-label="Albums dated"
        max={progress?.total || 1}
        value={progress?.total ? progress.dated : undefined}
      />
      {/* Two separate lines, so this takes the same space before and after the count arrives. */}
      <p className="count">
        {progress?.total ? `${progress.dated} of ${progress.total} albums dated` : `Digging through ${possessive(user)} records`}
      </p>
      <p>Albums we haven’t seen before take a minute or two.</p>
      <div className="stage" aria-hidden="true">
        <div className="spotlight">
          {spotlight.map((album, i) => (
            <div key={idOf(album)} className={`record ${i < spotlight.length - 1 ? 'leaving' : ''}`}>
              <Cover {...album} />
              <div>
                <b>{album.title}</b>
                <span>{album.artist}</span>
                <strong className={album.year ? '' : 'pending'}>{album.year ?? 'Looking up…'}</strong>
              </div>
            </div>
          ))}
        </div>
        <Stacks albums={shown} all={progress?.albums ?? []} />
      </div>
    </section>
  )
}

/** Every line shares one spot and only one is visible, so changing it can't move anything else. */
function Headline() {
  const [current, setCurrent] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setCurrent((i) => (i + 1) % LINES.length), NEXT_LINE_EVERY)
    return () => clearInterval(timer)
  }, [])
  return (
    <h1>
      {LINES.map((line, i) => (
        <span key={line} className={i === current ? 'current' : ''} aria-hidden={i !== current}>{line}</span>
      ))}
    </h1>
  )
}

function Stacks({ albums, all }: { albums: LoadingAlbum[]; all: LoadingAlbum[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  // Sized from every year known so far, so the columns don't jump as albums land.
  const { span, starts, totals } = useMemo(() => {
    const years = all.flatMap((a) => a.year ?? [])
    const first = Math.min(...years, thisYear() - 34)
    const columns = (size: number) => Math.floor(thisYear() / size) - Math.floor(first / size) + 1
    const span = width / columns(5) < 38 ? 10 : 5
    const start = Math.floor(first / span) * span
    const totals = new Map<number, number>()
    for (const y of years) {
      const bucket = Math.floor(y / span) * span
      totals.set(bucket, (totals.get(bucket) ?? 0) + 1)
    }
    return { span, starts: Array.from({ length: columns(span) }, (_, i) => start + i * span), totals }
  }, [all, width])

  const size = Math.min(72, Math.floor(width / starts.length) - 6)
  return (
    <div ref={box} className="stacks">
      {starts.map((start) => {
        const stack = albums.filter((a) => Math.floor(a.year! / span) * span === start)
        const gap = Math.min(size * 0.45, (STACK_HEIGHT - size) / Math.max(1, (totals.get(start) ?? 1) - 1))
        return (
          <div key={start} className="stack">
            <div style={{ width: size, height: STACK_HEIGHT }}>
              {stack.map((a, i) => (
                <div key={idOf(a)} className="drop" style={{ width: size, height: size, bottom: i * gap }}>
                  <Cover {...a} />
                </div>
              ))}
            </div>
            <span>{span === 10 || starts.length <= 9 ? `${start}s` : start}</span>
          </div>
        )
      })}
    </div>
  )
}
