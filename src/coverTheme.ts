import { useLayoutEffect, useState } from 'react'

/** How many of the top covers are blended into the background. */
export const BACKDROP_COVERS = 4
/** Darkness laid over the blurred covers, so white text stays readable on white covers. */
export const SHADE = 'rgba(8, 8, 10, 0.6)'
/** Highlight for people whose covers are mostly black and white. */
const FALLBACK_ACCENT = '#ffc72e'

/** Loads an image so its pixels can be read and a canvas using it can still be saved. */
export function loadImage(url: string, waitMs = 5000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    const timer = setTimeout(() => resolve(null), waitMs)
    image.crossOrigin = 'anonymous'
    image.onload = () => (clearTimeout(timer), resolve(image))
    image.onerror = () => (clearTimeout(timer), resolve(null))
    image.src = url
  })
}

/** Repeats what there is to fill the grid. Top album goes second so it isn't behind the heading. */
export function backdropOrder<T>(covers: T[]): T[] {
  return [1, 0, 3, 2].map((i) => covers[i % covers.length]!)
}

/** Used when someone's own covers can't give a colour that stands apart from the other person's. */
const SPARE_ACCENTS = [FALLBACK_ACCENT, '#5cc4ff', '#ff8f7d']
/** Degrees of hue between two people's colours, so they're easy to tell apart. */
const MIN_HUE_GAP = 45

/**
 * The strongest colour in the covers, lightened until it stands out on a dark background.
 * Pass the other person's colour to get one that can't be mistaken for it.
 */
export function pickAccent(images: HTMLImageElement[], avoid?: string): string {
  const size = 40
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const found: { score: number; hue: number; saturation: number }[] = []
  for (const image of images) {
    ctx.drawImage(image, 0, 0, size, size)
    const { data } = ctx.getImageData(0, 0, size, size)
    const bins = new Map<number, [count: number, r: number, g: number, b: number]>()
    for (let i = 0; i < data.length; i += 4) {
      const key = ((data[i]! >> 5) << 6) | ((data[i + 1]! >> 5) << 3) | (data[i + 2]! >> 5)
      const bin = bins.get(key) ?? [0, 0, 0, 0]
      bins.set(key, [bin[0] + 1, bin[1] + data[i]!, bin[2] + data[i + 1]!, bin[3] + data[i + 2]!])
    }
    for (const [count, ...sums] of bins.values()) {
      const rgb = sums.map((s) => s / count / 255) as Rgb
      const max = Math.max(...rgb)
      const chroma = max - Math.min(...rgb)
      const share = count / (size * size)
      if (chroma < 0.25 || share < 0.01) continue
      found.push({ score: chroma * Math.sqrt(share), hue: hueOf(rgb), saturation: Math.min(0.95, Math.max(0.65, chroma / max)) })
    }
  }
  const apart = (hue: number) => !avoid || hueGap(hue, hueOf(fromHex(avoid))) >= MIN_HUE_GAP
  const best = found.sort((a, b) => b.score - a.score).find((c) => apart(c.hue))
  const spare = SPARE_ACCENTS.find((c) => apart(hueOf(fromHex(c))))!
  if (!best) return spare
  for (let lightness = 0.55; lightness < 0.9; lightness += 0.03) {
    const rgb = hslToRgb(best.hue, best.saturation, lightness)
    if (luminance(rgb) >= 0.3) return `#${rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`
  }
  return spare
}

const fromHex = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))

function hueOf([r, g, b]: Rgb): number {
  const max = Math.max(r, g, b)
  const chroma = max - Math.min(r, g, b)
  if (!chroma) return 0
  const hue = max === r ? ((g - b) / chroma) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
  return (hue * 60 + 360) % 360
}

type Rgb = [number, number, number]

function hslToRgb(h: number, s: number, l: number): Rgb {
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [channel(0), channel(8), channel(4)]
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Draws the covers as one soft blur. Canvas blur filters don't work in every browser, so
 * this blurs a tiny version by hand and lets scaling it up do the rest.
 */
export function blurredCovers(images: HTMLImageElement[], width: number, height: number): HTMLCanvasElement {
  const w = 96
  const h = Math.round((w * height) / width)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  for (const [i, image] of backdropOrder(images).entries()) {
    // Slightly oversized, so the edges of the page aren't all one cover's border.
    const side = { w: w * 0.62, h: h * 0.62 }
    ctx.drawImage(image, i % 2 ? w - w * 0.5 : w * 0.5 - side.w, i > 1 ? h * 0.5 : h * 0.5 - side.h, side.w, side.h)
  }
  const pixels = ctx.getImageData(0, 0, w, h)
  saturate(pixels.data, 1.9)
  for (let pass = 0; pass < 3; pass++) {
    boxBlur(pixels.data, w, h, 8, 1, w)
    boxBlur(pixels.data, h, w, 8, w, 1)
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

function saturate(data: Uint8ClampedArray, amount: number): void {
  for (let i = 0; i < data.length; i += 4) {
    const grey = 0.213 * data[i]! + 0.715 * data[i + 1]! + 0.072 * data[i + 2]!
    for (let c = 0; c < 3; c++) data[i + c] = grey + (data[i + c]! - grey) * amount
  }
}

/** Averages each pixel with its neighbours along one direction, repeating the edge pixels. */
function boxBlur(data: Uint8ClampedArray, length: number, lines: number, radius: number, step: number, lineStep: number): void {
  const copy = data.slice()
  for (let line = 0; line < lines; line++)
    for (let c = 0; c < 3; c++) {
      const at = (i: number) => copy[(line * lineStep + Math.min(length - 1, Math.max(0, i)) * step) * 4 + c]!
      let sum = 0
      for (let i = -radius; i <= radius; i++) sum += at(i)
      for (let i = 0; i < length; i++) {
        data[(line * lineStep + i * step) * 4 + c] = sum / (radius * 2 + 1)
        sum += at(i + radius + 1) - at(i - radius)
      }
    }
}

/** The colours on screen now, so a saved image matches the page. Empty on the yellow page. */
export function pageAccents(): string[] {
  const root = document.documentElement
  if (!root.classList.contains('covered')) return []
  return ['--red', '--other'].map((name) => root.style.getPropertyValue(name)).filter(Boolean)
}

/** How long to wait for covers before settling for yellow. */
const HOLD_MS = 2500

export interface CoverTheme {
  /** False while a report would have to change colour on screen, so it can be held back. */
  ready: boolean
  /** The covers to blur behind the page, for each person. Empty keeps the standard yellow. */
  sides: string[][]
}

/**
 * Colours the page from the first few covers of one person, or of two side by side. The
 * previous look stays up until the next one has loaded. Pass null for the plain yellow page.
 */
export function useCoverTheme(people: { image?: string }[][] | null): CoverTheme {
  const key =
    people && JSON.stringify(people.map((albums) => albums.flatMap((a) => a.image ?? []).slice(0, BACKDROP_COVERS)))
  const [theme, setTheme] = useState<{ key: string | null; sides: string[][] }>({ key: null, sides: [] })

  // Before the browser paints, so the homepage never shows a frame in a report's colours.
  useLayoutEffect(() => {
    const root = document.documentElement
    const apply = (sides: HTMLImageElement[][]) => {
      const covered = sides.some((images) => images.length)
      root.classList.toggle('covered', covered)
      root.style.removeProperty('--other')
      if (covered) {
        const accent = pickAccent(sides[0]!)
        root.style.setProperty('--red', accent)
        if (sides[1]) root.style.setProperty('--other', pickAccent(sides[1], accent))
      } else root.style.removeProperty('--red')
      setTheme({ key, sides: covered ? sides.map((images) => images.map((i) => i.src)) : [] })
    }
    const urls = key ? (JSON.parse(key) as string[][]) : []
    if (!urls.some((side) => side.length)) return apply([])
    let cancelled = false
    const load = (side: string[]) => Promise.all(side.map((url) => loadImage(url, HOLD_MS)))
    void Promise.all(urls.map(load)).then((loaded) => {
      if (!cancelled) apply(loaded.map((side) => side.filter((i) => i !== null)))
    })
    return () => {
      cancelled = true
    }
  }, [key])

  return { ready: theme.key === key || theme.sides.length > 0, sides: theme.sides }
}
