<template>
  <SearchDrawer
    v-if="entriesStore.searchOpen"
    @close="entriesStore.toggleSearch()"
    @open="openResult"
    @read="readResults"
  />
  <Timeline ref="timeline" />
</template>

<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef } from 'vue'
import Timeline from '../components/Timeline.vue'
import SearchDrawer from '../components/SearchDrawer.vue'
import { useEntriesStore } from '@/stores/entries'
import { useSearchStore } from '@/stores/search'
import { editSession } from '@/utils/editSession'

const entriesStore = useEntriesStore()
const timeline = useTemplateRef<InstanceType<typeof Timeline>>('timeline')

// Coming from a page that lists entries
onMounted(async () => {
  const id = entriesStore.requestedEntryId
  if (!id) return
  entriesStore.requestedEntryId = null
  await timeline.value?.showEntry(id)
})

async function openResult(id: string) {
  // Showing the entry can replace the loaded ones, including one being edited
  if (!(await editSession.leave())) return
  // Close first: the panel's height would shift the entry after scrolling
  entriesStore.searchOpen = false
  await nextTick()
  // The search may have moved on since the timeline was filtered
  if (entriesStore.textFilter && !entriesStore.textFilter.entries.some((e) => e.id === id)) {
    await entriesStore.setTextFilter(null)
  }
  await timeline.value?.showEntry(id)
}

async function readResults() {
  if (!(await editSession.leave())) return
  entriesStore.searchOpen = false
  await useSearchStore().showInTimeline()
  window.scrollTo({ top: 0 })
}
</script>
