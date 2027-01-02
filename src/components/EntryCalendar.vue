<template>
  <div class="calendar" :class="compact ? 'compact' : 'm-3'">
    <div v-if="showControls" class="flex items-center justify-between mb-2 gap-1">
      <button
        type="button"
        class="tap-target p-1.5 rounded enabled:hover:bg-gray-300 dark:enabled:hover:bg-gray-700 disabled:opacity-30"
        :aria-label="$t('common.previousMonth')"
        :title="$t('common.previousMonth')"
        :disabled="viewedMonth <= minMonth"
        @click="changeMonth(-1)"
      >
        <ChevronLeftIcon class="w-5 h-5" />
      </button>
      <select
        v-model="pickedMonth"
        class="picker flex-1"
        :aria-label="$t('calendar.month')"
        data-test="calendar-month"
      >
        <option
          v-for="month in months"
          :key="month.value"
          :value="month.value"
          :disabled="month.disabled"
        >
          {{ month.name }}
        </option>
      </select>
      <select
        v-model="pickedYear"
        class="picker"
        :aria-label="$t('calendar.year')"
        data-test="calendar-year"
      >
        <option v-for="year in years" :key="year" :value="year">{{ year }}</option>
      </select>
      <button
        type="button"
        class="tap-target p-1.5 rounded enabled:hover:bg-gray-300 dark:enabled:hover:bg-gray-700 disabled:opacity-30"
        :aria-label="$t('common.nextMonth')"
        :title="$t('common.nextMonth')"
        :disabled="viewedMonth >= maxMonth"
        @click="changeMonth(1)"
      >
        <ChevronRightIcon class="w-5 h-5" />
      </button>
      <button
        type="button"
        class="tap-target p-1.5 rounded hover:bg-gray-300 dark:hover:bg-gray-700"
        :aria-label="$t('common.onThisDay')"
        :title="$t('common.onThisDay')"
        data-test="on-this-day"
        @click="showOnThisDay"
      >
        <SparklesIcon class="w-5 h-5" />
      </button>
    </div>
    <div class="grid grid-cols-7 gap-1 text-center">
      <div v-for="day in daysOfWeek" :key="day" class="font-semibold text-sm">{{ day }}</div>
      <div v-for="n in leadingBlankDays" :key="`empty-${n}`" class="day p-2"></div>
      <button
        v-for="day in days"
        :key="day.key"
        type="button"
        class="day group relative isolate p-2 border-2 rounded hover:bg-gray-200 hover:dark:bg-gray-900 cursor-pointer overflow-hidden"
        :class="{
          'border-slate-300 dark:border-slate-700': !day.active,
          'bg-blue-400/30 dark:bg-slate-600/30': day.count > 0 && !day.active,
          'bg-blue-200/40 dark:bg-blue-600/40 border-blue-500 dark:border-blue-400': day.active,
          'opacity-50': day.key > todayKey,
        }"
        :aria-label="day.label"
        :title="day.label"
        :data-day="day.key"
        :data-count="day.count"
        @click="handleDateClick(day.key)"
      >
        <template v-if="day.thumbnail">
          <img
            :src="day.thumbnail"
            alt=""
            class="absolute inset-0 w-full h-full object-cover opacity-50 pointer-events-none select-none z-0 brightness-110 contrast-110 saturate-110"
            draggable="false"
          />
          <div
            class="absolute inset-0 z-10 pointer-events-none bg-gradient-to-t from-black/60 via-black/25 to-transparent dark:from-black/70 dark:via-black/35"
          ></div>
        </template>
        <PlusCircleIcon
          v-if="day.count === 0"
          class="relative z-20 hidden group-hover:block mx-auto text-blue-600 dark:text-blue-400"
        />
        <span
          class="relative z-20"
          :class="{
            'group-hover:hidden': day.count === 0,
            'text-red-600 dark:text-red-400': day.key === todayKey,
          }"
        >
          {{ day.number }}
        </span>
      </button>
      <div v-for="n in trailingBlankDays" :key="`trail-${n}`" class="day p-2"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusCircleIcon,
  SparklesIcon,
} from '@heroicons/vue/24/outline'
import { useEventListener } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { useEntriesStore } from '../stores/entries'
import { useLockStore } from '../stores/lock'
import { editSession } from '@/utils/editSession'
import { entryPhotos } from '@/utils/entryPhotos'
import { localDateKey, localDay } from '@/utils/localDate'
import { makeThumbnail } from '@/utils/makeThumbnail'
import { isHoldingEntry, scrollToEntry } from '@/utils/scrollToEntry'

import { entryTime, newEntryTime } from '@/utils/entryTime'
/** `compact`: for the sidebar, where the map below needs the height */
defineProps<{ showControls?: boolean; compact?: boolean }>()
/** The user went to a day or an entry in the timeline */
const emit = defineEmits<{ (e: 'navigate'): void }>()

const { locale } = useI18n()
const router = useRouter()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()

const todayKey = localDateKey(new Date())
const currentMonth = todayKey.slice(0, 7)

/** The month on show, as YYYY-MM */
const viewedMonth = ref(currentMonth)

// The index is sorted newest first. The current month can always be reached,
// to add an entry in it.
const maxMonth = computed(() => {
  const newest = entriesStore.entryIndex[0]
  const month = newest ? localDateKey(newest.timestamp).slice(0, 7) : currentMonth
  return month > currentMonth ? month : currentMonth
})
const minMonth = computed(() => {
  const oldest = entriesStore.entryIndex[entriesStore.entryIndex.length - 1]
  const month = oldest ? localDateKey(oldest.timestamp).slice(0, 7) : currentMonth
  return month < currentMonth ? month : currentMonth
})

function showMonth(year: number, month: number) {
  const key = `${year}-${String(month).padStart(2, '0')}`
  viewedMonth.value =
    key < minMonth.value ? minMonth.value : key > maxMonth.value ? maxMonth.value : key
}

const pickedYear = computed({
  get: () => Number(viewedMonth.value.slice(0, 4)),
  set: (year) => showMonth(year, pickedMonth.value),
})
const pickedMonth = computed({
  get: () => Number(viewedMonth.value.slice(5)),
  set: (month) => showMonth(pickedYear.value, month),
})

function changeMonth(delta: number) {
  const date = new Date(pickedYear.value, pickedMonth.value - 1 + delta, 1)
  showMonth(date.getFullYear(), date.getMonth() + 1)
}

const years = computed(() => {
  const newest = Number(maxMonth.value.slice(0, 4))
  const oldest = Number(minMonth.value.slice(0, 4))
  return Array.from({ length: newest - oldest + 1 }, (_, i) => newest - i)
})

const months = computed(() =>
  Array.from({ length: 12 }, (_, i) => {
    const key = `${pickedYear.value}-${String(i + 1).padStart(2, '0')}`
    return {
      value: i + 1,
      name: new Date(2024, i, 1).toLocaleDateString(locale.value, { month: 'long' }),
      disabled: key < minMonth.value || key > maxMonth.value,
    }
  }),
)

const daysOfWeek = computed(() =>
  // 1 January 2024 was a Monday
  Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(locale.value, { weekday: 'short' }),
  ),
)

/** Ids of the entries on each day of the month, newest first */
const idsByDay = computed(() => {
  const start = new Date(pickedYear.value, pickedMonth.value - 1, 1).getTime()
  const end = new Date(pickedYear.value, pickedMonth.value, 1).getTime()
  const byDay: Record<string, string[]> = {}
  for (const { id, timestamp } of entriesStore.entryIndex) {
    if (timestamp >= end) continue
    if (timestamp < start) break
    ;(byDay[localDateKey(timestamp)] ??= []).push(id)
  }
  return byDay
})

const activeKey = computed(() =>
  entriesStore.activeEntry ? localDateKey(entryTime(entriesStore.activeEntry)) : '',
)

/** YYYY-MM-DD -> URL of a small picture */
const thumbnails = ref<Record<string, string>>({})

const days = computed(() => {
  const label = new Intl.DateTimeFormat(locale.value, { dateStyle: 'full' })
  const count = new Date(pickedYear.value, pickedMonth.value, 0).getDate()
  return Array.from({ length: count }, (_, i) => {
    const key = `${viewedMonth.value}-${String(i + 1).padStart(2, '0')}`
    return {
      key,
      number: i + 1,
      label: label.format(localDay(key)),
      count: idsByDay.value[key]?.length ?? 0,
      active: key === activeKey.value,
      thumbnail: thumbnails.value[key],
    }
  })
})

const leadingBlankDays = computed(() => (localDay(`${viewedMonth.value}-01`).getDay() + 6) % 7)
// Always six weeks, so the calendar keeps its height
const trailingBlankDays = computed(() => 42 - leadingBlankDays.value - days.value.length)

// Pictures already made, by entry and file name, so that going back to a month
// shows them at once. Dropped with the calendar, which goes away on lock.
const madeThumbnails = new Map<string, string>()
let thumbnailRun = 0
let unmounted = false

async function loadThumbnails() {
  const run = ++thumbnailRun
  const byDay = idsByDay.value
  const [year, month] = [pickedYear.value, pickedMonth.value]
  if (Object.keys(byDay).length === 0) {
    thumbnails.value = {}
    return
  }
  try {
    const entries = new Map(
      (await entriesStore.getEntriesForMonth(year, month)).map((e) => [e._id, e]),
    )
    if (run !== thumbnailRun) return

    const shown: Record<string, string> = {}
    const missing: { day: string; key: string; id: string; name: string }[] = []
    for (const [day, ids] of Object.entries(byDay)) {
      for (const id of ids) {
        const entry = entries.get(id)
        if (!entry || (entry.restricted && !lockStore.entriesUnlocked)) continue
        const name = entryPhotos(entry)[0]?.name
        if (!name) continue
        const key = `${id}/${name}`
        const url = madeThumbnails.get(key)
        if (url) shown[day] = url
        else missing.push({ day, key, id, name })
        break
      }
    }
    thumbnails.value = shown

    // A few at a time, and none once the user has moved on to another month
    const next = async (): Promise<void> => {
      const item = missing.shift()
      if (!item || run !== thumbnailRun) return
      try {
        const image = (await entriesStore.getEntryImage(item.id, item.name)) as Blob
        if (run !== thumbnailRun) return
        const url = await makeThumbnail(image)
        if (unmounted) URL.revokeObjectURL(url)
        else {
          madeThumbnails.set(item.key, url)
          if (run === thumbnailRun) thumbnails.value[item.day] = url
        }
      } catch {
        // The day is shown without a picture
      }
      return next()
    }
    await Promise.all([next(), next(), next(), next()])
  } catch (error) {
    console.error('Failed to load month data', error)
  }
}

// Only when the days or their entries change, not each time the timeline
// loads more entries. Pictures of another month never stay on show.
watch(viewedMonth, () => (thumbnails.value = {}))
watch(() => viewedMonth.value + JSON.stringify(idsByDay.value), loadThumbnails)
watch(() => lockStore.entriesUnlocked, loadThumbnails)

async function openTimeline() {
  if (router.currentRoute.value.name !== 'timeline') {
    await router.push({ name: 'timeline' })
    // The router scrolls a new page to the top just after opening it
    await new Promise((resolve) => setTimeout(resolve))
  }
}

/** What was written on today's date in past years, at the top of the timeline */
async function showOnThisDay() {
  await openTimeline()
  // Staying on a page to keep writing there
  if (router.currentRoute.value.name !== 'timeline') return
  lockStore.setShowOnThisDay(true)
  emit('navigate')
}

async function goToDay(key: string) {
  // Loading other entries would drop unsaved text
  if (!(await editSession.leave())) return
  const id = idsByDay.value[key]?.[0]
  if (!id) return
  if (!entriesStore.entries.some((e) => e._id === id)) await entriesStore.jumpToEntry(id)
  await openTimeline()
  await nextTick()
  entriesStore.setActiveEntry(id)
  emit('navigate')
  scrollToEntry(id)
}

let adding = false

async function addEntry(key: string) {
  if (adding) return
  adding = true
  try {
    if (!(await editSession.leave())) return
    await openTimeline()
    const entry = await entriesStore.addEntry({
      ...newEntryTime(key),
      title: '',
      content: '',
    })
    await nextTick()
    emit('navigate')
    scrollToEntry(entry._id)
    entriesStore.editRequestId = entry._id
  } catch (error) {
    console.error('Failed to add new entry:', error)
  } finally {
    adding = false
  }
}

async function handleDateClick(key: string) {
  // An old day can look empty until the whole index is there
  if (!idsByDay.value[key]) await entriesStore.ensureEntryIndexFullyLoaded()
  if (idsByDay.value[key]) await goToDay(key)
  else await addEntry(key)
}

/*
 * The calendar follows the timeline, but only when the timeline reaches
 * another month. Until then it stays on the month the user browsed to.
 */
let timelineMonth = ''

function followTimeline(day: string | null) {
  const month = day?.slice(0, 7)
  if (!month || month === timelineMonth) return
  timelineMonth = month
  viewedMonth.value = month
}

/** The day that takes up most of the window */
function mostVisibleDay(): string | null {
  let most = 0
  let day: string | null = null
  for (const el of document.querySelectorAll('[data-date]')) {
    const { top, bottom } = el.getBoundingClientRect()
    if (top > window.innerHeight) break // the rest is further down
    const visible = Math.min(window.innerHeight, bottom) - Math.max(0, top)
    if (visible > most) {
      most = visible
      day = el.getAttribute('data-date')
    }
  }
  return day
}

let frame = 0
useEventListener(
  window,
  'scroll',
  () => {
    // A short entry the timeline jumped to can have a longer one below it
    if (isHoldingEntry()) return
    // Measuring is slow, so once per frame at most
    frame ||= requestAnimationFrame(() => {
      frame = 0
      followTimeline(mostVisibleDay())
    })
  },
  { passive: true },
)

watch(activeKey, (key) => followTimeline(key || null), { immediate: true })

// Also when the timeline already showed the newest entry, and only the
// calendar was somewhere else
watch(
  () => entriesStore.newestRequests,
  () => {
    const newest = entriesStore.entryIndex[0]
    timelineMonth = ''
    followTimeline(newest ? localDateKey(newest.timestamp) : todayKey)
  },
)

onMounted(async () => {
  await entriesStore.ensureEntryIndexLoaded()
  await loadThumbnails()
})

onBeforeUnmount(() => {
  unmounted = true
  thumbnailRun++
  cancelAnimationFrame(frame)
  for (const url of madeThumbnails.values()) URL.revokeObjectURL(url)
})
</script>

<style scoped>
@reference "../assets/main.css";

.picker {
  @apply min-w-0 min-h-8 pointer-coarse:min-h-11 px-1 border rounded border-gray-400 dark:border-gray-600 bg-white dark:bg-slate-800 cursor-pointer;
}

.compact .day {
  @apply flex items-center justify-center p-0 text-sm;
  height: clamp(1.6rem, 4.1vh, 2.1rem);
}

.compact .picker {
  @apply min-h-7 text-sm text-center appearance-none;
}
</style>
