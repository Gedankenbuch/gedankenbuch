/**
 * Collections inside other collections. A page names the pages it belongs to
 * (`partOf`), of any kind and any number. Two devices can each add a link that
 * together make a circle, so nothing here relies on there being none.
 */
import type { Page } from '@/types/page'

/** The pages directly inside each page, by its id. */
export function childrenByParent(pages: Page[]): Map<string, Page[]> {
  const found = new Map<string, Page[]>()
  for (const page of pages) {
    for (const parent of new Set(page.partOf)) {
      if (parent === page._id) continue
      const list = found.get(parent)
      if (list) list.push(page)
      else found.set(parent, [page])
    }
  }
  return found
}

/** The ids given and all that `next` leads to from them, each once. */
export function reachable(ids: string[], next: (id: string) => string[]): Set<string> {
  const found = new Set(ids)
  // A set also visits what is added while going through it
  for (const id of found) for (const other of next(id)) found.add(other)
  return found
}
