import { isThin } from '../shared/age.ts'
import { cleanTitle } from '../shared/albums.ts'
import type { Report, EraAlbum } from '../shared/api.ts'
import { rangeLabel } from '../shared/ranges.ts'
import { caption, DARK, drawCover, H, loadCover, M, newSheet, W } from './canvas.ts'
import { BACKDROP_COVERS, pageAccents, pickAccent } from './coverTheme.ts'
import { eraName } from './format.ts'

const YELLOW = { background: '#ffc72e', text: '#1b1611', bars: '#1b1611', accent: '#e0401f' }
const COVERED = { background: DARK, text: '#ffffff', bars: '#a6a6ad' }
const ALBUMS = 4
const GAP = 24
const COVER = (W - M * 2 - GAP * (ALBUMS - 1)) / ALBUMS

export async function drawShareImage(report: Report): Promise<File> {
  const { result } = report
  if (!result) throw new Error('No result to draw')
  const albums = report.eraAlbums.slice(0, ALBUMS)
  const [covers, sheet] = await Promise.all([Promise.all(albums.map((a) => loadCover(a.image))), newSheet()])
  const { ctx, text } = sheet

  const art = covers.slice(0, BACKDROP_COVERS).filter((c) => c !== null)
  const colors = art.length ? { ...COVERED, accent: pageAccents()[0] ?? pickAccent(art) } : YELLOW
  ctx.fillStyle = colors.background
  ctx.fillRect(0, 0, W, H)
  if (art.length) sheet.haze(art, 0, 0, W, H)
  ctx.fillStyle = colors.text
  text(`${report.user}’s listening age`, M, 132, 54, 600)
  const caveat = isThin(report.eraPlays) ? `, a rough guess from ${report.eraPlays} plays` : ''
  text(`${rangeLabel(report.range)}${caveat}`, M, 182, 36, 400)
  text(String(result.age), M - 14, 506, 400, 800)
  text(`Standout years: ${eraName(result.era)}`, M, 590, 46, 600)

  // Release years, oldest to newest, with the standout span picked out.
  const played = Object.keys(report.mine).map(Number)
  const first = Math.max(Math.min(...played, report.asOf - 30), report.asOf - 80)
  const years = Array.from({ length: report.asOf - first + 1 }, (_, i) => first + i)
  const top = Math.max(...years.map((y) => report.mine[y] ?? 0))
  const band = (W - M * 2) / years.length
  const base = 786
  for (const [i, year] of years.entries()) {
    const height = ((report.mine[year] ?? 0) / top) * 150
    if (!height) continue
    ctx.fillStyle = year >= result.era.start && year <= result.era.end ? colors.accent : colors.bars
    const r = Math.min(5, height)
    ctx.beginPath()
    ctx.roundRect(M + i * band + 1.5, base - height, band - 3, height, [r, r, 0, 0])
    ctx.fill()
  }
  ctx.fillStyle = colors.text
  text(String(first), M, base + 38, 28, 400)
  ctx.textAlign = 'right'
  text(String(report.asOf), W - M, base + 38, 28, 400)
  ctx.textAlign = 'left'

  text('The albums behind it', M, 908, 38, 600)
  const drawAlbum = (album: EraAlbum, cover: HTMLImageElement | null, x: number, y: number) => {
    drawCover(sheet, album, cover, x, y, COVER)
    ctx.fillStyle = colors.text
    caption(sheet, cleanTitle(album.title), x, y + COVER + 36, 25, 600, COVER)
    caption(sheet, album.artist, x, y + COVER + 68, 25, 400, COVER)
  }
  for (const [i, album] of albums.entries()) drawAlbum(album, covers[i] ?? null, M + i * (COVER + GAP), 936)

  sheet.signature(colors.text, colors.background, colors.accent)
  return sheet.save(`listening-age-${report.user}-${report.range}.png`)
}
