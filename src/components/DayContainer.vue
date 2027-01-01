<template>
  <div class="day-container" key="date">
    <!-- Day header -->
    <div class="day-header">
      <h4 class="inline">{{ formattedDate }}</h4>
      <button v-if="!hideAdd" data-test="add-on-day" @click="addEntry(date)" class="align-text-bottom ml-2 opacity-10 hover:opacity-80 pointer-coarse:opacity-80" :aria-label="$t('common.addEntry')">
        <PlusCircleIcon />
      </button>
    </div>

    <!-- Entries for this day -->
    <div class="day-entries mt-2">
        <EntryItem
          v-for="entry in entries"
          :key="entry._id"
          :id="entryDomId(entry._id)"
          :entry="entry"
          :force-expanded="!!entriesStore.textFilter || entry._id === entriesStore.expandedEntryId"
          @activate="setActiveEntry"
          @deactivate="clearActiveEntry"
        />
      </div>
    </div>
  </template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { locale } = useI18n()
import { useEntriesStore } from '../stores/entries'
import { useAddEntry } from '@/composables/useAddEntry'
import EntryItem from './Entry.vue'
import type { Entry } from '../types'
import { PlusCircleIcon } from '@heroicons/vue/24/outline'
import { entryDomId } from '@/utils/entryDomId'
import { localDay } from '@/utils/localDate'
import { isHoldingEntry } from '@/utils/scrollToEntry'

const props = defineProps<{
  date: string
  entries: Entry[]
  /** Without the button for a new entry on this day */
  hideAdd?: boolean
}>()

const entriesStore = useEntriesStore()
const addEntry = useAddEntry()

// Format the date for display
const formattedDate = computed(() => {
  if (!props.date) return ''
  return localDay(props.date).toLocaleDateString(locale.value, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
})

// Set the active entry, unless the timeline just jumped to one: a short entry
// has others in view below it
const setActiveEntry = (id: string): void => {
  if (isHoldingEntry()) return
  entriesStore.setActiveEntry(id)
}

// Clear the active entry
const clearActiveEntry = (id: string): void => {
  if (entriesStore.activeEntryId === id && !isHoldingEntry()) {
    entriesStore.clearActiveEntry()
  }
}
</script>

<style scoped>
@reference "../assets/main.css";

.day-container {
  scroll-margin-top: var(--sticky-top, 0px);
  @apply relative mx-2.5;
}
.day-container:not(:first-child) {
  @apply mt-15;
}

.day-header {
  /* Below what sticks on the page already, see --sticky-top in PageView */
  top: calc(var(--sticky-top, 0px) + env(safe-area-inset-top, 0px));
  @apply bg-[var(--color-background-mute)]; /* backdrop-blur-sm; */
  @apply sticky z-10 px-0 py-2 mb-2 h-10 text-xl border-b-1 border-neutral-700 font-thin;
}
</style>
