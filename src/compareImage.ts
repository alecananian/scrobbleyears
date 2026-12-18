import type { Report } from '../shared/api.ts'
import { rangeLabel } from '../shared/ranges.ts'
import { DARK, H, loadCover, M, newSheet, W } from './canvas.ts'
import { BACKDROP_COVERS, pageAccents, pickAccent } from './coverTheme.ts'
import { eraName } from './format.ts'
import type { AgePoint, Meeting } from './meeting.ts'

const loadCovers = async (report: Report) =>
  (await Promise.all(report.eraAlbums.slice(0, BACKDROP_COVERS).map((a) => loadCover(a.image)))).filter((c) => c !== null)

function pickAccents(covers: HTMLImageElement[][]): string[] {
  const shown = pageAccents()
  if (shown.length === 2) return shown
  const first = pickAccent(covers[0]!)
  return [first, pickAccent(covers[1]!, first)]
}

/** One person above the other, each on their own covers, with the gap between them on the seam. */
export async function drawHalvesImage(reports: [Report, Report]): Promise<File> {
  const [covers, sheet] = await Promise.all([Promise.all(reports.map(loadCovers)), newSheet()])
  const { ctx, text } = sheet
  const accents = pickAccents(covers)
  ctx.fillStyle = DARK
  ctx.fillRect(0, 0, W, H)
  for (const [i, report] of reports.entries()) {
    const top = (i * H) / 2
    sheet.haze(covers[i]!, 0, top, W, H / 2)
    ctx.fillStyle = accents[i]!
    ctx.beginPath()
    ctx.arc(M + 11, top + 92, 11, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    // The period sits top right, level with the first name.
    let room = W - M * 2 - 38
    if (i === 0) {
      ctx.textAlign = 'right'
      text(rangeLabel(report.range), W - M, top + 106, 32, 600)
      room -= ctx.measureText(rangeLabel(report.range)).width + 32
      ctx.textAlign = 'left'
    }
    text(report.user, M + 38, top + 108, 46, 600, room)
    text(String(report.result!.age), M - 14, top + 440, 400, 800)
    text(`Standout years: ${eraName(report.result!.era)}`, M, top + 530, 40, 400, 600)
  }

  const gap = Math.abs(reports[0].result!.age - reports[1].result!.age)
  const [x, y, r] = [W - M - 140, H / 2, 140]
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = DARK
  ctx.textAlign = 'center'
  if (gap) {
    text(String(gap), x, y + 22, 128, 800, r * 1.6)
    text(gap === 1 ? 'year' : 'years', x, y + 62, 36, 600)
    text('apart', x, y + 100, 36, 600)
  } else {
    text('Same', x, y - 4, 62, 800)
    text('age', x, y + 56, 62, 800)
  }
  ctx.fillStyle = '#ffffff'
  sheet.signature('#ffffff', DARK, accents[0]!)
  return sheet.save(`${reports[0].user}-vs-${reports[1].user}-${reports[0].range}.png`)
}

/** Both histories as lines, led by the year they met. */
export async function drawLinesImage(reports: [Report, Report], lines: [AgePoint[], AgePoint[]], meeting: Meeting): Promise<File> {
  const [covers, sheet] = await Promise.all([Promise.all(reports.map(loadCovers)), newSheet()])
  const { ctx, text, font } = sheet
  const accents = pickAccents(covers)
  ctx.fillStyle = DARK
  ctx.fillRect(0, 0, W, H)
  sheet.haze([covers[0]![0], covers[1]![0], covers[0]![1], covers[1]![1]].filter((c) => c !== undefined), 0, 0, W, H)

  ctx.fillStyle = '#ffffff'
  text(`${reports[0].user} and ${reports[1].user}`, M, 118, 40, 600)
  // The headline takes two lines, broken where it comes closest to even.
  const words = meeting.headline.split(' ')
  font(112, 800)
  const width = (from: number, to?: number) => ctx.measureText(words.slice(from, to).join(' ')).width
  const cut = words.slice(1).reduce((best, _, i) => (Math.max(width(0, i + 1), width(i + 1)) < Math.max(width(0, best), width(best)) ? i + 1 : best), 1)
  text(words.slice(0, cut).join(' '), M, 240, 112, 800)
  text(words.slice(cut).join(' '), M, 352, 112, 800)
  text(meeting.detail, M, 424, 36, 400)

  const all = lines.flat()
  const [from, to] = [Math.min(...all.map((p) => p.year)), Math.max(...all.map((p) => p.year))]
  const [low, high] = [Math.min(15, ...all.map((p) => p.age - 3)), Math.max(45, ...all.map((p) => p.age + 3))]
  const box = { left: M + 56, right: W - M - 190, top: 510, bottom: 1120 }
  // Starts a little way in, so a circled first year stays clear of the axis.
  const inset = 34
  const x = (year: number) => box.left + inset + ((year - from) / Math.max(1, to - from)) * (box.right - box.left - inset)
  const y = (age: number) => box.bottom - ((age - low) / (high - low)) * (box.bottom - box.top)
  ctx.lineWidth = 1.5
  for (let age = Math.ceil(low / 10) * 10; age <= high; age += 10) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
    ctx.beginPath()
    ctx.moveTo(box.left, y(age))
    ctx.lineTo(box.right, y(age))
    ctx.stroke()
    ctx.fillStyle = '#d4d4d9'
    ctx.textAlign = 'right'
    text(String(age), box.left - 18, y(age) + 9, 26, 400)
  }
  ctx.textAlign = 'center'
  for (const year of new Set([from, meeting.year ?? from, to])) {
    // Skip an end year that would run into the one the headline is about.
    if (year !== meeting.year && meeting.year !== null && Math.abs(x(year) - x(meeting.year)) < 80) continue
    ctx.fillStyle = year === meeting.year ? '#ffffff' : '#d4d4d9'
    text(String(year), x(year), box.bottom + 52, 28, year === meeting.year ? 700 : 400)
  }
  ctx.lineJoin = ctx.lineCap = 'round'
  for (const [i, points] of lines.entries()) {
    ctx.strokeStyle = ctx.fillStyle = accents[i]!
    ctx.lineWidth = 5
    ctx.beginPath()
    for (const [n, p] of points.entries()) {
      if (n && points[n - 1]!.year === p.year - 1) ctx.lineTo(x(p.year), y(p.age))
      else ctx.moveTo(x(p.year), y(p.age))
    }
    ctx.stroke()
    for (const p of points) {
      ctx.beginPath()
      ctx.arc(x(p.year), y(p.age), 8, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const met = all.find((p) => p.year === meeting.year)
  if (met) {
    const ages = all.filter((p) => p.year === meeting.year).map((p) => p.age)
    const [a, b] = [y(Math.max(...ages)), y(Math.min(...ages))]
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.roundRect(x(met.year) - 24, a - 24, 48, b - a + 48, 24)
    ctx.stroke()
  }
  // Names sit at the ends of their lines, nudged apart when the lines finish close together.
  const ends = lines
    .flatMap((points, i) => (points.length ? [{ name: reports[i]!.user, age: points.at(-1)!.age, y: y(points.at(-1)!.age) }] : []))
    .sort((a, b) => a.y - b.y)
  if (ends.length === 2 && ends[1]!.y - ends[0]!.y < 92) {
    const middle = (ends[0]!.y + ends[1]!.y) / 2
    ends[0]!.y = middle - 46
    ends[1]!.y = middle + 46
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffffff'
  for (const end of ends) {
    text(String(end.age), box.right + 26, end.y + 12, 46, 800)
    text(end.name, box.right + 26, end.y + 44, 27, 400, W - 24 - box.right - 26)
  }
  sheet.signature('#ffffff', DARK, accents[0]!)
  return sheet.save(`${reports[0].user}-vs-${reports[1].user}-all-time.png`)
}
