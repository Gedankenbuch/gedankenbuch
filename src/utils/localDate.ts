/** The day a moment falls on where the user is, as YYYY-MM-DD. */
export function localDateKey(at: number | Date): string {
  const d = typeof at === 'number' ? new Date(at) : at
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

/** The start of a YYYY-MM-DD day where the user is. */
export function localDay(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}
