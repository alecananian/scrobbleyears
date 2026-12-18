import { useEffect, useRef, useState } from 'react'
import type { Report } from '../shared/api.ts'
import { percent } from './format.ts'

const HEIGHT = 240
const PAD = { top: 26, right: 4, bottom: 26, left: 36 }

export function YearChart({ report }: { report: Report }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const era = report.result?.era
  const typicalName = 'Typical listener'
  const played = Object.keys(report.mine).map(Number)
  const first = Math.min(...played, era ? era.start - 2 : Infinity, report.asOf - 30)
  const years = Array.from({ length: report.asOf - first + 1 }, (_, i) => first + i)
  const top = Math.max(...years.map((y) => Math.max(report.mine[y] ?? 0, report.typical[y] ?? 0)), 0.01)
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5].find((s) => top / s <= 4) ?? 0.5
  const max = Math.ceil(top / step) * step

  const band = (width - PAD.left - PAD.right) / years.length
  const bar = Math.min(24, Math.max(1.5, band - 2))
  const x = (year: number) => PAD.left + (year - first) * band
  const y = (share: number) => HEIGHT - PAD.bottom - (share / max) * (HEIGHT - PAD.top - PAD.bottom)
  const base = y(0)

  const barPath = (year: number) => {
    const left = x(year) + (band - bar) / 2
    const tip = y(report.mine[year] ?? 0)
    const r = Math.min(4, bar / 2, base - tip)
    return `M${left},${base}V${tip + r}Q${left},${tip} ${left + r},${tip}H${left + bar - r}Q${left + bar},${tip} ${left + bar},${tip + r}V${base}Z`
  }
  const line = years.map((yr, i) => `${i ? 'L' : 'M'}${x(yr) + band / 2},${y(report.typical[yr] ?? 0)}`).join('')
  const decades = years.filter((yr) => yr % 10 === 0 && x(yr) < width - 24)

  const yearAt = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left
    const i = Math.floor((clientX - left - PAD.left) / band)
    return years[Math.min(years.length - 1, Math.max(0, i))]!
  }

  return (
    <figure className="chart">
      <figcaption>
        <h2>Listening by release year</h2>
        <ul className="legend">
          {era && <li><i className="key era" />Standout years</li>}
          <li><i className="key mine" />{era ? 'Other years' : report.user}</li>
          <li><i className="key line" />{typicalName}</li>
        </ul>
      </figcaption>
      <div
        ref={box}
        className="plot"
        tabIndex={0}
        role="group"
        aria-label="Release year chart. Use the left and right arrow keys to read each year."
        onPointerMove={(e) => setActive(yearAt(e.clientX))}
        onPointerDown={(e) => setActive(yearAt(e.clientX))}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((a) => a ?? era?.start ?? report.asOf)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          const move = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
          if (!move) return
          e.preventDefault()
          setActive((a) => Math.min(report.asOf, Math.max(first, (a ?? report.asOf) + move)))
        }}
      >
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step).map((tick) => (
            <g key={tick}>
              <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} />
              <text className="tick" x={PAD.left - 8} y={y(tick) + 4} textAnchor="end">{Math.round(tick * 100)}%</text>
            </g>
          ))}
          {years.map((yr) =>
            report.mine[yr] ? (
              <path
                key={yr}
                d={barPath(yr)}
                className={`bar ${era && yr >= era.start && yr <= era.end ? 'era' : 'mine'} ${active === yr ? 'on' : ''}`}
              />
            ) : null,
          )}
          <path d={line} className="typical" />
          {decades.map((yr) => (
            <text key={yr} className="tick" x={x(yr) + band / 2} y={HEIGHT - 6} textAnchor="middle">{yr}</text>
          ))}
          {active !== null && (
            <line className="cursor" x1={x(active) + band / 2} x2={x(active) + band / 2} y1={PAD.top - 8} y2={base} />
          )}
        </svg>
        {active !== null && (
          <div
            className="tooltip"
            role="status"
            style={{ left: Math.min(Math.max(x(active) + band / 2, 84), width - 84) }}
          >
            <span>{active}</span>
            <div><b>{percent(report.mine[active] ?? 0)}</b> {report.user}</div>
            <div><b>{percent(report.typical[active] ?? 0)}</b> {typicalName.toLowerCase()}</div>
          </div>
        )}
      </div>
      <details>
        <summary>Show as a table</summary>
        <div className="table">
          <table>
            <thead><tr><th>Release year</th><th>{report.user}</th><th>{typicalName}</th></tr></thead>
            <tbody>
              {years.filter((yr) => report.mine[yr] || (report.typical[yr] ?? 0) >= 0.005).reverse().map((yr) => (
                <tr key={yr}><td>{yr}</td><td>{percent(report.mine[yr] ?? 0)}</td><td>{percent(report.typical[yr] ?? 0)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
