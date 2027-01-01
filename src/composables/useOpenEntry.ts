import { useRouter } from 'vue-router'
import { useConfigStore } from '@/stores/config'
import { useEntriesStore } from '@/stores/entries'
import { entryDomId } from '@/utils/entryDomId'

/** Ways into the timeline from a page that lists entries. */
export function useOpenEntry() {
  const router = useRouter()
  const entriesStore = useEntriesStore()
  const configStore = useConfigStore()

  /** Shows one entry in its place in the whole diary. */
  async function openEntry(id: string): Promise<void> {
    if (entriesStore.isFiltered) {
      // Not clearFilters(): it loads the newest entries, which could finish
      // after the jump and replace what it loaded
      entriesStore.$patch({
        textFilter: null,
        favoritesOnly: false,
        lockedOnly: false,
        filterTags: [],
      })
      entriesStore.resetIndexState()
    }
    entriesStore.expandedEntryId = id
    await entriesStore.jumpToEntry(id)
    if (configStore.timelineViewMode === 'cards') {
      // The grid has nothing to scroll to; the timeline opens its side panel
      entriesStore.requestedEntryId = id
      await router.push({ name: 'timeline' })
    } else {
      await router.push({ name: 'timeline', hash: '#' + entryDomId(id) })
    }
  }

  return { openEntry }
}
