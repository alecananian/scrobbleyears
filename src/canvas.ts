import { sleeve } from './Cover.tsx'
import { blurredCovers, loadImage, SHADE } from './coverTheme.ts'
import { SITE } from './shareText.ts'

/** Every share image is this size, which suits most social feeds. */
export const W = 1080
export const H = 1350
/** Space around the edge. */
export const M = 84
export const DARK = '#17171b'
const FONT = '"Bricolage Grotesque Variable", system-ui, sans-serif'
/** The logo's outer edge, from Logo.tsx. */
const LOGO =
  'M16 1.5c5-.3 9.6 2 12.2 6.2 2.5 4.1 2.9 9.3.6 13.7-2.4 4.8-7.2 8.9-12.8 9-5.5.1-10.5-3.2-13-8C.7 17.8 1.2 12.3 4 8 6.7 4 11 1.8 16 1.5Z'

export interface Sheet {
  ctx: CanvasRenderingContext2D
  font: (size: number, weight: number) => void
  /** Draws one line, shrinking it until it fits. */
  text: (value: string, x: number, y: number, size: number, weight: number, maxWidth?: number) => void
  /** Blurs covers behind part of the sheet, the way the page does. */
  haze: (covers: HTMLImageElement[], x: number, y: number, w: number, h: number) => void
  /** The logo and name on the left, and where to get your own on the right. */
  signature: (text: string, background: string, accent: string) => void
  save: (name: string) => Promise<File>
}

export async function newSheet(): Promise<Sheet> {
  await Promise.all([400, 600, 700, 800].map((w) => document.fonts.load(`${w} 40px ${FONT}`)))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  const font = (size: number, weight: number) => {
    ctx.font = `${weight} ${size}px ${FONT}`
  }
  const text: Sheet['text'] = (value, x, y, size, weight, maxWidth = W - M * 2) => {
    font(size, weight)
    while (ctx.measureText(value).width > maxWidth && size > 20) font(--size, weight)
    ctx.fillText(value, x, y)
  }
  return {
    ctx,
    font,
    text,
    haze(covers, x, y, w, h) {
      if (covers.length) ctx.drawImage(blurredCovers(covers, w, h), x, y, w, h)
      ctx.fillStyle = SHADE
      ctx.fillRect(x, y, w, h)
    },
    signature(color, background, accent) {
      ctx.save()
      ctx.translate(M, H - 94)
      ctx.scale(1.5, 1.5)
      ctx.fillStyle = color
      ctx.fill(new Path2D(LOGO))
      ctx.strokeStyle = background
      ctx.lineWidth = 1.3
      for (const [x, y, rx, ry] of [[15.6, 16.3, 10.4, 10], [15, 16.8, 6.9, 6.5]] as const) {
        ctx.beginPath()
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(14.4, 17.2, 3.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.fillStyle = color
      ctx.textAlign = 'left'
      text('Scrobble Years', M + 64, H - 60, 32, 700)
      // "Find yours at scrobbleyears.com", with the address in bold, ending at the right margin.
      ctx.textAlign = 'right'
      font(30, 700)
      ctx.fillText(SITE, W - M, H - 60)
      const site = ctx.measureText(SITE).width
      font(30, 400)
      ctx.fillText('Find yours at ', W - M - site, H - 60)
      ctx.textAlign = 'left'
    },
    async save(name) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('Could not create the image')
      return new File([blob], name, { type: 'image/png' })
    },
  }
}

/**
 * Tries the sharper size, then the one already on the page. Last.fm's image server can fail
 * the first time a size is asked for, so there's one more try after a pause.
 */
export async function loadCover(url: string | undefined): Promise<HTMLImageElement | null> {
  if (!url) return null
  const sharp = url.replace('/174s/', '/300x300/')
  const image = (await loadImage(sharp)) ?? (await loadImage(url))
  if (image) return image
  await new Promise((resolve) => setTimeout(resolve, 800))
  return loadImage(sharp)
}

/** An album cover in a rounded square, or a plain sleeve when there's no art, the way the page shows it. */
export function drawCover(
  { ctx, font }: Sheet,
  album: { title: string; artist: string },
  cover: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, size, size, 8)
  ctx.clip()
  if (cover) {
    // Fill the square without stretching covers that aren't square.
    const side = Math.min(cover.naturalWidth, cover.naturalHeight)
    ctx.drawImage(cover, (cover.naturalWidth - side) / 2, (cover.naturalHeight - side) / 2, side, side, x, y, size, size)
  } else {
    const { color, initial } = sleeve(album)
    ctx.fillStyle = { ink: '#1b1611', red: '#b3321a', blue: '#1d6fa5' }[color]
    ctx.fillRect(x, y, size, size)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    font(Math.round(size * 0.524), 800)
    ctx.fillText(initial, x + size / 2, y + size / 2 + size * 0.181)
  }
  ctx.restore()
}

/** Cuts a line off with an ellipsis instead of shrinking it, so captions in a row all stay the same size. */
export function caption({ ctx, font }: Sheet, value: string, x: number, y: number, size: number, weight: number, width: number) {
  font(size, weight)
  let fitted = value
  while (ctx.measureText(fitted).width > width && fitted.length > 1)
    fitted = `${[...fitted.replace(/…$/, '')].slice(0, -1).join('').trimEnd()}…`
  ctx.fillText(fitted, x, y)
}
