import { nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useEntriesStore } from '@/stores/entries'
import { editSession } from '@/utils/editSession'

/**
 * Goes to the newest entry of the whole diary, from any page and any part of
 * the timeline. Search and filters are cleared, since they can hide it.
 */
export function useShowNewest(): () => Promise<void> {
  const router = useRouter()
  const entriesStore = useEntriesStore()

  return async () => {
    // Loading other entries would drop unsaved text
    if (!(await editSession.leave())) return
    entriesStore.searchOpen = false
    await entriesStore.showNewest()
    const { name, hash } = router.currentRoute.value
    if (name !== 'timeline' || hash) await router.push({ name: 'timeline' })
    await nextTick()
    window.scrollTo({ top: 0 })
  }
}
