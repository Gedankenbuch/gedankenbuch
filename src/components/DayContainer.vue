<template>
  <div class="day-container" key="date">
    <!-- Day header -->
    <div class="day-header">
      <h4>{{ formattedDate }}</h4>
      <button v-if="!hideAdd" type="button" data-test="add-on-day" @click="addEntry(date)" class="add-on-day tap-target p-1 -mr-1 pointer-coarse:-mr-3" :title="$t('common.addEntry')" :aria-label="$t('common.addEntry')">
        <PlusIcon />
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
import { PlusIcon } from '@heroicons/vue/24/outline'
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
  margin-inline: var(--entry-margin, 0.625rem);
  @apply relative;
}
.day-container:not(:first-child) {
  @apply mt-15;
}

.day-header {
  /* Scrolls away: the line that sticks at the top of an entry then has the day */
  @apply flex items-center justify-between h-11 text-xl font-thin;
  @apply border-b border-gray-300 dark:border-neutral-600;
}

/* Always at the same place, in line with the icons of the entries */
.add-on-day {
  @apply opacity-40 transition-opacity;
}
.day-container:hover .add-on-day,
.add-on-day:focus-visible {
  @apply opacity-90;
}
@media (hover: none) {
  .add-on-day {
    @apply opacity-90;
  }
}
</style>
