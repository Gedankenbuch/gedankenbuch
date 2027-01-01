import { computed, type ComputedRef } from 'vue'
import { parse } from 'xksuid'
import { useEntriesStore } from '@/stores/entries'
import { usePagesStore } from '@/stores/pages'
import { PAGE_NAMESPACE } from '@/types/page'
import type { KnownTag } from '@/utils/tags'

/** When a page was made, which its id tells. */
function createdAt(id: string): number {
  try {
    return parse(id.slice(PAGE_NAMESPACE.length)).ts.getTime()
  } catch {
    return -Infinity
  }
}

/**
 * Every tag there is, on entries or on a collection: the most used first, to
 * look something up, or the last used first, to tag what is being written.
 */
export function useKnownTags(order: 'count' | 'recent' = 'count'): {
  /** Those to offer: without the tags of locked collections */
  tags: ComputedRef<KnownTag[]>
  /** All of them, to find out whether a tag exists */
  names: ComputedRef<string[]>
  /** Reads the tags and collections, for a list that is about to be needed. */
  load: () => void
} {
  const entriesStore = useEntriesStore()
  const pagesStore = usePagesStore()

  // A new collection's tag may not be on any entry yet
  const names = computed(() => {
    const all = [...new Set([...entriesStore.allTags, ...pagesStore.tags])]
    if (order === 'count') return all
    const lastUsed = new Map(
      all.map((name) => {
        const page = pagesStore.byTag.get(name)
        const used = entriesStore.tagLastUsed.get(name)
        // A collection without entries was probably made to add some now
        return [name, used ?? (page ? createdAt(page._id) : -Infinity)]
      }),
    )
    // Not a difference, which is NaN for two that were never used
    const rank = (a: number, b: number) => (a === b ? 0 : a > b ? -1 : 1)
    return all.sort((a, b) => rank(lastUsed.get(a)!, lastUsed.get(b)!))
  })
  const tags = computed(() =>
    names.value
      .filter((name) => !pagesStore.isTagHidden(name))
      .map((name) => {
        const page = pagesStore.byTag.get(name)
        return { name, kind: page?.kind, title: page?.title }
      }),
  )

  function load(): void {
    void entriesStore.loadAllTags()
    pagesStore.preload()
  }

  return { tags, names, load }
}
