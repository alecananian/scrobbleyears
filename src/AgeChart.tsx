import { useEffect, useRef, useState } from 'react'
import type { Report, YearAge } from '../shared/api.ts'
import type { Range } from '../shared/ranges.ts'
import { eraName } from './format.ts'
import { reportUrl } from './route.ts'
import { useYearAges } from './useYearAges.ts'

const HEIGHT = 280
const PAD = { top: 34, right: 16, bottom: 28, left: 34 }
/** A change this big between neighbouring years is worth talking about. */
const BIG_JUMP = 10

type Point = YearAge & { year: number }

/** The biggest change from one year to the next, if there's one worth mentioning. */
function biggestLeap(points: Point[]): [from: Point, to: Point] | null {
  let jump: [Point, Point] | null = null
  for (const [i, to] of points.entries()) {
    const from = points[i - 1]
    if (!from || from.year !== to.year - 1 || Math.abs(to.age - from.age) < BIG_JUMP) continue
    if (!jump || Math.abs(to.age - from.age) > Math.abs(jump[1].age - jump[0].age)) jump = [from, to]
  }
  return jump
}

/** One sentence on the most interesting thing the line does. */
function headline(points: Point[]): string | null {
  if (points.length < 3) return null
  const jump = biggestLeap(points)
  if (jump) return `The biggest leap was from ${jump[0].age} in ${jump[0].year} to ${jump[1].age} in ${jump[1].year}.`
  const [first, last] = [points[0]!, points.at(-1)!]
  const change = last.age - first.age
  const years = last.year - first.year
  if (Math.abs(change) <= 2) return `It’s hardly aged a day: ${first.age} in ${first.year}, and ${last.age} in ${last.year}.`
  return change > 0
    ? `It’s gone up ${change} years in ${years}, from ${first.age} to ${last.age}.`
    : `It’s growing younger, from ${first.age} in ${first.year} to ${last.age} in ${last.year}.`
}

interface AgeChartProps {
  report: Report
  since: number
  onOpen: (year: Range) => void
}

/** The listening age for every year someone has been scrobbling. Each year opens its own report. */
export function AgeChart({ report, since, onOpen }: AgeChartProps) {
  const { user, asOf, useEras } = report
  const { done, current } = useYearAges(user, since, asOf)
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const points: Point[] = done
    .flatMap((d) => {
      const age = useEras ? d.withEras : d.byRelease
      return age ? [{ ...age, year: d.year }] : []
    })
    .sort((a, b) => a.year - b.year)
  const years = Array.from({ length: asOf - since + 1 }, (_, i) => since + i)
  // Nothing worth drawing for people who only have a year or two of listening.
  if (current === null && points.length < 3) return null

  const low = Math.min(15, ...points.map((p) => p.age - 3))
  const high = Math.max(45, ...points.map((p) => p.age + 3))
  const ticks = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].filter((t) => t >= low && t <= high)
  const band = (width - PAD.left - PAD.right) / years.length
  const x = (year: number) => PAD.left + (year - since + 0.5) * band
  const y = (age: number) => HEIGHT - PAD.bottom - ((age - low) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom)
  // Years without enough listening leave a gap in the line rather than a guess.
  const line = points.map((p, i) => `${i && points[i - 1]!.year === p.year - 1 ? 'L' : 'M'}${x(p.year)},${y(p.age)}`).join('')

  const oldest = points.reduce<Point | null>((best, p) => (!best || p.age > best.age ? p : best), null)
  const youngest = points.reduce<Point | null>((best, p) => (!best || p.age < best.age ? p : best), null)
  const leap = biggestLeap(points)
  const labelled = new Set([points[0], points.at(-1), oldest, youngest, ...(leap ?? [])].map((p) => p?.year))
  const every = [1, 2, 5, 10].find((n) => band * n >= 38) ?? 10
  const shown = points.find((p) => p.year === active)
  const summary = current === null ? headline(points) : null

  return (
    <figure className="chart ages">
      <figcaption>
        <h2>{user}’s Scrobble Years</h2>
        <p className="sub" role="status">
          {current !== null
            ? `Working out the listening age for ${current}…`
            : `The listening age for every year ${user} has been scrobbling. ${summary ?? ''}`}
        </p>
      </figcaption>
      <div ref={box} className="plot" onPointerLeave={() => setActive(null)}>
        <svg width={width} height={HEIGHT} role="group" aria-label="Listening age by year">
          {ticks.map((t) => (
            <g key={t} aria-hidden="true">
              <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="tick" x={PAD.left - 10} y={y(t) + 4} textAnchor="end">{t}</text>
            </g>
          ))}
          {years.filter((yr) => (asOf - yr) % every === 0).map((yr) => (
            <text key={yr} className="tick" x={x(yr)} y={HEIGHT - 6} textAnchor="middle" aria-hidden="true">{yr}</text>
          ))}
          {current !== null && <rect className="pending" x={x(current) - band / 2} width={band} y={PAD.top} height={HEIGHT - PAD.top - PAD.bottom} rx={4} />}
          <path d={line} className="age-line" aria-hidden="true" />
          {points.map((p) => (
            <a
              key={p.year}
              href={reportUrl({ user, range: `${p.year}`, useEras })}
              aria-label={`${p.year}: listening age ${p.age}. Open this report.`}
              onFocus={() => setActive(p.year)}
              onBlur={() => setActive(null)}
              onPointerEnter={() => setActive(p.year)}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return
                e.preventDefault()
                onOpen(`${p.year}`)
              }}
            >
              <rect x={x(p.year) - band / 2} width={band} y={0} height={HEIGHT - PAD.bottom} fill="transparent" />
              <circle className={`dot ${active === p.year ? 'on' : ''}`} cx={x(p.year)} cy={y(p.age)} r={active === p.year ? 7 : 5} />
              {labelled.has(p.year) && active !== p.year && (
                <text className="value" x={x(p.year)} y={y(p.age) - 13} textAnchor="middle" aria-hidden="true">{p.age}</text>
              )}
            </a>
          ))}
        </svg>
        {shown && (
          <div
            className="tooltip"
            style={{ left: Math.min(Math.max(x(shown.year), 84), width - 84), top: y(shown.age) + (y(shown.age) < 96 ? 56 : -56) }}
          >
            <span>{shown.year}</span>
            <div><b>{shown.age}</b> years old</div>
            <div>Music from {eraName(shown)}</div>
          </div>
        )}
      </div>
      {points.length > 0 && (
        <details>
          <summary>Show as a table</summary>
          <div className="table">
            <table>
              <thead><tr><th>Year</th><th>Listening age</th><th>Standout years</th></tr></thead>
              <tbody>
                {points.toReversed().map((p) => (
                  <tr key={p.year}><td>{p.year}</td><td>{p.age}</td><td>{eraName(p)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </figure>
  )
}
