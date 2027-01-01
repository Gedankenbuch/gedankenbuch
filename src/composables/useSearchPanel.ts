import { computed, nextTick, type ComputedRef } from 'vue'
import { useRouter } from 'vue-router'
import { useEntriesStore } from '@/stores/entries'
import { overlayStack } from '@/utils/overlayStack'

export const SEARCH_INPUT_ID = 'diary-search'
export const SIDE_PANEL = 'timeline-sidepanel'

/** Opens and closes the search panel from any page. */
export function useSearchPanel(): {
  openSearch: () => Promise<void>
  toggleSearch: () => Promise<void>
  /** Whether a search or filter hides part of the timeline */
  isFiltered: ComputedRef<boolean>
} {
  const router = useRouter()
  const entriesStore = useEntriesStore()

  async function openSearch(): Promise<void> {
    // The grid's side panel covers the search panel
    if (!(await overlayStack.close(SIDE_PANEL))) return
    entriesStore.searchOpen = true
    // The search panel is part of the timeline page
    if (router.currentRoute.value.name !== 'timeline') {
      const failure = await router.push({ name: 'timeline' })
      // Stayed on the page to keep writing: don't surprise with search later
      if (failure) {
        entriesStore.searchOpen = false
        return
      }
    }
    await nextTick()
    const input = document.getElementById(SEARCH_INPUT_ID) as HTMLInputElement | null
    input?.focus()
    input?.select()
  }

  async function toggleSearch(): Promise<void> {
    // Search can still be open from before when another page is showing
    if (entriesStore.searchOpen && router.currentRoute.value.name === 'timeline') {
      entriesStore.searchOpen = false
      return
    }
    await openSearch()
  }

  return { openSearch, toggleSearch, isFiltered: computed(() => entriesStore.isFiltered) }
}
