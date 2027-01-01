export const CHANGE_TYPES = ['new', 'improved', 'fixed'] as const
export type ChangeType = (typeof CHANGE_TYPES)[number]

export interface Change {
  type: ChangeType
  en: string
  de: string
}

/** A day (2026-12-26), or a month (2025-09) for the early changes */
export interface ChangelogPart {
  date: string
  changes: Change[]
}

/**
 * Joins the files in src/changelog into one list, newest first. Several files
 * can share a date, because each pull request adds a file of its own.
 */
export function mergeChangelog(parts: ChangelogPart[]): ChangelogPart[] {
  const byDate = new Map<string, Change[]>()
  for (const { date, changes } of parts) {
    byDate.set(date, [...(byDate.get(date) ?? []), ...changes])
  }
  return [...byDate]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, changes]) => ({
      date,
      changes: changes.sort((a, b) => CHANGE_TYPES.indexOf(a.type) - CHANGE_TYPES.indexOf(b.type)),
    }))
}

const files = import.meta.glob<ChangelogPart>('../changelog/*.json', {
  eager: true,
  import: 'default',
})

export const changelog = mergeChangelog(Object.values(files))
