<!-- eslint-disable vue/multi-word-component-names -->
<template>
  <div
    ref="timelineEl"
    class="timeline diary-font on-page-background"
    :class="{ 'as-sheet': configStore.timelineViewMode === 'list' }"
  >
    <!-- App.vue shows the box that asks for the passphrase -->
    <template v-if="!entriesStore.hideEntries">
      <!-- Filtered to the results of a text search -->
      <div
        v-if="entriesStore.textFilter"
        class="flex items-center gap-3 px-4 py-2 text-sm bg-blue-50 dark:bg-blue-900/30 text-gray-800 dark:text-gray-100"
        data-test="text-filter"
      >
        <span class="min-w-0 flex-1 break-words" role="status">
          <template v-if="entriesStore.textFilter.short">
            {{ $t('search.short.filter') }}
            <template v-if="entriesStore.textFilter.query">· </template>
          </template>
          <template v-if="entriesStore.textFilter.query">
            {{ $t('search.readingResults', { query: entriesStore.textFilter.query }) }}
          </template>
          <template v-if="entriesStore.indexFullyLoaded">
            ·
            {{
              $t(
                'search.results',
                { n: entriesStore.entryIndex.length },
                entriesStore.entryIndex.length,
              )
            }}
          </template>
        </span>
        <button
          type="button"
          class="btn-secondary shrink-0"
          data-test="text-filter-clear"
          @click="clearTextFilter"
        >
          {{ $t('search.showAll') }}
        </button>
      </div>

      <!-- Filtered to tags, unless the search panel already shows them -->
      <div
        v-if="
          entriesStore.filterTags.length > 0 && !entriesStore.searchOpen && !entriesStore.textFilter
        "
        class="flex items-center gap-3 px-4 py-2 text-sm bg-blue-50 dark:bg-blue-900/30 text-gray-800 dark:text-gray-100"
        data-test="tag-filter"
      >
        <span class="min-w-0 flex-1 break-words" role="status">
          {{ $t('pages.readingTag', { tag: entriesStore.filterTags.join(', ') }) }}
          <template v-if="entriesStore.indexFullyLoaded">
            ·
            {{
              $t(
                'pages.entryCount',
                { n: entriesStore.entryIndex.length },
                entriesStore.entryIndex.length,
              )
            }}
          </template>
        </span>
        <button
          type="button"
          class="btn-secondary shrink-0"
          data-test="tag-filter-clear"
          @click="clearTagFilter"
        >
          {{ $t('search.showAll') }}
        </button>
      </div>

      <!-- Loading state -->
      <div v-if="entriesStore.loading && entriesStore.entries.length === 0" class="text-center py-8">
        <p class="text-text-light">{{ $t('common.loading') }}</p>
      </div>

      <!-- Error state -->
      <div v-else-if="entriesStore.error" class="text-center py-8">
        <p class="text-red-500">{{ entriesStore.error }}</p>
        <button @click="() => entriesStore.loadEntries()" class="btn-secondary mt-4">
          {{ $t('common.tryAgain') || 'Try Again' }}
        </button>
      </div>

      <!-- Empty state (Filtered) -->
      <div
        v-else-if="
          entriesStore.entries.length === 0 &&
          (entriesStore.favoritesOnly ||
            entriesStore.lockedOnly ||
            entriesStore.filterTags.length > 0 ||
            entriesStore.textFilter)
        "
        class="text-center py-12"
      >
        <p class="text-text-light mb-4">
          {{
            $t('common.noEntriesFoundMatchingFilters') || 'No entries found matching your filters.'
          }}
        </p>
        <button @click="entriesStore.clearFilters()" class="btn-secondary">
          {{ $t('common.clearFilters') || 'Clear Filters' }}
        </button>
      </div>

      <!-- Empty state (No Entries) -->
      <div
        v-else-if="Object.keys(entriesByDate).length === 0"
        class="text-center py-12"
      >
        <p class="text-text-light mb-4">
          {{ $t('timeline.noEntriesYet') || 'No entries yet. Start writing your first entry!' }}
        </p>
        <button @click="addNewEntry" class="btn-primary not-prose m-5">
          {{ $t('timeline.createFirstEntry') || 'Create First Entry' }}
        </button>
      </div>

      <BackupHint />

      <!-- Daily Prompt CTA -->
      <DailyPrompt
        v-if="canAsk"
        :view-mode="configStore.timelineViewMode"
        :about="promptAbout"
        :show-day="!(localDateKey(now) in entriesByDate)"
        @create="addNewEntry"
        @dismiss="configStore.dismissDailyPrompt(today)"
      />
      <PhotoDays
        v-if="photoDays.length > 0 && configStore.immichAuth"
        :auth="configStore.immichAuth"
        :days="photoDays"
        :below-prompt="canAsk"
        @dismiss="configStore.dismissDailyPrompt(today)"
      />

      <OnThisDayDrawer
        v-if="lockStore.showOnThisDay"
        v-model:height="bannerHeight"
        @view-all="viewOnThisDay"
      />

      <OnThisDayModal
        :model-value="showOnThisDayModal"
        @update:model-value="showOnThisDayModal = $event"
      />

      <!-- Timeline content -->
      <div
        v-if="configStore.timelineViewMode === 'list'"
        class="timeline-content"
        :style="belowBanner"
      >
        <DayContainer
          v-for="(entries, date) in entriesByDate"
          :key="date"
          :date="date"
          :entries="entries"
          :data-date="date"
        />
      </div>

      <!-- Grid content -->
      <div v-else class="grid-content pb-20" :style="belowBanner">
        <div v-for="(entries, monthKey) in entriesByMonth" :key="monthKey" class="mb-8">
          <!-- Sticky Month Header -->
          <div
            class="flex items-center justify-between sticky top-[var(--sticky-top,0px)] z-10 bg-[var(--color-background-mute)]/95 backdrop-blur-sm px-4 py-3 border-b border-gray-200 dark:border-gray-700 mb-4 shadow-sm"
          >
            <h3 class="text-xl font-bold text-gray-900 dark:text-gray-100 capitalize">
              {{
                localDay(monthKey + '-01').toLocaleDateString(locale, {
                  month: 'long',
                  year: 'numeric',
                })
              }}
            </h3>
            <button
              v-if="!selection.active.value"
              type="button"
              class="tap-target -my-2 text-text-light"
              :title="$t('selection.start')"
              :aria-label="$t('selection.start')"
              data-test="month-select-entries"
              @click="selection.start()"
            >
              <CheckCircleIcon />
            </button>
          </div>

          <div class="px-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            <EntryCard
              v-for="entry in entries"
              :key="entry._id"
              :data-date="localDateKey(entryTime(entry))"
              :data-entry-id="entry._id"
              class="scroll-mt-[calc(5rem+var(--sticky-top,0px))]"
              :entry="entry"
              @click="openSidePanel(entry)"
            />
          </div>
        </div>
      </div>

      <div
        v-if="!entriesStore.hasMore && !entriesStore.textFilter && Object.keys(entriesByDate).length"
        class="text-center py-8 text-text-light"
      >
        ✨
        {{ $t('timeline.beginningOfDiary') || "You've reached the beginning of your Gedankenbuch" }}
        ✨
      </div>

      <EntrySelectionBar />

      <EntrySidePanel :entry="selectedEntry" @close="closeSidePanel" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const { locale } = useI18n()
import { useEventListener } from '@vueuse/core'
import { useRoute } from 'vue-router'
import { useEntriesStore } from '../stores/entries'
import { useConfigStore } from '../stores/config'
import { useLockStore } from '../stores/lock'
import DayContainer from './DayContainer.vue'
import EntryCard from './EntryCard.vue'
import { CheckCircleIcon } from '@heroicons/vue/24/outline'
import { provideEntrySelection } from '@/composables/useEntrySelection'
import EntrySelectionBar from './EntrySelectionBar.vue'
import EntrySidePanel from './EntrySidePanel.vue'
import BackupHint from './BackupHint.vue'
import DailyPrompt from './DailyPrompt.vue'
import PhotoDays from './PhotoDays.vue'
import OnThisDayModal from './OnThisDayModal.vue'
import OnThisDayDrawer from './OnThisDayDrawer.vue'
import type { Entry as EntryType } from '../types'
import { entryDomId, entryIdFromDomId, ENTRY_DOM_ID_PREFIX } from '@/utils/entryDomId'
import { localDateKey, localDay } from '@/utils/localDate'
import { livedDay, writingAbout } from '@/utils/writingTime'
import { useSlowClock } from '@/composables/useSlowClock'
import { focusMode } from '@/composables/useFocusMode'
import { usePhotoDays } from '@/composables/usePhotoDays'
import { clearRoomBelow, realignEntry, scrollToEntry } from '@/utils/scrollToEntry'

const entriesStore = useEntriesStore()
const configStore = useConfigStore()
const lockStore = useLockStore()

// Get entries grouped by date (for List View)
const entriesByDate = computed<Record<string, EntryType[]>>(() => entriesStore.entriesByDate)

// Get entries grouped by MONTH for the grid view
const entriesByMonth = computed<Record<string, EntryType[]>>(() => entriesStore.entriesByMonth)

// The installed app can stay open for days
const now = useSlowClock()
const today = computed(() => livedDay(now.value))

const hasTodayEntry = computed(() =>
  entriesStore.entries.some((e) => livedDay(entryTime(e)) === today.value),
)

const promptDismissed = computed(() => configStore.dailyPromptDismissedOn === today.value)

const promptAbout = computed(() =>
  // A filter hides entries, which doesn't mean that nothing was written
  writingAbout(now.value, entriesStore.isFiltered ? [] : entriesStore.entries.map(entryTime)),
)

/** Whether a reminder to write may be at the top: a question, and photos of days without an entry */
const canRemind = computed(
  () =>
    !entriesStore.error &&
    !entriesStore.needsUnlock &&
    entriesStore.entries.length > 0 &&
    !entriesStore.hasNewer &&
    !entriesStore.textFilter &&
    !focusMode.value &&
    !promptDismissed.value,
)

const canAsk = computed(() => canRemind.value && !hasTodayEntry.value)

// With a filter, the days of the other entries would look empty
const photoDays = usePhotoDays(() => canRemind.value && !entriesStore.isFiltered)
// They come later than the entries, and above them
watch(() => photoDays.value.length, realignEntry, { flush: 'post' })

import { editSession } from '@/utils/editSession'
import { startedEntries } from '@/utils/startedEntries'
import { useTextHighlight } from '@/composables/useTextHighlight'

import { entryTime } from '@/utils/entryTime'
async function clearTextFilter() {
  // Loading other entries would drop unsaved text
  if (!(await editSession.leave())) return
  await entriesStore.setTextFilter(null)
  window.scrollTo({ top: 0 })
}

async function clearTagFilter() {
  if (!(await editSession.leave())) return
  entriesStore.setTagFilter([])
  window.scrollTo({ top: 0 })
}

useTextHighlight(
  () => entriesStore.textFilter?.terms ?? [],
  '.entry-title, .entry-content, .entry-card',
)

// Side Panel Logic
const selectedEntryId = ref<string | null>(null)
const showOnThisDayModal = ref(false)
function viewOnThisDay() {
  // Its cards open entries, which they don't while others are being ticked
  selection.stop()
  showOnThisDayModal.value = true
}

// The "on this day" banner stays at the top of the window, so what sticks or is
// scrolled to there has to be below it. It can appear after a jump to an entry.
const bannerHeight = ref(0)
const belowBanner = computed(() => ({
  '--sticky-top': `${lockStore.showOnThisDay ? bannerHeight.value : 0}px`,
}))
watch(belowBanner, realignEntry, { flush: 'post' })

const selectedEntry = computed(() => {
  if (!selectedEntryId.value) return null
  return entriesStore.entries.find((e) => e._id === selectedEntryId.value) || null
})

async function openSidePanel(entry: EntryType) {
  // The calendar can jump to an entry to go on selecting there
  if (selection.active.value) return
  // Switching entries replaces the panel's editor: ask about unsaved text
  if (selectedEntryId.value !== entry._id && !(await editSession.leave())) return
  selectedEntryId.value = entry._id
}

function hideSidePanel() {
  selectedEntryId.value = null
}

const selection = provideEntrySelection({
  order: () => (entriesStore.indexFullyLoaded ? entriesStore.entryIndex.map((e) => e.id) : null),
  // Otherwise it would be the whole diary
  hasAll: () => entriesStore.isFiltered,
  onStart: hideSidePanel,
})

async function closeSidePanel() {
  // Ask before dropping unsaved text in the panel's editor
  if (!(await editSession.leave())) return
  hideSidePanel()
}

watch(selectedEntry, (newEntry, oldEntry) => {
  // Deleted, or no longer loaded: don't reopen the panel if it comes back
  if (!newEntry && oldEntry) hideSidePanel()
})

async function scrollToHash() {
  const { hash } = window.location
  const prefix = `#${ENTRY_DOM_ID_PREFIX}`
  if (hash && hash.startsWith(prefix)) {
    const id = entryIdFromDomId(hash.slice(1))
    if (configStore.timelineViewMode === 'cards') {
      // The grid has no full entries to scroll to: open the side panel. This
      // is also how unsaved text comes back after unlocking.
      try {
        await showEntry(id)
      } catch (error) {
        console.error('Failed to load entry for hash', hash, error)
      }
      return selectedEntryId.value === id
    }
    let el = document.getElementById(entryDomId(id))
    if (!el) {
      try {
        await entriesStore.jumpToEntry(id)
        await nextTick()
        el = document.getElementById(entryDomId(id))
      } catch (error) {
        console.error('Failed to load entry for hash', hash, error)
      }
    }
    if (el) {
      scrollToEntry(id)
      entriesStore.setActiveEntry(id)
      return true
    }
  }
  return false
}

/** Shows an entry wherever it is in the diary: scrolls to it, or opens its panel in the grid. */
async function showEntry(id: string) {
  if (!entriesStore.entries.some((e) => e._id === id)) {
    await entriesStore.jumpToEntry(id)
  }
  const entry = entriesStore.entries.find((e) => e._id === id)
  if (!entry) return
  if (configStore.timelineViewMode === 'cards') {
    await openSidePanel(entry)
    await nextTick()
    // Its card is behind the panel, for when the panel closes
    scrollToEntry(id)
    entriesStore.setActiveEntry(id)
    return
  }
  entriesStore.expandedEntryId = id
  await nextTick()
  scrollToEntry(id)
  entriesStore.setActiveEntry(id)
}

defineExpose({ showEntry })

// Open an entry for writing when another part of the app asks for it
watch(
  () => entriesStore.editRequestId,
  async (id) => {
    if (!id) return
    entriesStore.editRequestId = null
    selection.stop()
    const entry = entriesStore.entries.find((e) => e._id === id)
    if (!entry) return
    await nextTick()
    scrollToEntry(id)
    if (configStore.timelineViewMode === 'cards') await openSidePanel(entry)
    await nextTick()
    const el = document.getElementById(entryDomId(id))
    el?.querySelector<HTMLElement>('.entry-content-wrapper')?.click()
  },
  { immediate: true, flush: 'post' },
)

// Other entries, or another view of them: the last one can be somewhere else
const timelineEl = ref<HTMLElement | null>(null)
watch([() => entriesStore.entries[0]?._id, () => configStore.timelineViewMode], () =>
  clearRoomBelow(timelineEl.value),
)

// Use route watcher instead of window event for better integration with Vue Router
const route = useRoute()
watch(
  () => route.hash,
  (newHash) => {
    if (newHash) {
      scrollToHash()
    }
  },
)

useEventListener(window, 'scroll', loadMoreOnScroll, { passive: true })
// useEventListener(window, 'hashchange', () => {
//   scrollToHash()
// })

// onMounted IS necessary here because:
// 1. It triggers the initial data load if entries aren't loaded yet (App.vue doesn't do it).
// 2. It handles deep linking via URL hash (scrolling to specific entry).
onMounted(async () => {
  // First, try to handle any hash-based navigation
  const hashHandled = await scrollToHash()

  if (!hashHandled) {
    // No hash or hash failed - load most recent entries
    if (entriesStore.entries.length === 0) {
      await entriesStore.loadEntries()
    }

    await nextTick()

    //   // Try hash again after entries are loaded
    //   const retryHashHandled = await scrollToHash()
    //   if (!retryHashHandled) {
    //     // No hash - scroll to today or stay at top for most recent entries
    //     scrollToToday()
    //   }
  }

  // // Initialize scroll loading after the initial load
  // await loadMoreOnScroll()
})

async function loadMoreOnScroll() {
  if (entriesStore.loading) return

  const threshold = 100
  const scrollY = window.scrollY
  const documentHeight = document.documentElement.scrollHeight
  const windowHeight = window.innerHeight

  // Load newer entries when scrolling near the top
  if (scrollY <= threshold && entriesStore.hasNewer) {
    const previousScrollTop = scrollY
    const previousHeight = documentHeight

    try {
      await entriesStore.loadNewerEntries()
      await nextTick()

      // Maintain scroll position by calculating the height difference
      const heightDifference = document.documentElement.scrollHeight - previousHeight
      const newScrollTop = previousScrollTop + heightDifference

      window.scrollTo({ top: Math.max(0, newScrollTop) })
    } catch (error) {
      console.error('Error loading newer entries:', error)
    }
  }
  // Load older entries when scrolling near the bottom
  else if (scrollY + windowHeight >= documentHeight - threshold && entriesStore.hasMore) {
    try {
      await entriesStore.loadMoreEntries()
    } catch (error) {
      console.error('Error loading more entries:', error)
    }
  }
}

// Add a new entry
const addNewEntry = async (): Promise<void> => {
  if (!(await editSession.leave())) return
  selection.stop()
  try {
    const now = new Date()
    const entry = await entriesStore.addEntry({
      timestamp: now.getTime(),
      title: '',
      content: '',
    })
    startedEntries.add(entry._id)

    if (configStore.timelineViewMode === 'cards') {
      openSidePanel(entry)
    } else {
      const newEntryElement = document.getElementById(entryDomId(entry._id))
      if (newEntryElement) {
        newEntryElement.scrollIntoView({ behavior: 'smooth' })
        // trigger startEditingContent on new entry
        // newEntryElement.click()
        nextTick(() => {
          const contentElement = newEntryElement.querySelector(
            '.entry-content-wrapper',
          ) as HTMLElement | null
          contentElement?.click()
        })
      }
    }
  } catch (error) {
    console.error('Failed to add new entry:', error)
    // Handle error
  }
}

// Navigate between entries with Ctrl+Arrow keys and close sidepanel if open
useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if (!e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return

  const activeElement = document.activeElement as HTMLElement | null
  if (
    activeElement &&
    (activeElement.tagName === 'INPUT' ||
      activeElement.tagName === 'TEXTAREA' ||
      activeElement.isContentEditable)
  )
    return

  const entries = entriesStore.entries
  const currentIndex = entries.findIndex((entry) => entry._id === entriesStore.activeEntryId)
  if (currentIndex === -1) return

  let target
  if (e.key === 'ArrowLeft' && currentIndex > 0) {
    target = entries[currentIndex - 1]
  } else if (e.key === 'ArrowRight' && currentIndex < entries.length - 1) {
    target = entries[currentIndex + 1]
  }
  if (!target) return

  if (configStore.timelineViewMode === 'cards') {
    openSidePanel(target)
    entriesStore.setActiveEntry(target._id)
    e.preventDefault()
  } else {
    const el = document.getElementById(entryDomId(target._id))
    if (el) {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' })
      entriesStore.setActiveEntry(target._id)
      e.preventDefault()
    }
  }
})
</script>

<style scoped>
@reference "../assets/main.css";

.timeline {
  @apply w-full  mx-auto bg-[var(--color-background-mute)];
}

/* White beside the text, which pictures may use. Less of it where the window is narrow. */
.as-sheet {
  --entry-margin: 1rem;
  --entry-bleed: 0.5rem;
}
@media (width >= 48rem) {
  .as-sheet {
    --entry-margin: clamp(1rem, calc((var(--sheet-width) - 42rem) / 2), 5rem);
    --entry-bleed: calc(var(--entry-margin) - 0.5rem);
  }
}

.timeline-content {
  @apply relative;
}
</style>
