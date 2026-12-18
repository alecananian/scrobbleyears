import type { Done, Report } from '../shared/api.ts'
import { possessive } from './format.ts'
import { albumUrl, artistUrl } from './lastfmLinks.ts'
import { Out } from './Out.tsx'

/** Says which albums use their artist's heyday instead of their release date, and lets people switch that off. */
export function EraNote({ done, report, onToggle }: { done: Done; report: Report; onToggle: () => void }) {
  const [example, ...others] = report.moved
  if (!example) return null
  const other = report.useEras ? done.byRelease.result : done.withEras.result
  const changes = other && other.age !== report.result?.age
  return (
    <section className="eras">
      <div>
        {report.useEras ? (
          <p>
            <b><Out href={albumUrl(example.artist, example.title)}>{example.title}</Out></b> came out in {example.released}, but{' '}
            <Out href={artistUrl(example.artist)}>{possessive(example.artist)}</Out> heyday was around{' '}
            {example.countedAs}, so we used that instead.
            {others.length > 0 &&
              ` We did the same for ${others.length} other late-career ${others.length === 1 ? 'album' : 'albums'}.`}
            {other && (changes ? ` By release date alone, the age would be ${other.age}.` : ` The age is ${other.age} either way.`)}
          </p>
        ) : (
          <p>
            This uses release dates only, even for {report.moved.length}{' '}
            {report.moved.length === 1 ? 'album' : 'albums'} from artists well past their heyday.
            {other &&
              (changes ? ` Using heydays, the age would be ${other.age}.` : ` With heydays, the age is still ${other.age}.`)}
          </p>
        )}
        {report.useEras && others.length > 0 && (
          <details>
            <summary>See all {report.moved.length}</summary>
            <ul>
              {report.moved.map((a) => (
                <li key={`${a.artist}|${a.title}`}>
                  <span>
                    <b><Out href={albumUrl(a.artist, a.title)}>{a.title}</Out></b>, <Out href={artistUrl(a.artist)}>{a.artist}</Out>
                  </span>
                  <span>{a.released}, heyday {a.countedAs}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <button type="button" onClick={onToggle}>
        {report.useEras ? 'Use release dates only' : 'Use heydays'}
      </button>
    </section>
  )
}
