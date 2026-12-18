/** Record grooves drawn as tree rings, one per year. Also in public/icon.svg, which needs its own copy. */
export function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="36" height="36" aria-hidden="true">
      <path d="M16 1.5c5-.3 9.6 2 12.2 6.2 2.5 4.1 2.9 9.3.6 13.7-2.4 4.8-7.2 8.9-12.8 9-5.5.1-10.5-3.2-13-8C.7 17.8 1.2 12.3 4 8 6.7 4 11 1.8 16 1.5Z" fill="var(--ink)" />
      <g fill="none" stroke="var(--sun)" strokeWidth="1.3">
        <ellipse cx="15.6" cy="16.3" rx="10.4" ry="10" />
        <ellipse cx="15" cy="16.8" rx="6.9" ry="6.5" />
      </g>
      <circle cx="14.4" cy="17.2" r="3.2" fill="var(--red)" />
    </svg>
  )
}
