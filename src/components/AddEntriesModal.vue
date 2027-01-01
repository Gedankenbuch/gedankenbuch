<template>
  <BaseModal :title="$t('pages.addEntries')" max-width="max-w-lg" @close="emit('close')">
    <div class="p-6 space-y-4">
      <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('pages.addEntriesHint') }}</p>
      <div class="relative">
        <MagnifyingGlassIcon
          class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
        />
        <input
          v-model="query"
          type="search"
          class="input-field !pl-9"
          :placeholder="$t('search.placeholder')"
          :aria-label="$t('search.placeholder')"
          data-test="add-search"
          @focus="search.refresh()"
        />
      </div>
      <TagFilter v-model="filterTags" :without="tag" />
      <div v-if="!searching" class="grid grid-cols-2 gap-3">
        <label class="block min-w-0">
          <span class="block text-sm font-medium mb-1">{{ $t('pages.from') }}</span>
          <input v-model="from" type="date" class="input-field" data-test="add-from" />
        </label>
        <label class="block min-w-0">
          <span class="block text-sm font-medium mb-1">{{ $t('pages.to') }}</span>
          <input v-model="to" type="date" class="input-field" data-test="add-to" />
        </label>
      </div>

      <DayPicker v-if="!searching" v-model="day" :from="from" :to="to" :marks="marks" />
      <button
        v-if="day && !searching"
        type="button"
        class="btn-secondary w-full"
        :disabled="busy"
        data-test="add-new"
        @click="write(day)"
      >
        <PencilIcon class="mr-1.5" />
        {{ $t('pages.newEntryOn', { date: formatDate(noonOf(day).getTime()) }) }}
      </button>

      <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
        {{ $t(failed) }}
      </p>
      <p v-else-if="status" class="text-sm text-gray-500 dark:text-gray-400" role="status">
        {{ status }}
      </p>
      <div v-if="rows.length" class="rounded-md border border-gray-200 dark:border-gray-700">
        <label
          class="flex items-center gap-3 px-3 py-2.5 text-sm font-medium cursor-pointer border-b border-gray-200 dark:border-gray-700"
        >
          <input v-model="allSelected" type="checkbox" class="toggle-checkbox" data-test="add-all" />
          {{ $t('pages.selectAll') }}
        </label>
        <ul class="max-h-[40vh] overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
          <li v-for="row in rows" :key="row.id">
            <label
              class="flex items-center gap-3 px-3 py-2.5 text-sm cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800"
              data-test="add-candidate"
            >
              <input
                type="checkbox"
                class="toggle-checkbox shrink-0"
                :checked="selected.has(row.id)"
                @change="toggle(row)"
              />
              <span class="min-w-0 flex-1">
                <span class="block text-xs text-gray-500 dark:text-gray-400">{{
                  formatDate(row.timestamp)
                }}</span>
                <span
                  v-if="row.title.length || row.restricted"
                  class="block font-medium truncate text-gray-900 dark:text-gray-100"
                >
                  <LockedMark
                    v-if="row.restricted"
                    class="inline-block align-[-2px] mr-1 text-red-600 dark:text-red-400"
                  />
                  <template v-if="!row.title.length && row.locked">{{
                    $t('common.locked')
                  }}</template>
                  <MatchText :parts="row.title" />
                </span>
                <span
                  v-if="row.snippet.length"
                  class="block text-gray-600 dark:text-gray-300 line-clamp-2 break-words"
                >
                  <MatchText :parts="row.snippet" />
                </span>
              </span>
            </label>
          </li>
        </ul>
      </div>
    </div>
    <template #footer>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">
          {{ $t('common.cancel') }}
        </button>
        <button
          type="button"
          class="btn-primary"
          :disabled="busy || selected.size === 0"
          data-test="add-confirm"
          @click="add"
        >
          {{ $t('pages.addSelected', { n: selected.size }, selected.size) }}
        </button>
      </div>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { MagnifyingGlassIcon, PencilIcon } from '@heroicons/vue/24/outline'
import db from '@/services/db'
import { decryptEntry, useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { useSearchStore, type SearchResult } from '@/stores/search'
import type { Entry } from '@/types'
import { toDateInput } from '@/utils/dateSpan'
import { noonOf } from '@/utils/dayRange'
import { htmlToSearchText } from '@/utils/textSearch'
import BaseModal from './BaseModal.vue'
import DayPicker from './DayPicker.vue'
import LockedMark from './LockedMark.vue'
import MatchText from './MatchText.vue'
import TagFilter from './TagFilter.vue'

import { entryTime, oldestFirst } from '@/utils/entryTime'
const DAY = 24 * 60 * 60 * 1000
const MAX_RESULTS = 100
/** A tag is chosen to add all it has, so the list ends much later */
const MAX_TAGGED = 1000

const props = defineProps<{
  tag: string
  /** First and last time the page is about, to suggest a period */
  span: [number, number] | null
}>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'added'): void
  /** Write a new entry on this day (YYYY-MM-DD) */
  (e: 'write', day: string): void
}>()

const { t, locale } = useI18n()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const search = useSearchStore()

// Around the entries that are there already, or the last month
const from = ref(toDateInput(props.span ? props.span[0] - 3 * DAY : Date.now() - 30 * DAY))
const to = ref(toDateInput(props.span ? props.span[1] + 3 * DAY : Date.now()))

/** The entries of the period */
const candidates = ref<SearchResult[]>([])
/** Days of the period that have entries */
const marks = ref(new Map<string, 'here' | 'elsewhere'>())
/** Day chosen in the calendar; the list then shows only its entries */
const day = ref<string | null>(null)
/** Ticked entries, kept from one search to the next */
const selected = ref(new Map<string, SearchResult>())
const loading = ref(false)
const busy = ref(false)
const failed = ref('')

watch(
  [from, to],
  async (_, __, onCleanup) => {
    let stale = false
    onCleanup(() => (stale = true))
    // Ticks of the old period go with it; those from a search stay
    for (const row of candidates.value) selected.value.delete(row.id)
    candidates.value = []
    marks.value = new Map()
    day.value = null
    failed.value = ''
    if (!from.value || !to.value) return
    loading.value = true
    try {
      const docs = await db.getEntriesBetweenTimestamps(
        new Date(`${from.value}T00:00:00`).getTime(),
        new Date(`${to.value}T23:59:59.999`).getTime(),
      )
      if (stale) return
      const entries = await Promise.all(docs.map(decryptEntry))
      if (stale) return
      for (const e of entries) {
        const key = toDateInput(entryTime(e))
        if (e.tags?.includes(props.tag)) marks.value.set(key, 'here')
        else if (!marks.value.has(key)) marks.value.set(key, 'elsewhere')
      }
      candidates.value = entries
        .filter((e) => !e.isEncrypted && !e.tags?.includes(props.tag))
        .sort(oldestFirst)
        .map(toRow)
    } catch (e) {
      console.error('Failed to read entries', e)
      if (!stale) failed.value = 'pages.failedToLoad'
    } finally {
      if (!stale) loading.value = false
    }
  },
  { immediate: true },
)

function toRow(entry: Entry): SearchResult {
  const locked = !!entry.restricted && !lockStore.entriesUnlocked
  const text = locked ? '' : htmlToSearchText(entry.content).slice(0, 160)
  return {
    id: entry._id,
    timestamp: entryTime(entry),
    title: entry.title ? [{ text: entry.title, match: false }] : [],
    snippet: text ? [{ text, match: false }] : [],
    locked,
    restricted: !!entry.restricted,
  }
}

// Words and tags search the whole diary; without any, the period decides
const query = ref('')
const filterTags = ref<string[]>([])
const appliedQuery = refDebounced(query, 150)
const searching = computed(() => !!query.value.trim() || filterTags.value.length > 0)
const found = computed(() =>
  search.findWithoutTag(
    appliedQuery.value,
    props.tag,
    filterTags.value.length ? MAX_TAGGED : MAX_RESULTS,
    filterTags.value,
  ),
)
watch(filterTags, (tags) => tags.length && search.refresh())
// The index is dropped when the keys change
watch(
  () => lockStore.keyring,
  () => searching.value && search.refresh(),
)

const matching = computed(() => {
  if (searching.value) return found.value.results
  if (!day.value) return candidates.value
  return candidates.value.filter((row) => toDateInput(row.timestamp) === day.value)
})
// Everything ticked stays in sight, so nothing is added unnoticed
const rows = computed(() => {
  const ids = new Set(matching.value.map((row) => row.id))
  return [...[...selected.value.values()].filter((row) => !ids.has(row.id)), ...matching.value]
})

const status = computed(() => {
  if (!searching.value) {
    if (loading.value) return t('common.loading')
    return matching.value.length ? '' : t(day.value ? 'pages.noneOnDay' : 'pages.noneInPeriod')
  }
  if (search.failed) return t('pages.failedToLoad')
  if (search.progress) return t('search.reading', search.progress)
  if (!search.ready) return t('common.loading')
  const { count, results } = found.value
  if (count > results.length) return t('pages.firstResults', { n: results.length, count })
  return count ? t('search.results', { n: count }, count) : t('search.noResults')
})

function toggle(row: SearchResult): void {
  if (!selected.value.delete(row.id)) selected.value.set(row.id, row)
}

const allSelected = computed({
  get: () => rows.value.every((row) => selected.value.has(row.id)),
  set: (all) => (selected.value = new Map(all ? rows.value.map((row) => [row.id, row]) : [])),
})

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(locale.value, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

const add = () => addSelected(() => emit('added'))
// What is ticked already isn't lost by writing one more
const write = (on: string) => addSelected(() => emit('write', on))

async function addSelected(done: () => void): Promise<void> {
  busy.value = true
  failed.value = ''
  try {
    if (selected.value.size) {
      await entriesStore.setTagOnEntries([...selected.value.keys()], props.tag, true)
    }
    done()
  } catch (e) {
    console.error('Failed to add entries to a page', e)
    failed.value = 'entry.failedToSave'
  } finally {
    busy.value = false
  }
}
</script>
