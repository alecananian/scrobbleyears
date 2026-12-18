import { useEffect, useState } from 'react'
import { isThin } from '../shared/age.ts'
import type { Report, SharedDone, SharedResponse } from '../shared/api.ts'
import { type Range, rangePhrase } from '../shared/ranges.ts'
import { AgeLines } from './AgeLines.tsx'
import { drawHalvesImage, drawLinesImage } from './compareImage.ts'
import { Cover } from './Cover.tsx'
import { eraName } from './format.ts'
import { albumUrl, artistUrl, playsUrl } from './lastfmLinks.ts'
import { type AgePoint, findMeeting } from './meeting.ts'
import { Out } from './Out.tsx'
import { reportUrl } from './route.ts'
import { ShareActions } from './ShareActions.tsx'
import { halvesShareText, linesShareText } from './shareText.ts'
import { useYearAges, type YearAges } from './useYearAges.ts'

export interface CompareProps {
  reports: [Report, Report]
  stale: boolean
  /** Opens the same comparison for another range. */
  onRange: (range: Range) => void
  /** Opens one person's own report. */
  onPerson: (user: string) => void
  /** Swaps the second person for someone else. */
  onCompare: (user: string) => void
}

/** Two people side by side. All time compares their histories; anything shorter compares one moment. */
export function Compare(props: CompareProps) {
  return props.reports[0].range === 'all' ? <Histories {...props} /> : <Halves {...props} />
}

function Person({ report, onPerson }: { report: Report; onPerson: (user: string) => void }) {
  return (
    <a
      className="out quiet"
      href={reportUrl(report)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        onPerson(report.user)
      }}
    >
      {report.user}
    </a>
  )
}

function Halves({ reports, stale, onPerson, onCompare }: CompareProps) {
  const [first, second] = reports
  const shared = useShared(reports)
  const ages = reports.map((r) => r.result?.age)
  const both = ages[0] !== undefined && ages[1] !== undefined
  const gap = both ? Math.abs(ages[0]! - ages[1]!) : null
  // The image shows the albums you both play, so saving waits for them, unless Last.fm couldn't say.
  const drawable = both && shared !== undefined
  return (
    <article className={stale ? 'stale' : ''}>
      <section className="duel hero">
        <h1 className="sr-only">{first.user} and {second.user}, compared</h1>
        {reports.map((report, i) => (
          <div key={report.user} className="half">
            <h2><i className={`key who${i}`} /><Person report={report} onPerson={onPerson} /></h2>
            <strong>{report.result?.age ?? '?'}</strong>
            <p>
              {report.result ? <>Standout years: <b>{eraName(report.result.era)}</b></> : 'Not enough listening to tell'}
              {report.result && isThin(report.eraPlays) && <small>A rough guess from {report.eraPlays} plays</small>}
            </p>
          </div>
        ))}
        {gap !== null && (
          <div className="gap">
            {gap ? <><b>{gap}</b> {gap === 1 ? 'year' : 'years'} apart</> : <b className="same">Same age</b>}
          </div>
        )}
      </section>
      <ShareActions
        path={reportUrl({ user: first.user, versus: second.user, range: first.range, useEras: true })}
        draw={() => drawHalvesImage(reports, shared ?? null)}
        ready={drawable}
        shareText={both ? halvesShareText([first.user, second.user], [ages[0]!, ages[1]!], first.range) : ''}
        compareLabel="Compare someone else"
        friendsOf={first.user}
        skip={[second.user]}
        compareUrl={(other) => reportUrl({ user: first.user, versus: other, range: first.range, useEras: true })}
        onCompare={onCompare}
      />
      {shared && (
        <section className="chart common">
          <h2>What they both play</h2>
          <p>
            {shared.count
              ? `${shared.count} of their top albums ${shared.count === 1 ? 'is' : 'are'} the same ${rangePhrase(first.range)}`
              : `None of their top albums are the same ${rangePhrase(first.range)}`}
          </p>
          {shared.count > 0 && (
            <ul>
              {shared.albums.map((a) => (
                <li key={`${a.artist}|${a.title}`}>
                  <Out href={albumUrl(a.artist, a.title)} decorative><Cover {...a} /></Out>
                  <b><Out href={albumUrl(a.artist, a.title)}>{a.title}</Out></b>
                  <Out href={artistUrl(a.artist)}>{a.artist}</Out>
                  <span className="counts">
                    {reports.map((report, i) => (
                      <span key={report.user}>
                        <i className={`key who${i}`} />
                        <Out href={playsUrl(report.user, a.artist, a.title, report.range)} className="quiet">
                          {a.plays[i]!.toLocaleString()} <span className="sr-only">plays by {report.user}</span>
                        </Out>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </article>
  )
}

const toPoints = ({ done }: YearAges): AgePoint[] =>
  done.flatMap((d) => (d.withEras ? [{ year: d.year, age: d.withEras.age }] : [])).sort((a, b) => a.year - b.year)

function Histories({ reports, stale, onRange, onPerson, onCompare }: CompareProps) {
  const [first, second] = reports
  // Years before both had joined can't be compared, so there's no point working them out.
  const since = Math.max(first.since ?? first.asOf, second.since ?? second.asOf)
  const years = [useYearAges(first.user, since, first.asOf), useYearAges(second.user, since, second.asOf)] as const
  const lines: [AgePoint[], AgePoint[]] = [toPoints(years[0]), toPoints(years[1])]
  const pending = [...new Set(years.flatMap((y) => y.current ?? []))]
  const finished = pending.length === 0
  const meeting = findMeeting(lines[0], lines[1], first.asOf)
  const shared = useShared(reports)
  const favourite = shared?.albums[0]
  const users: [string, string] = [first.user, second.user]
  return (
    <article className={stale ? 'stale' : ''}>
      <section className="together hero">
        <p><Person report={first} onPerson={onPerson} /> and <Person report={second} onPerson={onPerson} /></p>
        <h1>{finished ? meeting.headline : 'Lining up their Scrobble Years…'}</h1>
        <p role="status">{finished ? meeting.detail : `Working out ${Math.min(...pending)}. This takes longer the first time.`}</p>
      </section>
      <figure className="chart ages">
        <AgeLines
          users={users}
          lines={lines}
          since={since}
          until={first.asOf}
          pending={pending}
          marked={finished ? meeting.year : null}
          onOpen={onRange}
        />
      </figure>
      {favourite && (
        <section className="always">
          <Out href={albumUrl(favourite.artist, favourite.title)} decorative><Cover {...favourite} /></Out>
          <p>
            <b>They’ll always have <Out href={albumUrl(favourite.artist, favourite.title)}>{favourite.title}</Out></b>
            <Out href={artistUrl(favourite.artist)}>{favourite.artist}</Out>, with {favourite.plays[0].toLocaleString()} plays from{' '}
            {first.user} and {favourite.plays[1].toLocaleString()} from {second.user}
          </p>
        </section>
      )}
      <ShareActions
        path={reportUrl({ user: first.user, versus: second.user, range: 'all', useEras: true })}
        draw={() => drawLinesImage(reports, lines, meeting)}
        ready={finished && meeting.year !== null}
        shareText={linesShareText(users, meeting)}
        compareLabel="Compare someone else"
        friendsOf={first.user}
        skip={[second.user]}
        compareUrl={(other) => reportUrl({ user: first.user, versus: other, range: 'all', useEras: true })}
        onCompare={onCompare}
      />
    </article>
  )
}

/** Albums both people play. Undefined while we wait, and null if Last.fm couldn't say. */
function useShared([first, second]: [Report, Report]): SharedDone | null | undefined {
  const query = new URLSearchParams({ user: first.user, with: second.user, range: first.range }).toString()
  const [state, setState] = useState<{ query: string; shared: SharedDone | null } | null>(null)
  useEffect(() => {
    const abort = new AbortController()
    fetch(`/api/shared?${query}`, { signal: abort.signal })
      .then((r) => r.json() as Promise<SharedResponse>)
      .then((body) => setState({ query, shared: body.status === 'done' ? body : null }))
      // A request we cancelled isn't a failure: another one for the new pair is on its way.
      .catch(() => abort.signal.aborted || setState({ query, shared: null }))
    return () => abort.abort()
  }, [query])
  return state?.query === query ? state.shared : undefined
}
