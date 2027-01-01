export const ENTRY_DOM_ID_PREFIX = 'E-'
const ENTRY_PREFIX = 'entries/'

export function entryDomId(entryId: string): string {
  const safeId = entryId.startsWith(ENTRY_PREFIX)
    ? entryId.slice(ENTRY_PREFIX.length)
    : entryId
  return ENTRY_DOM_ID_PREFIX + safeId
}

export function entryIdFromDomId(domId: string): string {
  const id = domId.slice(ENTRY_DOM_ID_PREFIX.length)
  return ENTRY_PREFIX + id
}

/** The element showing an entry in the timeline: its card in the grid, or the entry itself. */
export function findShownEntry(entryId: string): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>(`.entry-card[data-entry-id="${CSS.escape(entryId)}"]`) ??
    document.getElementById(entryDomId(entryId))
  )
}
