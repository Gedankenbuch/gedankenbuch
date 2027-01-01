/**
 * Groups sort the collections of one kind under headings in the overview, such
 * as "Family" and "Work". A group is only a name that collections have in
 * common: it exists as long as one of them has it.
 */
import { PAGE_KINDS, type Page } from '@/types/page'
import { findTag, isSameTag } from './tags'

/** Journeys are sorted by time alone. */
export const canHaveGroup = (kind: string): boolean => kind !== 'journey'

/** Kinds from a newer version of the app are among "other". */
const listedKind = (kind: string) => PAGE_KINDS.find((k) => k === kind) ?? 'other'

/** The groups that collections of the kind have, by name. */
export function groupNames(pages: Page[], kind: string, locale: string): string[] {
  const names: string[] = []
  for (const page of pages) {
    if (!page.group || listedKind(page.kind) !== listedKind(kind)) continue
    if (!findTag(page.group, names)) names.push(page.group)
  }
  return names.sort((a, b) => a.localeCompare(b, locale))
}

/** The group that was typed: "family" is the existing "Family". */
export function groupCalled(typed: string, names: string[]): string {
  const name = typed.trim()
  return findTag(name, names) ?? name
}

export interface PageGroup {
  /** Not set for the collections without a group */
  name?: string
  pages: Page[]
}

/**
 * The collections by group, those without one last. They keep their order
 * within it. `groupOf` tells the group of a page, if it should show.
 */
export function pagesByGroup(
  pages: Page[],
  locale: string,
  groupOf: (page: Page) => string | undefined = (page) => page.group,
): PageGroup[] {
  const groups: Required<PageGroup>[] = []
  const rest: Page[] = []
  for (const page of pages) {
    const name = groupOf(page)
    const group = name && groups.find((g) => isSameTag(g.name, name))
    if (group) group.pages.push(page)
    else if (name) groups.push({ name, pages: [page] })
    else rest.push(page)
  }
  groups.sort((a, b) => a.name.localeCompare(b.name, locale))
  return rest.length ? [...groups, { pages: rest }] : groups
}
