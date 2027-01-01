<template>
  <div v-if="events.length || undated.length" class="space-y-6">
    <section v-if="events.length" data-test="page-life">
      <h2 class="text-sm text-gray-500 dark:text-gray-400">{{ $t('pages.life') }}</h2>
      <LifeEventList :events="shown" by-year />
      <button
        v-if="shown.length < events.length"
        type="button"
        class="tap-target mt-2 text-sm text-text-light hover:text-gray-900 dark:hover:text-gray-100"
        data-test="page-life-all"
        @click="showAll = true"
      >
        {{ $t('pages.showAllTags', { n: events.length }) }}
      </button>
    </section>
    <section v-if="undated.length" data-test="page-undated">
      <h2 class="text-sm text-gray-500 dark:text-gray-400 mb-2">
        {{ $t(events.length ? 'pages.undated' : 'pages.title') }}
      </h2>
      <ul class="flex flex-wrap gap-2">
        <li v-for="page in undated" :key="page._id" class="max-w-full"><PageChip :page="page" /></li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLockStore } from '@/stores/lock'
import { usePagesStore, type EntryRef } from '@/stores/pages'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import { milestoneTitle, spanOf, toMilestone, toPeriod, type LifeEvent } from '@/utils/lifeEvents'
import LifeEventList from './LifeEventList.vue'
import PageChip from './PageChip.vue'

/**
 * The milestones among a collection's entries and the collections inside it,
 * as the life view shows them. Those without a period follow below. A person
 * also has the journeys and periods they share an entry with. A single visit
 * doesn't make a chapter, such as a home, part of their life, so those need a
 * link to the person, in either direction.
 */
const props = defineProps<{ page: Page; entries: Entry[] }>()

// The entries of the person come below, so they mustn't be far down
const FEW_EVENTS = 10
const showAll = ref(false)

const { locale } = useI18n()
const lockStore = useLockStore()
const pagesStore = usePagesStore()

const isHidden = (item: { restricted?: boolean }) =>
  !!item.restricted && !lockStore.entriesUnlocked

const inside = computed(() => pagesStore.pagesIn(props.page._id))
const isChapter = (page: Page) => page.kind !== 'journey' && !!toPeriod(page)?.chapter
const collections = computed(() => {
  if (props.page.kind !== 'person') return inside.value
  const around = pagesStore.parentsOf(props.page).filter((p) => p.kind !== 'person' && isChapter(p))
  const tags = new Set(props.entries.filter((e) => !isHidden(e)).flatMap((e) => e.tags ?? []))
  const shared = [...tags].flatMap((tag) => {
    const page = pagesStore.byTag.get(tag)
    return page && page.kind !== 'person' && !isHidden(page) && !isChapter(page) ? [page] : []
  })
  return [...new Set([...inside.value, ...around, ...shared])]
})

/** The entries that give journeys without dates of their own their period, by tag */
const tagged = ref<Map<string, EntryRef[]>>()
let latestLoad = 0
watch(
  [
    () =>
      collections.value
        .filter((p) => p.kind === 'journey' && !p.start && !p.end)
        .flatMap(pagesStore.tagsWithin)
        .join('\n'),
    () => props.entries,
  ],
  async ([tags]) => {
    const load = ++latestLoad
    if (!tags) {
      tagged.value = new Map()
      return
    }
    try {
      const found = await pagesStore.entriesByTag([...new Set(tags.split('\n'))])
      if (load === latestLoad) tagged.value = found
    } catch (e) {
      console.error('Failed to load the dates of journeys', e)
    }
  },
  { immediate: true },
)

const periodOf = (page: Page) =>
  toPeriod(page, spanOf(pagesStore.entriesOn(page, tagged.value ?? new Map())))

/** Collections inside that can't be put in the list; known once the dates are */
const undated = computed(() =>
  tagged.value
    ? inside.value
        .filter((p) => !periodOf(p))
        .sort((a, b) => a.title.localeCompare(b.title, locale.value))
    : [],
)

/** Newest first, as in the life view */
const events = computed(() =>
  [
    ...props.entries
      .filter((e) => e.milestone && !isHidden(e))
      .map((e) => toMilestone(e, milestoneTitle(e))),
    ...collections.value.map(periodOf),
  ]
    .filter((e): e is LifeEvent => e !== null)
    .sort((a, b) => b.from - a.from || a.title.localeCompare(b.title, locale.value)),
)
const shown = computed(() => (showAll.value ? events.value : events.value.slice(0, FEW_EVENTS)))
</script>
