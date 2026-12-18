import { useEffect, useId, useRef, useState } from 'react'
import type { EraAlbum } from '../shared/api.ts'
import { Cover } from './Cover.tsx'
import { eraName, percent, possessive } from './format.ts'
import { albumUrl, artistUrl } from './lastfmLinks.ts'
import { Out } from './Out.tsx'

const compact = new Intl.NumberFormat('en', { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 3 })

/** Says which year stands in for a late-career album, and explains why on hover, focus or tap. */
export function HeydayChip({ album }: { album: EraAlbum }) {
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const open = hovered || pinned
  const { heyday, released } = album

  useEffect(() => {
    if (!open) return
    const close = () => {
      setHovered(false)
      setPinned(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    // It has links inside, so only pressing or tabbing somewhere else closes it.
    const onElsewhere = (e: Event) => !root.current?.contains(e.target as Node) && close()
    addEventListener('keydown', onKey)
    addEventListener('pointerdown', onElsewhere)
    addEventListener('focusin', onElsewhere)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('pointerdown', onElsewhere)
      removeEventListener('focusin', onElsewhere)
    }
  }, [open])

  // Fetched ahead of time, so the cover is there the moment the tooltip opens.
  useEffect(() => {
    if (heyday?.image) new Image().src = heyday.image
  }, [heyday?.image])

  if (!released) return null
  if (!heyday) return <span className="chip">heyday {album.year}</span>
  return (
    <span
      ref={root}
      className="heyday"
      // Touch counts as a tap, not a hover, or the tooltip would open and close at once.
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
    >
      <button
        type="button"
        className="chip"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setPinned((p) => !p)}
      >
        heyday {album.year}
      </button>
      {open && (
        <span className="why" id={id}>
          <span className="lead">
            <Out href={albumUrl(album.artist, heyday.topTitle)} decorative>
              <Cover title={heyday.topTitle} artist={album.artist} image={heyday.image} />
            </Out>
            <span>
              <strong>Heyday: {eraName({ start: heyday.from, end: heyday.to })}</strong>
              <em><Out href={albumUrl(album.artist, heyday.topTitle)}>{heyday.topTitle}</Out></em>
              {heyday.topYear} · {compact.format(heyday.topPlays)} plays
            </span>
          </span>
          <span>
            {percent(heyday.share)} of plays for <Out href={artistUrl(album.artist)}>{possessive(album.artist)}</Out> top albums on Last.fm are from these years.{' '}
            <em><Out href={albumUrl(album.artist, album.title)}>{album.title}</Out></em> came out {released - heyday.to} years later, so we used {album.year}, the middle of
            the heyday by plays.
          </span>
        </span>
      )}
    </span>
  )
}
