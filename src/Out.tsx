import type { ReactNode } from 'react'

/** A link out to Last.fm, in a new window so the report stays open. */
export function Out({ href, className = '', children, decorative }: {
  href: string
  className?: string
  children: ReactNode
  /** For artwork beside a text link to the same page, so it isn't announced or tabbed to twice. */
  decorative?: boolean
}) {
  return (
    <a
      className={`out ${className}`}
      href={href}
      target="_blank"
      rel="noopener"
      tabIndex={decorative ? -1 : undefined}
      aria-hidden={decorative}
    >
      {children}
    </a>
  )
}
