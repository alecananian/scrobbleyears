import { useState } from 'react'

const COLORS = ['ink', 'red', 'blue'] as const

/** A plain sleeve for albums without art. The color stays the same for each artist. */
export function sleeve({ title, artist }: { title: string; artist: string }) {
  const hash = [...artist].reduce((sum, c) => sum + c.codePointAt(0)!, 0)
  return {
    color: COLORS[hash % COLORS.length]!,
    initial: [...title.replace(/[^\p{L}\p{N}]/gu, '')][0]?.toUpperCase() ?? '♪',
  }
}

export function Cover({ title, artist, image }: { title: string; artist: string; image?: string }) {
  const [broken, setBroken] = useState(false)
  if (image && !broken) return <img className="cover" src={image} alt="" decoding="sync" onError={() => setBroken(true)} />
  const { color, initial } = sleeve({ title, artist })
  return (
    <span className="cover" aria-hidden="true" style={{ background: `var(--${color})` }}>
      {initial}
    </span>
  )
}
