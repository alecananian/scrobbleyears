import { useEffect, useRef, useState } from 'react'
import type { Range } from '../shared/ranges.ts'
import type { AgePoint } from './meeting.ts'
import { reportUrl } from './route.ts'

const HEIGHT = 360
/** Below this width there's no room for names beside the lines, so the legend does that job alone. */
const ROOMY = 560

interface AgeLinesProps {
  users: [string, string]
  lines: [AgePoint[], AgePoint[]]
  since: number
  until: number
  /** Years still being worked out. */
  pending: number[]
  /** The year worth pointing at. */
  marked: number | null
  onOpen: (year: Range) => void
}

/** Two people's listening ages, year by year. Each year opens their comparison for that year. */
export function AgeLines({ users, lines, since, until, pending, marked, onOpen }: AgeLinesProps) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(760)
  const [active, setActive] = useState<number | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const roomy = width >= ROOMY
  const pad = { top: 24, right: roomy ? 130 : 40, bottom: 30, left: 34 }
  const all = lines.flat()
  const years = Array.from({ length: until - since + 1 }, (_, i) => since + i)
  const low = Math.min(15, ...all.map((p) => p.age - 3))
  const high = Math.max(45, ...all.map((p) => p.age + 3))
  const ticks = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].filter((t) => t >= low && t <= high)
  const band = (width - pad.left - pad.right) / years.length
  const x = (year: number) => pad.left + (year - since + 0.5) * band
  const y = (age: number) => HEIGHT - pad.bottom - ((age - low) / (high - low)) * (HEIGHT - pad.top - pad.bottom)
  // Years without enough listening leave a gap in the line rather than a guess.
  const path = (points: AgePoint[]) =>
    points.map((p, i) => `${i && points[i - 1]!.year === p.year - 1 ? 'L' : 'M'}${x(p.year)},${y(p.age)}`).join('')
  const ageIn = (who: 0 | 1, year: number) => lines[who].find((p) => p.year === year)?.age

  const ends = ([0, 1] as const)
    .flatMap((who) => {
      const last = lines[who].at(-1)
      return last ? [{ who, age: last.age, x: x(last.year), y: y(last.age) }] : []
    })
    .sort((a, b) => a.y - b.y)
  const room = roomy ? 46 : 22
  if (ends.length === 2 && ends[1]!.y - ends[0]!.y < room) {
    const middle = (ends[0]!.y + ends[1]!.y) / 2
    ends[0]!.y = middle - room / 2
    ends[1]!.y = middle + room / 2
  }

  const every = [1, 2, 5, 10].find((n) => band * n >= 42) ?? 10
  const markedAges = marked === null ? [] : all.filter((p) => p.year === marked).map((p) => p.age)
  const labels = years.filter((yr) => yr === marked || ((until - yr) % every === 0 && (marked === null || Math.abs(x(yr) - x(marked)) >= 40)))

  return (
    <div className="lines">
      <ul className="legend">
        {users.map((user, i) => <li key={user}><i className={`key who${i}`} />{user}</li>)}
      </ul>
      <div ref={box} className="plot" onPointerLeave={() => setActive(null)}>
        <svg width={width} height={HEIGHT} role="group" aria-label={`Listening ages of ${users[0]} and ${users[1]} by year`}>
          {ticks.map((t) => (
            <g key={t} aria-hidden="true">
              <line className="grid" x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} />
              <text className="tick" x={pad.left - 10} y={y(t) + 4} textAnchor="end">{t}</text>
            </g>
          ))}
          {labels.map((yr) => (
            <text key={yr} className={`tick ${yr === marked ? 'marked' : ''}`} x={x(yr)} y={HEIGHT - 6} textAnchor="middle" aria-hidden="true">{yr}</text>
          ))}
          {pending.map((yr) => (
            <rect key={yr} className="pending" x={x(yr) - band / 2} width={band} y={pad.top} height={HEIGHT - pad.top - pad.bottom} rx={4} />
          ))}
          {lines.map((points, who) => <path key={who} d={path(points)} className={`age-line who${who}`} aria-hidden="true" />)}
          {markedAges.length > 0 && (
            <rect
              className="ring"
              x={x(marked!) - 13}
              y={y(Math.max(...markedAges)) - 13}
              width={26}
              height={y(Math.min(...markedAges)) - y(Math.max(...markedAges)) + 26}
              rx={13}
            />
          )}
          {years.map((yr) => {
            const ages = [ageIn(0, yr), ageIn(1, yr)] as const
            if (ages[0] === undefined && ages[1] === undefined) return null
            const said = users.flatMap((user, i) => (ages[i] === undefined ? [] : [`${user} ${ages[i]}`])).join(', ')
            return (
              <a
                key={yr}
                href={reportUrl({ user: users[0], versus: users[1], range: `${yr}`, useEras: true })}
                aria-label={`${yr}: ${said}. Compare this year.`}
                onFocus={() => setActive(yr)}
                onBlur={() => setActive(null)}
                onPointerEnter={() => setActive(yr)}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return
                  e.preventDefault()
                  onOpen(`${yr}`)
                }}
              >
                <rect x={x(yr) - band / 2} width={band} y={0} height={HEIGHT - pad.bottom} fill="transparent" />
                {ages.map((age, who) =>
                  age === undefined ? null : (
                    <circle key={who} className={`dot who${who}`} cx={x(yr)} cy={y(age)} r={active === yr ? 7 : 5} />
                  ),
                )}
              </a>
            )
          })}
          {ends.map((end) => (
            <g key={end.who} aria-hidden="true">
              <text className="end" x={end.x + 16} y={end.y + 7}>{end.age}</text>
              {roomy && <text className="end-name" x={end.x + 16} y={end.y + 24}>{users[end.who]}</text>}
            </g>
          ))}
        </svg>
        {active !== null && (
          <div className="tooltip" style={{ left: Math.min(Math.max(x(active), 84), width - 84), top: -8 }}>
            <span>{active}</span>
            {users.map((user, i) => (
              <div key={user}><i className={`key who${i}`} /><b>{ageIn(i as 0 | 1, active) ?? '–'}</b> {user}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
