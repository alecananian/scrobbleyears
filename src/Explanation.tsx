import { FORMATIVE_AGE } from '../shared/age.ts'
import type { Report } from '../shared/api.ts'
import { eraName, percent } from './format.ts'

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function Explanation({ report }: { report: Report }) {
  const { result, coverage, asOf, user } = report
  if (!result) return null
  const { era, runnerUp, age } = result
  const middle = (era.start + era.end) / 2
  const skipped = [
    coverage.holiday ? count(coverage.holiday, 'holiday album') : '',
    coverage.compilations ? count(coverage.compilations, 'compilation') : '',
  ].filter(Boolean)
  const times = era.typicalShare > 0.005 ? era.share / era.typicalShare : 0

  return (
    <section className="explain">
      <h2>How we got {age}</h2>
      <ol>
        <li>
          <h3>We found when the albums first came out</h3>
          <p>
            We dated {coverage.dated} of {user}’s top {coverage.albums} albums, which make up {percent(coverage.playShare)} of
            their plays. Reissues count from the original release.
            {report.useEras && report.moved.length > 0 && ' For late-career albums, we used the artist’s heyday instead.'}
            {skipped.length > 0 && ` We set aside ${skipped.join(' and ')}, because their dates say little about anyone’s taste.`}
          </p>
        </li>
        <li>
          <h3>We compared {user} with other listeners</h3>
          <p>
            Everyone plays a lot of new music, so raw totals would make everyone look young. Instead, we compared {user}’s mix
            with the average of {report.listeners} Last.fm listeners picked at random.
          </p>
        </li>
        <li>
          <h3>We looked for the five years that stand out most</h3>
          <p>
            Music from {eraName(era)} is {percent(era.share)} of {user}’s listening, against {percent(era.typicalShare)} for
            a typical listener{times >= 1.15 ? `, or ${times.toFixed(1)} times as much` : ''}. Repeat plays count for less each time, so
            one album on a loop can’t decide the age.
          </p>
        </li>
        <li>
          <h3>We turned those years into an age</h3>
          <p>
            People tend to stay attached to the music of their late teens. Someone who was {FORMATIVE_AGE} in {middle}, the
            middle of that span, would be {age} in {asOf}.
          </p>
        </li>
      </ol>
      {runnerUp && (
        <p className="second">
          The next standout years are {eraName(runnerUp)}, which would give an age of {runnerUp.age}.
        </p>
      )}
    </section>
  )
}
