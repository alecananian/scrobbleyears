export const percent = (share: number) => {
  const value = share * 100
  return value > 0 && value < 1 ? 'under 1%' : `${Math.round(value)}%`
}

export const eraName = (era: { start: number; end: number }) => `${era.start}–${era.end}`

export const possessive = (name: string) => `${name}${/s$/i.test(name) ? '’' : '’s'}`
