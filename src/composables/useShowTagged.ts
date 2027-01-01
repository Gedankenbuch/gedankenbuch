import { nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useEntriesStore } from '@/stores/entries'
import { editSession } from '@/utils/editSession'
import { overlayStack } from '@/utils/overlayStack'

/** Shows the entries that have a tag, and only them, in the timeline. */
export function useShowTagged(): (tag: string) => Promise<void> {
  const router = useRouter()
  const entriesStore = useEntriesStore()

  return async (tag) => {
    // Loading other entries would drop unsaved text
    if (!(await editSession.leave())) return
    // The panel beside a grid would cover them
    if (!(await overlayStack.close('timeline-sidepanel'))) return
    await overlayStack.historySettled()
    // Not clearFilters(): it would load the whole diary first
    entriesStore.$patch({
      textFilter: null,
      favoritesOnly: false,
      lockedOnly: false,
      searchOpen: false,
    })
    entriesStore.setTagFilter([tag])
    const { name, hash } = router.currentRoute.value
    if (name !== 'timeline' || hash) await router.push({ name: 'timeline' })
    await nextTick()
    window.scrollTo({ top: 0 })
  }
}
