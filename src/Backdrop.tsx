import { useEffect, useState } from 'react'
import { backdropOrder } from './coverTheme.ts'

/** Matches the fade in styles.css. */
const FADE_MS = 1600

/**
 * The listener's own covers, blurred behind the whole page, or two people's side by side.
 * New covers fade in over the old ones. An empty list clears the page at once, since that
 * means leaving the report.
 */
export function Backdrop({ sides }: { sides: string[][] }) {
  const key = sides.length ? JSON.stringify(sides) : ''
  const [layers, setLayers] = useState<string[]>([])

  useEffect(() => {
    if (!key) return setLayers([])
    setLayers((l) => [...l.filter((k) => k !== key).slice(-1), key])
    const timer = setTimeout(() => setLayers([key]), FADE_MS)
    return () => clearTimeout(timer)
  }, [key])

  if (!key) return null
  return (
    <div className="backdrop" aria-hidden="true">
      {layers.map((layer) => (
        <div key={layer} className="layer">
          {(JSON.parse(layer) as string[][]).map((covers, side) => (
            <div key={side} className="side">
              <div className="blur">
                {covers.length > 0 &&
                  backdropOrder(covers).map((url, i) => <img key={i} src={url} crossOrigin="anonymous" alt="" />)}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
