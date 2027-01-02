<template>
  <div id="life" class="flex flex-col gap-5 font-sans scroll-mt-[calc(4.5rem+env(safe-area-inset-top))]">
    <header class="flex flex-col gap-3">
      <div class="flex items-center justify-between min-h-11">
        <component
          :is="onPage && level === 'life' ? 'h2' : 'h1'"
          class="text-2xl text-gray-900 dark:text-gray-100"
          data-test="life-heading"
        >
          {{ heading }}
          <span v-if="level === 'year' && age" class="text-sm text-gray-600 dark:text-gray-400">
            {{ $t('life.age', { n: age }, age) }}
          </span>
        </component>
        <button
          v-if="!period.year"
          type="button"
          class="btn-secondary min-h-11"
          :disabled="readOnly || !complete"
          data-test="life-add-milestone"
          @click="showNew = true"
        >
          {{ $t('milestones.add') }}
        </button>
        <div v-else class="flex">
          <button
            type="button"
            class="tap-target p-2 disabled:opacity-30"
            :aria-label="$t(period.month ? 'common.previousMonth' : 'life.previousYear')"
            :disabled="!previous"
            data-test="life-previous"
            @click="previous && show(previous)"
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            class="tap-target p-2 disabled:opacity-30"
            :aria-label="$t(period.month ? 'common.nextMonth' : 'life.nextYear')"
            :disabled="!next"
            data-test="life-next"
            @click="next && show(next)"
          >
            <ChevronRightIcon />
          </button>
        </div>
      </div>
      <nav class="flex rounded-lg p-0.5 bg-gray-200 dark:bg-gray-800" :aria-label="$t('life.zoom')">
        <button
          v-for="l in LEVELS"
          :key="l"
          type="button"
          class="flex-1 min-h-11 rounded-md transition-colors"
          :class="
            l === level
              ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
              : 'text-gray-900 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-700'
          "
          :aria-current="l === level ? 'page' : undefined"
          :data-test="`life-level-${l}`"
          @click="goToLevel(l)"
        >
          {{ $t(`life.levels.${l}`) }}
        </button>
      </nav>
    </header>

    <p v-if="error" class="text-red-600 dark:text-red-400" role="alert">{{ $t('life.failed') }}</p>
    <p v-else-if="!complete" class="text-sm text-gray-600 dark:text-gray-400" role="status">
      {{ $t('common.loading') }}
    </p>

    <p v-if="eventsFailed" class="text-red-600 dark:text-red-400" role="alert">
      {{ $t('milestones.failedToLoad') }}
    </p>
    <p v-else-if="pagesStore.unreadableCount" class="text-sm text-amber-700 dark:text-amber-400">
      {{ $t('milestones.unreadable') }}
    </p>

    <!-- Life: decades and their years -->
    <template v-if="level === 'life'">
      <p
        v-if="eventsLoaded && !events.length && !periods.hidden.length && !hiddenMilestones"
        class="text-gray-600 dark:text-gray-400"
        data-test="life-no-events"
      >
        {{ $t('milestones.empty') }}
      </p>
      <LifeLegend
        v-if="possibleChapters.length"
        :chapters="legend"
        :colors="colors"
        :shown="showChapters"
        class="-my-3"
        @choose="choosingChapters = true"
      />
      <section
        v-for="(section, i) in sections"
        :id="`decade-${section.decade}${section.before ? '-before' : ''}`"
        :key="`${section.decade}-${section.before}`"
        class="scroll-mt-[calc(var(--legend-top,0px)+3.5rem+env(safe-area-inset-top))]"
        :style="{ '--list-top': listTop }"
        data-test="life-decade"
      >
        <LifeEventList
          :events="section.events"
          :bars="section.bars"
          :lanes="laneCount"
          :colors="listColors"
          :chapters-of="chaptersOf"
          :people="people"
          by-year
          :birth-year="birth?.year"
        >
          <template v-if="section.before && !sections[i - 1]?.before" #above>
            <h2 class="mt-6 mb-4 text-2xl text-gray-900 dark:text-gray-100" data-test="life-before">
              {{ $t('life.beforeBirth') }}
            </h2>
          </template>
          <template #heading>
            <div
              class="flex items-baseline justify-between pb-1 border-b border-gray-900 dark:border-gray-300"
            >
              <component
                :is="onPage || section.before ? 'h3' : 'h2'"
                class="text-xl text-gray-900 dark:text-gray-100"
              >
                {{ $t('life.decade', { decade: section.decade }) }}
              </component>
              <span v-if="section.count" class="text-sm text-gray-600 dark:text-gray-400">
                {{ entryCount(section.count) }}
              </span>
            </div>
          </template>
          <div v-if="section.years.length" class="grid grid-cols-5 sm:grid-cols-10 gap-1 mt-2">
            <template v-for="year in yearsOf(section.decade)" :key="year">
              <span v-if="!section.years.includes(year)" aria-hidden="true"></span>
              <button
                v-else
                type="button"
                class="min-h-11 rounded border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 hover:border-gray-900 dark:hover:border-gray-300"
                :style="yearShade(year)"
                :aria-label="`${year}, ${entryCount(years.get(year)?.count ?? 0)}`"
                :data-test="`life-year-${year}`"
                @click="show({ year })"
              >
                {{ year }}
              </button>
            </template>
          </div>
        </LifeEventList>
      </section>
      <button
        v-if="complete && earlierDecade >= FIRST_YEAR && (!birth || hasBefore)"
        type="button"
        class="btn-secondary self-center min-h-11"
        data-test="life-earlier"
        @click="showEarlier"
      >
        {{ $t('life.showDecade', { decade: earlierDecade }) }}
      </button>
      <HiddenCollections
        v-if="eventsLoaded"
        :count="periods.hidden.length"
        :entries="hiddenMilestones"
      />
    </template>

    <!-- Year: a strip of days for each month -->
    <div v-else-if="level === 'year'" class="flex flex-col gap-4">
      <LifeChapters :chapters="currentChapters" :colors="colors" />
      <section v-if="undatedEvents.length" data-test="life-sometime">
        <h2 class="text-sm text-gray-600 dark:text-gray-400">{{ $t('milestones.sometime') }}</h2>
        <LifeEventList :events="undatedEvents" :people="people" />
      </section>
      <ul class="flex flex-col">
        <li
          v-for="m in monthRows"
          :key="m.month"
          class="border-b border-gray-300 dark:border-gray-700"
        >
          <button
            type="button"
            class="w-full min-h-12 flex items-center gap-2 text-left hover:bg-gray-200 dark:hover:bg-gray-800"
            :data-test="`life-month-${m.month}`"
            @click="show({ year: period.year, month: m.month })"
          >
            <span class="w-24 shrink-0 text-gray-900 dark:text-gray-100">{{ m.name }}</span>
            <span
              class="flex-1 grid grid-cols-[repeat(31,minmax(0,1fr))] grid-rows-[0.25rem_1rem] gap-px"
              aria-hidden="true"
            >
              <span
                v-if="m.covered"
                class="row-start-1 rounded-full bg-blue-700 dark:bg-blue-300"
                :style="{ gridColumn: `${m.covered[0]} / ${m.covered[1] + 1}` }"
                data-test="life-month-bar"
              ></span>
              <span
                v-for="day in m.dayCount"
                :key="day"
                class="row-start-2 rounded-[1px]"
                :style="{ gridColumn: day }"
                :class="
                  m.days?.has(day) ? 'bg-blue-400 dark:bg-blue-500' : 'bg-gray-300 dark:bg-gray-700'
                "
              ></span>
            </span>
            <span class="w-8 shrink-0 text-right text-sm text-gray-600 dark:text-gray-400">
              <span aria-hidden="true">{{ m.count || '' }}</span>
              <span class="sr-only">{{ entryCount(m.count) }}</span>
            </span>
          </button>
          <LifeEventList v-if="m.events.length" :events="m.events" :people="people" class="pb-1" />
        </li>
      </ul>
    </div>

    <!-- Month: calendar and the titles of its entries -->
    <template v-else>
      <LifeChapters :chapters="currentChapters" :colors="colors" />
      <div class="grid grid-cols-7 gap-1 text-center">
        <div v-for="name in weekdays" :key="name" class="text-sm font-semibold">{{ name }}</div>
        <div v-for="n in leadingBlanks" :key="`blank-${n}`"></div>
        <button
          v-for="day in monthLength(period.month!, period.year!)"
          :key="day"
          type="button"
          class="relative min-h-11 rounded border text-gray-900 dark:text-gray-100 disabled:opacity-40"
          :class="[
            monthSummary?.days.has(day) ? 'bg-blue-400/40 dark:bg-blue-600/40' : '',
            day === emptyDay
              ? 'border-blue-600 dark:border-blue-400'
              : 'border-gray-300 dark:border-gray-700',
          ]"
          :disabled="!canOpen(day)"
          :aria-label="dayLabel(day)"
          :data-test="`life-day-${day}`"
          @click="chooseDay(day)"
        >
          {{ day }}
          <span
            v-if="periodDays.has(day)"
            class="absolute -inset-x-1 bottom-0 h-1 bg-blue-700 dark:bg-blue-300"
            aria-hidden="true"
            data-test="life-day-bar"
          ></span>
          <span
            v-if="milestoneDays.has(day)"
            class="absolute top-1 right-1 size-1.5 rounded-full bg-gray-900 dark:bg-gray-100"
            aria-hidden="true"
            data-test="life-day-milestone"
          ></span>
        </button>
      </div>

      <!-- Milestones are in the list of entries below -->
      <LifeEventList :events="monthEvents.filter((e) => e.kind === 'period')" :people="people" />

      <div
        v-if="emptyDay"
        class="flex flex-wrap items-center justify-between gap-3"
        data-test="life-empty-day"
      >
        <span>{{ $t('life.noEntryOn', { date: formatDay(emptyDay) }) }}</span>
        <button
          type="button"
          class="btn-primary min-h-11"
          data-test="life-write"
          :disabled="writing || !complete"
          @click="writeOn(emptyDay)"
        >
          {{ $t('life.write') }}
        </button>
      </div>

      <LifeMonthEntries
        v-if="monthIds.length"
        :key="`${period.year}-${period.month}`"
        :ids="monthIds"
        :name="heading"
      />
      <p
        v-if="complete && !monthSummary"
        class="text-gray-600 dark:text-gray-400"
        data-test="life-month-empty"
      >
        {{ $t('life.emptyMonth') }}
      </p>
    </template>

    <LifeChaptersModal
      v-if="choosingChapters"
      v-model:shown="showChapters"
      :chapters="possibleChapters"
      :without-room="withoutRoom"
      :max="maxLanes"
      :colors="colors"
      :read-only="readOnly"
      @close="choosingChapters = false"
    />
    <NewMilestoneModal v-if="showNew" @close="showNew = false" @created="onCreated" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useLocalStorage, useMediaQuery, watchDebounced } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/vue/24/outline'
import db from '@/services/db'
import type { Entry } from '@/types'
import { decryptEntry, useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore, type EntryRef } from '@/stores/pages'
import HiddenCollections from '@/components/HiddenCollections.vue'
import LifeLegend from '@/components/LifeLegend.vue'
import NewMilestoneModal from '@/components/NewMilestoneModal.vue'
import LifeChapters from '@/components/LifeChapters.vue'
import LifeChaptersModal from '@/components/LifeChaptersModal.vue'
import LifeEventList from '@/components/LifeEventList.vue'
import LifeMonthEntries from '@/components/LifeMonthEntries.vue'
import { useEntryPeople, useJourneyPeople } from '@/composables/useJourneyPeople'
import { useOpenEntry } from '@/composables/useOpenEntry'
import { entryDomId } from '@/utils/entryDomId'
import {
  FIRST_YEAR,
  decadeOf,
  decadesBetween,
  parsePeriod,
  summarizeYears,
  type EntryHead,
  type LifePeriod,
} from '@/utils/lifeTimeline'

import {
  MAX_LANES,
  chapterBars,
  chapterColors,
  chapterLanes,
  type ChapterBar,
} from '@/utils/lifeChapters'
import { daysInMonth as monthLength } from '@/utils/partialDate'
import {
  dayKey,
  daysCovered,
  hasMonth,
  isBeforeBirth,
  milestoneTitle,
  overlaps,
  parseBirth,
  spanOf,
  toMilestone,
  toPeriod,
  type LifeEvent,
} from '@/utils/lifeEvents'

/**
 * The whole diary by decade, year and month, with its milestones and the
 * collections that cover a period. The period shown is in the address, so it
 * works on any page.
 */
const props = defineProps<{
  /** Birthday of the diary's keeper: life begins there, what is older comes after it */
  born?: string
  /** Part of a page with a title of its own */
  onPage?: boolean
}>()

const LEVELS = ['life', 'year', 'month', 'day'] as const
type Level = (typeof LEVELS)[number]

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const pagesStore = usePagesStore()
const { openEntry } = useOpenEntry()

const now = new Date()
const thisYear = now.getFullYear()

// --- Entries ---

// The life view always covers the whole diary. The timeline's index does too,
// unless the timeline is filtered: then read an index of our own.
const ownHeads = ref<EntryHead[] | null>(null)
const error = ref(false)
const heads = computed(() =>
  entriesStore.isFiltered ? (ownHeads.value ?? []) : entriesStore.entryIndex,
)
const complete = computed(() =>
  entriesStore.isFiltered ? ownHeads.value !== null : entriesStore.indexFullyLoaded,
)
const years = computed(() => summarizeYears(heads.value))

watch(
  () => entriesStore.isFiltered,
  async (filtered) => {
    error.value = false
    try {
      if (filtered) ownHeads.value = await db.getEntryIndex()
      else await entriesStore.ensureEntryIndexLoaded()
    } catch (e) {
      console.error('Failed to load the life view', e)
      error.value = true
    }
  },
  { immediate: true },
)

// --- Milestones and periods ---

/** Below what sticks on the page already: the legend is as high as its buttons */
const listTop = computed(
  () =>
    `calc(var(--legend-top, 0px) + env(safe-area-inset-top, 0px) + ${possibleChapters.value.length ? '2.75rem' : '0px'})`,
)

const showNew = ref(false)
const readOnly = computed(() => lockStore.encryptionEnabled && !lockStore.keyring)

/** Entries of the journeys and people, by their tag */
const tagged = ref(new Map<string, EntryRef[]>())
const taggedLoaded = ref(false)
const entryPeople = useEntryPeople(tagged)
const journeyPeople = useJourneyPeople(tagged, entryPeople)
/** Who was part of the milestones and journeys, by their id */
const people = computed(() => new Map([...entryPeople.value, ...journeyPeople.value]))
const eventsFailed = ref(false)
const eventsLoaded = computed(
  () => pagesStore.loaded && taggedLoaded.value && milestones.value !== null,
)

function loadPages() {
  pagesStore.ensureLoaded().catch((e) => {
    console.error('Failed to load pages', e)
    eventsFailed.value = true
  })
}
loadPages()

const milestones = ref<Entry[] | null>(null)
let latestMilestones = 0
async function loadMilestones() {
  const load = ++latestMilestones
  try {
    const found = await Promise.all((await db.getMilestones()).map(decryptEntry))
    if (load === latestMilestones) milestones.value = found
  } catch (e) {
    console.error('Failed to load milestones', e)
    if (load === latestMilestones) eventsFailed.value = true
  }
}
watch(() => lockStore.keyring, loadMilestones, { immediate: true })

async function onCreated() {
  showNew.value = false
  await reloadEntries()
}

/** After entries were added or changed */
async function reloadEntries() {
  await Promise.all([loadMilestones(), loadTagged()])
  if (entriesStore.isFiltered) ownHeads.value = await db.getEntryIndex()
}
// The entries of a month can be edited here
const entryChanges = ref(0)
entriesStore.$onAction(({ name, after }) => {
  if (['updateEntryInState', 'deleteEntry', '_replaceEntries'].includes(name)) {
    after(() => entryChanges.value++)
  }
})

const pageTags = computed(() =>
  // The dates of a journey also come from the collections inside it
  [
    ...new Set(
      pagesStore.pages.flatMap((p) => {
        if (p.kind === 'journey') return pagesStore.tagsWithin(p)
        return p.kind === 'person' && p.tag ? [p.tag] : []
      }),
    ),
  ],
)
let latestTagged = 0
async function loadTagged() {
  if (!pagesStore.loaded) return
  const load = ++latestTagged
  try {
    const found = pageTags.value.length
      ? await pagesStore.entriesByTag(pageTags.value)
      : new Map<string, EntryRef[]>()
    if (load !== latestTagged) return
    tagged.value = found
    taggedLoaded.value = true
  } catch (e) {
    console.error('Failed to load the entries of journeys', e)
    if (load === latestTagged) eventsFailed.value = true
  }
}
watch([() => pagesStore.loaded, () => pageTags.value.join('\n')], loadTagged, { immediate: true })
// Those changed on another device arrive in batches
watchDebounced(
  [() => pagesStore.syncedEntries, entryChanges],
  () => reloadEntries().catch((e) => console.error('Failed to reload the life view', e)),
  { debounce: 500 },
)

/** Those of locked collections are left out until they are unlocked */
const periods = computed(() => {
  const all = pagesStore.pages
    // The diary's keeper has no time with themselves
    .filter((p) => p._id !== pagesStore.me?._id)
    .map((p) => toPeriod(p, spanOf(pagesStore.entriesOn(p, tagged.value))))
    .filter((e) => e !== null)
  const isHidden = (e: LifeEvent) => e.restricted && !lockStore.entriesUnlocked
  return { shown: all.filter((e) => !isHidden(e)), hidden: all.filter(isHidden) }
})

/** Those of locked entries are left out too: even their title says too much */
const shownMilestones = computed(() =>
  (milestones.value ?? []).filter((e) => !e.restricted || lockStore.entriesUnlocked),
)
const hiddenMilestones = computed(
  () => (milestones.value?.length ?? 0) - shownMilestones.value.length,
)

/** Newest first, like the entries */
const events = computed(() =>
  [
    ...shownMilestones.value.map((e) => toMilestone(e, milestoneTitle(e))),
    ...periods.value.shown,
  ].sort(
    (a, b) =>
      b.from - a.from ||
      // What began on a day is below the milestones of that day, so its line reaches them
      Number(a.kind === 'period') - Number(b.kind === 'period') ||
      a.title.localeCompare(b.title, locale.value),
  ),
)

/** Also those switched off, so they can be switched on again; oldest first, like the bars */
const possibleChapters = computed(() =>
  events.value.filter((e) => e.chapter || e.long).sort((a, b) => a.from - b.from),
)
const showChapters = useLocalStorage('memoir_life_chapters', true)
const choosingChapters = ref(false)
const chapters = computed(() =>
  showChapters.value ? possibleChapters.value.filter((e) => e.chapter) : [],
)
const chapterIds = computed(() => new Set(chapters.value.map((e) => e.id)))
/** Would mark every day for years. Unless it is shown as a chapter, it is only named once. */
const isBackground = (e: LifeEvent) => !!e.long || chapterIds.value.has(e.id)
const beganUnseen = (e: LifeEvent) => !!e.long && !chapterIds.value.has(e.id)

function eventsIn(year: number, month: number) {
  const from = dayKey(year, month, 1)
  const to = dayKey(year, month, monthLength(month, year))
  return events.value.filter((e) => !isBackground(e) && hasMonth(e) && overlaps(e, from, to))
}

/** Events of the year of which the month isn't known */
const undatedEvents = computed(() => {
  const year = period.value.year!
  return events.value.filter(
    (e) =>
      !hasMonth(e) &&
      (beganUnseen(e)
        ? e.start.year === year
        : !isBackground(e) && overlaps(e, dayKey(year, 1, 1), dayKey(year, 12, 31))),
  )
})

/** What was going on in the year or month, instead of a mark on each of its days */
const currentChapters = computed(() => {
  const { year, month } = period.value
  if (!year) return []
  const last = month ?? 12
  return chapters.value.filter((e) =>
    overlaps(e, dayKey(year, month ?? 1, 1), dayKey(year, last, monthLength(last, year))),
  )
})

// --- Levels ---

const period = computed(() => parsePeriod(route.query, now))
const level = computed<Level>(() =>
  period.value.month ? 'month' : period.value.year ? 'year' : 'life',
)

/** Period last looked at, so zooming out and in again returns to it. */
const lastPeriod = ref<LifePeriod>({})
watch(
  period,
  (p) => {
    if (p.year) {
      const keepMonth = p.year === lastPeriod.value.year ? lastPeriod.value.month : undefined
      lastPeriod.value = { year: p.year, month: p.month ?? keepMonth }
    }
    emptyDay.value = null
  },
  { flush: 'post' },
)
if (period.value.year) lastPeriod.value = period.value

function show(p: LifePeriod) {
  // Back in the whole life, a page with more on it goes to this part again
  const hash = props.onPage && !p.year ? '#life' : undefined
  return router.push({ query: { ...p }, hash })
}

function newestYear() {
  return heads.value.length ? new Date(heads.value[0].timestamp).getFullYear() : thisYear
}

function newestMonth(year: number) {
  const months = years.value.get(year)?.months
  if (months) return Math.max(...months.keys())
  return year === thisYear ? now.getMonth() + 1 : 12
}

async function goToLevel(to: Level) {
  if (to === level.value) return
  if (to === 'life') return show({})
  const year = period.value.year ?? lastPeriod.value.year ?? newestYear()
  if (to === 'year') return show({ year })
  if (to === 'month') {
    const month = lastPeriod.value.year === year ? lastPeriod.value.month : undefined
    return show({ year, month: month ?? newestMonth(year) })
  }
  // Day: the timeline, at the newest entry of the period
  const entry = newestEntryIn(period.value)
  if (entry) await openEntry(entry)
  else await router.push({ name: 'timeline' })
}

function newestEntryIn({ year, month }: LifePeriod): string | undefined {
  if (!year) return undefined
  const summary = years.value.get(year)?.months.get(month ?? newestMonth(year))
  return summary?.days.get(Math.max(...summary.days.keys()))
}

function shifted(by: 1 | -1): LifePeriod | null {
  const { year, month } = period.value
  if (!year) return null
  if (!month) return parsePeriod({ year: year + by }, now).year ? { year: year + by } : null
  const date = new Date(year, month - 1 + by, 1)
  const p = { year: date.getFullYear(), month: date.getMonth() + 1 }
  return parsePeriod(p, now).month ? p : null
}
const previous = computed(() => shifted(-1))
const next = computed(() => shifted(1))

const heading = computed(() => {
  const { year, month } = period.value
  if (!year) return t('life.title')
  if (!month) return String(year)
  return new Date(year, month - 1, 1).toLocaleDateString(locale.value, {
    month: 'long',
    year: 'numeric',
  })
})

function entryCount(n: number) {
  return t('life.entries', { n }, n)
}

// --- Life ---

const oldestShown = computed(() => {
  const oldest = heads.value.length
    ? new Date(heads.value[heads.value.length - 1].timestamp).getFullYear()
    : thisYear
  const asked = parsePeriod({ year: route.query.from }, now).year ?? thisYear
  const oldestEvent = events.value.at(-1)?.start.year ?? thisYear
  return Math.min(oldest, oldestEvent, asked)
})
// A period can reach into the years ahead
const newestShown = computed(() => Math.max(thisYear, events.value[0]?.start.year ?? thisYear))

const birth = computed(() => parseBirth(props.born))
const age = computed(() => {
  const years = birth.value && period.value.year ? period.value.year - birth.value.year : 0
  return years > 0 ? years : null
})
const hasBefore = computed(() => {
  const born = birth.value
  if (!born) return false
  const oldest = heads.value.at(-1)
  const birthTime = new Date(born.year, (born.month ?? 1) - 1, born.day ?? 1).getTime()
  return (
    (!!oldest && oldest.timestamp < birthTime) || events.value.some((e) => isBeforeBirth(e, born))
  )
})

interface DecadeSection {
  decade: number
  /** Before the birth of the diary's keeper */
  before: boolean
  years: number[]
  count: number
  events: LifeEvent[]
  bars: ChapterBar[]
}

const isWide = useMediaQuery('(min-width: 640px)')
const maxLanes = computed(() => (isWide.value ? MAX_LANES.wide : MAX_LANES.phone))
const lanes = computed(() => chapterLanes(chapters.value, maxLanes.value))
const colors = computed(() => chapterColors(possibleChapters.value))
/** Newest first, like the list */
const legend = computed(() => chapters.value.filter((e) => lanes.value.has(e.id)).reverse())
const listColors = computed(() => new Map(legend.value.map((e) => [e.id, colors.value.get(e.id)!])))
/** The shown chapters each milestone belongs to: it is on their page and lies in their time */
const chaptersOf = computed(() => {
  const tagsOf = new Map(
    legend.value.map(({ id }) => {
      const page = pagesStore.byId.get(id)
      return [id, page ? pagesStore.tagsWithin(page) : []]
    }),
  )
  return new Map(
    shownMilestones.value.map((entry) => {
      const { from } = toMilestone(entry, '')
      const ids = legend.value
        .filter((c) => c.from <= from && from <= c.to)
        .filter((c) => tagsOf.get(c.id)?.some((tag) => entry.tags?.includes(tag)))
        .map((c) => c.id)
      return [entry._id, ids]
    }),
  )
})
const withoutRoom = computed(() => chapters.value.filter((e) => !lanes.value.has(e.id)))
const laneCount = computed(() => Math.max(0, ...[...lanes.value.values()].map((n) => n + 1)))

function sectionOf(decade: number, before: boolean): DecadeSection {
  const born = birth.value
  const shown = yearsOf(decade).filter(
    (y) => y <= thisYear && (!born || (before ? y < born.year : y >= born.year)),
  )
  return {
    decade,
    before,
    years: shown,
    bars: barsOf(decade, before),
    count: shown.reduce((sum, y) => sum + (years.value.get(y)?.count ?? 0), 0),
    events: events.value.filter(
      (e) => decadeOf(e.start.year) === decade && (!!born && isBeforeBirth(e, born)) === before,
    ),
  }
}

function barsOf(decade: number, before: boolean) {
  const born = birth.value
  if (!born) return chapterBars(events.value, lanes.value, decade, decade + 9)
  // The year of the birth has a place in both parts
  if (before) {
    const older = events.value.filter((e) => isBeforeBirth(e, born))
    return chapterBars(older, lanes.value, decade, Math.min(decade + 9, born.year))
  }
  const first = Math.max(decade, born.year)
  return chapterBars(events.value, lanes.value, first, decade + 9).map((bar) =>
    isBeforeBirth(bar.chapter, born) ? { ...bar, bottom: null } : bar,
  )
}

/** Newest first: the life, then what was before it */
const sections = computed(() => {
  const born = birth.value?.year
  const life = decadesBetween(newestShown.value, born ?? oldestShown.value)
  const before =
    born !== undefined && hasBefore.value ? decadesBetween(born, oldestShown.value) : []
  return [
    ...life.map((d) => sectionOf(d, false)),
    // The decade of the birth may have nothing before it
    ...before.map((d) => sectionOf(d, true)).filter((s) => s.years.length || s.events.length),
  ]
})
const earlierDecade = computed(() => decadeOf(oldestShown.value) - 10)

function showEarlier() {
  // Kept in the address, so it is still there after going back from a year
  const decade = earlierDecade.value
  const hash = `#decade-${decade}${birth.value ? '-before' : ''}`
  router.replace({ query: { from: decade }, hash })
}

function yearsOf(decade: number) {
  return Array.from({ length: 10 }, (_, i) => decade + i)
}

const busiestYear = computed(() => Math.max(1, ...[...years.value.values()].map((y) => y.count)))

function yearShade(year: number) {
  const count = years.value.get(year)?.count
  if (!count) return undefined
  return { backgroundColor: `rgb(96 165 250 / ${0.15 + 0.4 * (count / busiestYear.value)})` }
}

// --- Year ---

const monthRows = computed(() => {
  const year = period.value.year!
  const last = year === thisYear ? now.getMonth() + 1 : 12
  return Array.from({ length: last }, (_, i) => {
    const month = last - i
    const summary = years.value.get(year)?.months.get(month)
    const inMonth = eventsIn(year, month)
    const covered = inMonth
      .filter((e) => e.kind === 'period')
      .map((e) => daysCovered(e, year, month))
      .filter((c) => c !== null)
    return {
      month,
      name: new Date(year, month - 1, 1).toLocaleDateString(locale.value, { month: 'long' }),
      dayCount: monthLength(month, year),
      // One bar from the first to the last day any period covers
      covered: covered.length
        ? [Math.min(...covered.map((c) => c[0])), Math.max(...covered.map((c) => c[1]))]
        : null,
      // Named once, in the month it began or, if that was earlier, in January
      events: [
        ...events.value.filter(
          (e) => beganUnseen(e) && e.start.year === year && e.start.month === month,
        ),
        ...inMonth.filter((e) => month === 1 || e.from >= dayKey(year, month, 1)),
      ],
      count: summary?.count ?? 0,
      days: summary?.days,
    }
  })
})

// --- Month ---

const weekdays = computed(() =>
  Array.from({ length: 7 }, (_, i) =>
    // 1 January 2024 was a Monday
    new Date(2024, 0, 1 + i).toLocaleDateString(locale.value, { weekday: 'short' }),
  ),
)
const leadingBlanks = computed(
  () => (new Date(period.value.year!, period.value.month! - 1, 1).getDay() + 6) % 7,
)
const monthSummary = computed(() =>
  years.value.get(period.value.year ?? 0)?.months.get(period.value.month ?? 0),
)
const monthEvents = computed(() => {
  const { year, month } = period.value
  return year && month ? eventsIn(year, month) : []
})
function daysOf(list: LifeEvent[]) {
  const days = new Set<number>()
  for (const e of list) {
    const covered = daysCovered(e, period.value.year!, period.value.month!)
    if (covered) for (let d = covered[0]; d <= covered[1]; d++) days.add(d)
  }
  return days
}
const periodDays = computed(() => daysOf(monthEvents.value.filter((e) => e.kind === 'period')))
const milestoneDays = computed(() =>
  daysOf(monthEvents.value.filter((e) => e.kind === 'milestone')),
)
const emptyDay = ref<number | null>(null)
const writing = ref(false)

function dateOf(day: number) {
  // Noon, so the entry is on the same day in the timeline
  return new Date(period.value.year!, period.value.month! - 1, day, 12)
}

/** Days that can have an entry: not in the future. */
function canOpen(day: number) {
  return dateOf(day).setHours(0) <= Date.now()
}

function formatDay(day: number) {
  return dateOf(day).toLocaleDateString(locale.value, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function dayLabel(day: number) {
  return monthSummary.value?.days.has(day)
    ? t('life.dayWithEntry', { date: formatDay(day) })
    : formatDay(day)
}

const monthIds = computed(() => {
  const { year, month } = period.value
  if (!year || !month) return []
  const start = new Date(year, month - 1, 1).getTime()
  const end = new Date(year, month, 1).getTime()
  return heads.value.filter((e) => e.timestamp >= start && e.timestamp < end).map((e) => e.id)
})

function chooseDay(day: number) {
  const id = monthSummary.value?.days.get(day)
  if (id) return openEntry(id)
  emptyDay.value = day
}

async function writeOn(day: number) {
  if (writing.value) return
  writing.value = true
  try {
    const entry = await entriesStore.addEntry({
      timestamp: dateOf(day).getTime(),
      title: '',
      content: '',
    })
    await openEntry(entry._id)
    await nextTick()
    document
      .getElementById(entryDomId(entry._id))
      ?.querySelector<HTMLElement>('.entry-content-wrapper')
      ?.click()
  } catch (e) {
    console.error('Failed to add an entry', e)
    error.value = true
  } finally {
    writing.value = false
  }
}
</script>
