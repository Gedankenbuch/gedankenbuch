import { CHANGE_TYPES, changelog, mergeChangelog, type ChangelogPart } from './changelog'

/** The content of version.json, see vite.config.ts */
export interface Release {
  version: string
  /** Its newest changes. Empty for versions from before they were added to the file. */
  changelog: ChangelogPart[]
}

const isPart = (part: ChangelogPart) =>
  typeof part?.date === 'string' && Array.isArray(part.changes)

/** Null if the answer is something else, such as the start page for an unknown address. */
export function parseRelease(answer: unknown): Release | null {
  const { version, changelog } = (answer ?? {}) as Partial<Release>
  if (typeof version !== 'string') return null
  const parts = Array.isArray(changelog) ? changelog.filter(isPart) : []
  return {
    version,
    changelog: parts.map(({ date, changes }) => ({
      date,
      // A later version may know other types
      changes: changes.filter((change) => CHANGE_TYPES.includes(change?.type)),
    })),
  }
}

/** Null if the server has no answer, or can't be reached. */
export async function readRelease(address: string): Promise<Release | null> {
  try {
    const response = await fetch(address, { cache: 'no-store' })
    return response.ok ? parseRelease(await response.json()) : null
  } catch {
    return null
  }
}

/** The changes of a newer version that this one doesn't have yet. */
export function changesSince(newer: ChangelogPart[], own = changelog): ChangelogPart[] {
  const known = new Set(own.flatMap((part) => part.changes.map((change) => change.en)))
  return mergeChangelog(newer)
    .map(({ date, changes }) => ({ date, changes: changes.filter((c) => !known.has(c.en)) }))
    .filter((part) => part.changes.length)
}
