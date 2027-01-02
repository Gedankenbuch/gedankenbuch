import { nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { useEntriesStore } from '@/stores/entries'
import { editSession } from '@/utils/editSession'
import { startedEntries } from '@/utils/startedEntries'
import { newEntryTime } from '@/utils/entryTime'

let adding = false

/**
 * Creates an entry and opens it for writing, from any page: for now, or for
 * another day (YYYY-MM-DD, local) without a time.
 */
export function useAddEntry(): (day?: string) => Promise<void> {
  const router = useRouter()
  const entriesStore = useEntriesStore()

  return async (day) => {
    // A second key press or click while the first is still saving
    if (adding) return
    adding = true
    try {
      // Don't drop another entry's unsaved text
      if (!(await editSession.leave())) return
      if (router.currentRoute.value.name !== 'timeline') {
        await router.push({ name: 'timeline' })
        await nextTick()
      }
      const entry = await entriesStore.addEntry({ ...newEntryTime(day), title: '', content: '' })
      startedEntries.add(entry._id)
      entriesStore.editRequestId = entry._id
    } catch (error) {
      console.error('Failed to add new entry:', error)
    } finally {
      adding = false
    }
  }
}
