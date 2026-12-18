import { type FormEvent, useEffect, useState } from 'react'
import { isThin } from '../shared/age.ts'
import { chooseReading, type Done, type LoadingAlbum, type Report, type Working } from '../shared/api.ts'
import { defaultRange, isRange, type Range, rangeChoices, rangeLabel, rangePhrase } from '../shared/ranges.ts'
import { AgeChart } from './AgeChart.tsx'
import { Backdrop } from './Backdrop.tsx'
import { Compare } from './Compare.tsx'
import { Cover } from './Cover.tsx'
import { useCoverTheme } from './coverTheme.ts'
import { EraNote } from './EraNote.tsx'
import { Explanation } from './Explanation.tsx'
import { eraName } from './format.ts'
import { HeydayChip } from './HeydayChip.tsx'
import { albumUrl, artistUrl, playsUrl, userUrl } from './lastfmLinks.ts'
import { Loading } from './Loading.tsx'
import { HeaderStart } from './HeaderStart.tsx'
import { Logo } from './Logo.tsx'
import { parseRoute, reportUrl, type Route } from './route.ts'
import { Out } from './Out.tsx'
import { drawShareImage } from './shareImage.ts'
import { ShareActions } from './ShareActions.tsx'
import { reportShareText } from './shareText.ts'
import { useListeningAge } from './useListeningAge.ts'
import { YearChart } from './YearChart.tsx'

/** Reads the address, and tidies it: "/rappzula" becomes "/rappzula/2026". */
function readRoute(): Route {
  const route = parseRoute(location)
  const tidy = route.user ? reportUrl(route) : '/'
  if (location.pathname + location.search !== tidy) history.replaceState(null, '', tidy)
  return route
}

const HOME: Route = { user: '', versus: '', range: defaultRange(), useEras: true }

/** Mixes two people's covers into one background, for when they share a single story. */
/**
 * The covers a person's half of the background is made from: their standout albums, or when
 * there aren't any (too little listening to tell), simply what they play most.
 */
function backdropAlbums(report: Report): { image?: string }[] {
  const standout = report.eraAlbums.filter((a) => a.image)
  return standout.length ? standout : (report.topCovers ?? []).map((image) => ({ image }))
}

function blend([first = [], second = []]: string[][]): string[][] {
  const mixed = [first[0], second[0], first[1], second[1]].filter((url) => url !== undefined)
  return mixed.length ? [mixed] : []
}

/** One progress bar for everyone being looked up. */
function mergeProgress(all: Working[]): Working | null {
  if (!all.length) return null
  const sum = (pick: (p: Working) => number) => all.reduce((total, p) => total + pick(p), 0)
  return { status: 'working', dated: sum((p) => p.dated), total: sum((p) => p.total), albums: all.flatMap((p) => p.albums) }
}

/** Glides back up to the age, so people see it change. */
function showAge(): void {
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  // Waits for the new report, since its album list can be a different height.
  requestAnimationFrame(() => document.querySelector('.hero')?.scrollIntoView({ behavior }))
}

/** Matches .stage-wrap in styles.css. */
const STAGE_FADE_MS = 450

/** Keeps something mounted briefly after it's no longer needed, so it can fade out. */
function useLinger(wanted: boolean, ms: number): { mounted: boolean; leaving: boolean } {
  const [lingering, setLingering] = useState(false)
  useEffect(() => {
    if (wanted) return setLingering(true)
    const timer = setTimeout(() => setLingering(false), ms)
    return () => clearTimeout(timer)
  }, [wanted, ms])
  return { mounted: wanted || lingering, leaving: !wanted && lingering }
}

export function App() {
  const [route, setRoute] = useState(readRoute)
  const [attempt, setAttempt] = useState(0)
  const { user, versus, range } = route
  const first = useListeningAge(user, range, attempt)
  const second = useListeningAge(versus, range, attempt)
  const people = versus ? [first, second] : [first]
  const error = first.error ?? second.error
  const allDone = people.every((p) => p.done)
  const progress = mergeProgress(people.flatMap((p) => p.progress ?? []))

  // While loading, the page takes on the listener's most played covers, so the report arrives
  // on a background that's already theirs.
  const visit = [user, versus, range].join(' ')
  const [early, setEarly] = useState<{ visit: string; albums: LoadingAlbum[][] } | null>(null)
  const loaded = people.map((p) =>
    p.done?.range === range ? p.done.withEras.eraAlbums : (p.progress?.albums.filter((a) => a.image) ?? []),
  )
  if (!allDone && early?.visit !== visit && loaded.every((albums) => albums.length)) setEarly({ visit, albums: loaded })
  const theme = useCoverTheme(
    !user ? null
    : allDone ? people.map((p) => backdropAlbums(chooseReading(p.done!, route.useEras)))
    : early?.visit === visit ? early.albums
    : null,
  )
  const loading = people.some((p) => p.loading) || (allDone && !theme.ready)

  useEffect(() => {
    const onPop = () => setRoute(readRoute())
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    document.title = !user
      ? 'Scrobble Years: your Last.fm listening age'
      : `${versus ? `${user} and ${versus}` : `${user}’s listening age`} | Scrobble Years`
  }, [user, versus])

  // Saved results come back almost at once, so only bring out the animation for a real wait.
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    setWaiting(false)
    if (!loading) return
    const timer = setTimeout(() => setWaiting(true), 500)
    return () => clearTimeout(timer)
  }, [loading, visit])

  const stage = useLinger(loading && waiting, STAGE_FADE_MS)

  /** Pass only what changes. */
  const go = (change: Partial<Route>) => {
    const next = { ...route, ...change }
    history.pushState(null, '', next.user ? reportUrl(next) : '/')
    setRoute(next)
  }
  /** Goes somewhere new, starting from the top. */
  const open = (change: Partial<Route>) => {
    // Comparing someone with themselves would just be their report.
    const same = change.versus && change.versus.toLowerCase() === user.toLowerCase()
    go(same ? { ...change, versus: '' } : change)
    scrollTo(0, 0)
  }

  return (
    <>
      <Backdrop
        sides={
          // All-time comparisons share one blended background. So does a comparison where one
          // person has no covers at all, rather than leaving their half bare.
          versus && (range === 'all' || theme.sides.some((side) => !side.length)) ? blend(theme.sides) : theme.sides
        }
      />
      <header className="top">
        <a
          href="/"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return
            e.preventDefault()
            go(HOME)
          }}
        >
          <Logo />
          Scrobble Years
        </a>
        {route.user && (
          <HeaderStart
            onSubmit={(mine) => {
              // Same period they were looking at, so a shared 2026 report leads to their own 2026.
              go({ ...HOME, user: mine, range })
              scrollTo(0, 0)
            }}
          />
        )}
      </header>
      <main>
        {!route.user ? (
          <Start onSubmit={(user, range) => go({ ...HOME, user, range })} />
        ) : (
          <>
            <RangePicker value={range} onChange={(next) => next !== range && go({ range: next })} />
            {stage.mounted && (
              <div className={`stage-wrap ${stage.leaving ? 'leaving' : ''}`}>
                <Loading key={visit} user={versus ? `${user} and ${versus}` : user} progress={progress} />
              </div>
            )}
            {error && (
              <section className="notice" role="alert">
                <h1>{error.message}</h1>
                <div className="actions">
                  {error.code === 'unavailable' && <button type="button" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
                  {versus && !first.error ? (
                    <button type="button" onClick={() => go({ versus: '' })}>Back to {user}’s report</button>
                  ) : (
                    <button type="button" onClick={() => go(HOME)}>Try another username</button>
                  )}
                </div>
              </section>
            )}
            {first.done && !versus && theme.ready && !stage.mounted && (
              <Result
                done={first.done}
                useEras={route.useEras}
                onToggleEras={() => {
                  go({ useEras: !route.useEras })
                  showAge()
                }}
                onOpen={(next) => open({ range: next })}
                onCompare={(other) => open({ versus: other, useEras: true })}
                stale={loading}
              />
            )}
            {first.done && second.done && first.done.range === second.done.range && theme.ready && !stage.mounted && (
              <Compare
                key={`${first.done.user} ${second.done.user}`}
                reports={[chooseReading(first.done, true), chooseReading(second.done, true)]}
                stale={loading}
                onRange={(next) => open({ range: next })}
                onPerson={(person) => open({ user: person, versus: '' })}
                onCompare={(other) => open({ versus: other })}
              />
            )}
          </>
        )}
      </main>
      <footer>
        <p>
          Listening data from <a href="https://www.last.fm">Last.fm</a>. Release years from{' '}
          <a href="https://musicbrainz.org">MusicBrainz</a>. Not affiliated with Last.fm or Spotify.
        </p>
        <a className="github" href="https://github.com/alecananian/scrobbleyears" aria-label="View the code on GitHub">
          <svg viewBox="0 0 16 16" width="24" height="24" fill="currentColor" aria-hidden="true">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
        </a>
      </footer>
    </>
  )
}

/** Phones show the first two ranges and tuck the rest into a menu, so the row stays on one line. */
const ALWAYS_SHOWN = 2

function RangePicker({ value, onChange }: { value: Range; onChange: (range: Range) => void }) {
  const choices = rangeChoices()
  // A shared link can point at an older year that isn't normally offered.
  if (!choices.includes(value)) choices.push(value)
  const more = choices.slice(ALWAYS_SHOWN)
  const inMenu = more.includes(value)
  return (
    <nav className="ranges" aria-label="Time range">
      {choices.map((range, i) => (
        <button
          key={range}
          type="button"
          className={i < ALWAYS_SHOWN ? '' : 'wide-only'}
          aria-pressed={range === value}
          onClick={() => onChange(range)}
        >
          {rangeLabel(range)}
        </button>
      ))}
      <select
        className={inMenu ? 'chosen' : ''}
        aria-label="More time ranges"
        value={inMenu ? value : ''}
        onChange={(e) => onChange(e.target.value as Range)}
      >
        <option value="" disabled hidden>More</option>
        {more.map((range) => <option key={range} value={range}>{rangeLabel(range)}</option>)}
      </select>
    </nav>
  )
}

const SAMPLE: Route = { ...HOME, user: 'rappzula', range: '2026' }

function Start({ onSubmit }: { onSubmit: (user: string, range: Range) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const user = String(data.get('user')).trim()
    const range = String(data.get('range'))
    if (user && isRange(range)) onSubmit(user, range)
  }
  return (
    <section className="start">
      <h1>How old does your music sound?</h1>
      <p>
        Enter a Last.fm username. We’ll find the release years you play more than most people do, turn them into an age,
        and show you how.
      </p>
      <form onSubmit={submit}>
        <label>
          Last.fm username
          <input name="user" required autoFocus autoCapitalize="none" autoComplete="username" autoCorrect="off" spellCheck={false} maxLength={40} />
        </label>
        <label>
          Time range
          <select name="range" defaultValue={defaultRange()}>
            {rangeChoices().map((r) => <option key={r} value={r}>{rangeLabel(r)}</option>)}
          </select>
        </label>
        <button type="submit">Find my listening age</button>
      </form>
      <a
        className="sample"
        href={reportUrl(SAMPLE)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault()
          onSubmit(SAMPLE.user, SAMPLE.range)
        }}
      >
        View sample report
      </a>
    </section>
  )
}

interface ResultProps {
  done: Done
  useEras: boolean
  onToggleEras: () => void
  onOpen: (range: Range) => void
  onCompare: (user: string) => void
  stale: boolean
}

function Result({ done, useEras, onToggleEras, onOpen, onCompare, stale }: ResultProps) {
  const report = chooseReading(done, useEras)
  const { result } = report
  if (!result)
    return (
      <section className={`notice ${stale ? 'stale' : ''}`}>
        <h1>Not enough to go on</h1>
        <p>
          We could date {report.coverage.dated} {report.coverage.dated === 1 ? 'album' : 'albums'} from {report.user}’s listening in
          this period. We need at least 10, with five from the same stretch of years. Try a longer time range.
        </p>
      </section>
    )
  return (
    <article className={stale ? 'stale' : ''}>
      <section className="hero">
        <h1>
          <span><Out href={userUrl(report.user)} className="quiet">{report.user}</Out>’s listening age is</span> <strong>{result.age}</strong>
        </h1>
        <div>
          <p>
            Music from <b>{eraName(result.era)}</b> stands out most in{' '}
            <Out href={userUrl(report.user)}>{report.user}</Out>’s listening
            {report.range === 'all' ? '' : ` ${rangePhrase(report.range)}`}.
          </p>
          {isThin(report.eraPlays) && (
            <p className="thin">
              Treat this as a rough guess. It’s based on only {report.eraPlays} plays across {result.era.albums} albums from
              those years.
            </p>
          )}
          <ShareActions
            path={reportUrl(report)}
            draw={() => drawShareImage(report)}
            shareText={reportShareText(report.user, result.age, report.range)}
            compareLabel="Compare"
            onCompare={onCompare}
            friendsOf={report.user}
            compareUrl={(other) => reportUrl({ user: report.user, versus: other, range: report.range, useEras: true })}
          />
        </div>
      </section>
      {report.since !== undefined && <AgeChart key={report.user} report={report} since={report.since} onOpen={onOpen} />}
      <YearChart report={report} />
      <section className="albums">
        <h2>The {eraName(result.era)} albums behind it</h2>
        <ol>
          {report.eraAlbums.map((a) => (
            <li key={`${a.artist}|${a.title}`}>
              <Out href={albumUrl(a.artist, a.title)} className="art" decorative><Cover {...a} /></Out>
              <span>
                <b><Out href={albumUrl(a.artist, a.title)}>{a.title}</Out></b>
                <Out href={artistUrl(a.artist)}>{a.artist}</Out>
              </span>
              <span className="meta">
                <b>{a.released ?? a.year}</b>
                <HeydayChip album={a} />
                <span className="plays">
                  <Out href={playsUrl(report.user, a.artist, a.title, report.range)} className="quiet">
                    {a.plays.toLocaleString()} {a.plays === 1 ? 'play' : 'plays'}
                  </Out>
                </span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <EraNote done={done} report={report} onToggle={onToggleEras} />
      <Explanation report={report} />
    </article>
  )
}
