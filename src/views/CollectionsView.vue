<template>
  <div class="px-4 py-6 space-y-8 pb-20">
    <header class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-3xl font-serif text-gray-900 dark:text-gray-100 tracking-tight">
          {{ $t('pages.title') }}
        </h1>
        <button
          type="button"
          class="btn-primary"
          :disabled="readOnly"
          data-test="new-page"
          @click="openNew()"
        >
          {{ $t('pages.new') }}
        </button>
      </div>
      <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('pages.intro') }}</p>
    </header>

    <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
      {{ $t('pages.failedToLoad') }}
    </p>
    <p
      v-if="pagesStore.unreadableCount > 0"
      class="text-sm text-amber-700 dark:text-amber-400"
      data-test="pages-unreadable"
    >
      {{ $t('pages.unreadable', { n: pagesStore.unreadableCount }, pagesStore.unreadableCount) }}
    </p>
    <p v-if="!ready && !failed" class="text-sm text-gray-500" role="status">
      {{ $t('common.loading') }}
    </p>
    <p
      v-else-if="ready && pagesStore.loaded && pagesStore.pages.length === 0"
      class="text-gray-500 dark:text-gray-400 italic"
      data-test="pages-empty"
    >
      {{ $t('pages.empty') }}
    </p>

    <div v-if="ready && pagesStore.pages.length > 0" class="space-y-4">
      <div
        class="flex rounded-lg p-0.5 bg-gray-200 dark:bg-gray-800"
        role="group"
        :aria-label="$t('pages.kind')"
      >
        <button
          v-for="k in PAGE_KINDS"
          :key="k"
          type="button"
          class="flex-1 min-h-11 px-1 rounded-md transition-colors"
          :class="
            k === kind
              ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
              : 'text-gray-900 dark:text-gray-100 hover:bg-gray-300 dark:hover:bg-gray-700'
          "
          :aria-pressed="k === kind"
          :data-test="`kind-tab-${k}`"
          @click="chosenKind = k"
        >
          {{ $t(`pages.kindsPlural.${k}`) }}
          <span class="ml-1 text-xs opacity-70">{{ pagesByKind[k].length }}</span>
        </button>
      </div>
      <p
        v-if="pagesByKind[kind].length === 0 && hiddenByKind[kind] === 0"
        class="text-gray-500 dark:text-gray-400 italic"
        data-test="kind-empty"
      >
        {{ $t('pages.kindEmpty') }}
      </p>
      <section
        v-for="group in shownGroups"
        :key="group.key"
        class="space-y-2"
        data-test="page-group"
      >
        <h2 v-if="group.heading" class="text-lg break-words text-gray-900 dark:text-gray-100">
          {{ group.heading }}
        </h2>
        <ul class="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <li v-for="page in group.pages" :key="page._id" :class="{ 'col-span-full': isMe(page) }">
            <RouterLink
              :to="pageRoute(page._id)"
              class="h-full rounded-xl overflow-hidden border bg-white dark:bg-gray-800 shadow-sm hover:shadow-md transition-shadow"
              :class="
                isMe(page)
                  ? 'flex border-amber-600 dark:border-amber-400'
                  : 'block border-gray-200 dark:border-gray-700'
              "
              data-test="page-card"
            >
              <div
                class="page-icon relative aspect-[4/3] bg-amber-50 dark:bg-gray-700 flex items-center justify-center text-amber-700/60 dark:text-amber-100/50"
                :class="{ 'w-1/3 shrink-0': isMe(page) }"
              >
                <PageCover :page="page"><PageKindIcon :kind="page.kind" /></PageCover>
                <span
                  v-if="isChapter(page)"
                  class="chapter-mark absolute bottom-1.5 left-1.5 h-5 px-1.5 flex items-center rounded-full bg-black/60 text-white"
                  role="img"
                  :title="$t('pages.isChapter')"
                  :aria-label="$t('pages.isChapter')"
                  data-test="page-chapter"
                >
                  <ViewColumnsIcon />
                </span>
                <span
                  v-if="page.restricted"
                  class="chapter-mark absolute top-1.5 left-1.5 h-5 px-1.5 flex items-center rounded-full bg-black/60 text-white"
                >
                  <LockedMark />
                </span>
                <span
                  v-if="entriesOf(page).length"
                  class="absolute bottom-1.5 right-1.5 min-w-5 px-1.5 rounded-full bg-black/60 text-white text-xs leading-5 text-center"
                  :title="entryCount(page)"
                  data-test="page-count"
                >
                  <span aria-hidden="true">{{ entriesOf(page).length }}</span>
                  <span class="sr-only">{{ entryCount(page) }}</span>
                </span>
              </div>
              <div class="p-3 min-w-0" :class="{ 'self-center': isMe(page) }">
                <div class="font-medium break-words text-gray-900 dark:text-gray-100">
                  {{ page.title || page.tag }}
                </div>
                <!-- Tells apart people with the same name -->
                <div
                  v-if="sharesName(page)"
                  class="text-xs break-words text-gray-500 dark:text-gray-400"
                  data-test="page-card-tag"
                >
                  #{{ page.tag }}
                </div>
                <div
                  v-if="isMe(page)"
                  class="text-sm text-amber-700 dark:text-amber-400"
                  data-test="page-me"
                >
                  {{ $t('pages.self') }}
                </div>
                <div
                  v-if="summary(page)"
                  class="text-xs text-gray-500 dark:text-gray-400 mt-0.5"
                  data-test="page-summary"
                >
                  {{ summary(page) }}
                </div>
                <PeopleNames
                  v-if="people.has(page._id)"
                  :people="people.get(page._id)!"
                  class="mt-2"
                />
              </div>
            </RouterLink>
          </li>
        </ul>
      </section>
      <HiddenCollections :count="hiddenByKind[kind]" />
    </div>

    <section v-if="freeTags.length > 0 && !readOnly" data-test="free-tags">
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-lg text-gray-900 dark:text-gray-100">{{ $t('pages.fromTags') }}</h2>
        <button
          type="button"
          class="tap-target shrink-0"
          :class="renaming ? 'text-amber-600 dark:text-amber-400' : 'text-text-light'"
          :title="$t('pages.renameTags')"
          :aria-label="$t('pages.renameTags')"
          :aria-pressed="renaming"
          data-test="rename-tags"
          @click="renaming = !renaming"
        >
          <PencilIcon />
        </button>
      </div>
      <p class="text-sm text-gray-600 dark:text-gray-400 mb-3" data-test="free-tags-hint">
        {{ $t(renaming ? 'pages.renameTagsHint' : 'pages.fromTagsHint') }}
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="tag in shownTags"
          :key="tag"
          type="button"
          class="btn-secondary !px-3 !py-1.5"
          data-test="free-tag"
          @click="renaming ? (renamingTag = tag) : openNew(tag)"
        >
          {{ tag }}
          <span class="ml-1.5 text-gray-500 dark:text-gray-400">{{ tagCounts.get(tag) }}</span>
        </button>
        <button
          v-if="shownTags.length < freeTags.length"
          type="button"
          class="btn-secondary !px-3 !py-1.5"
          @click="showAllTags = true"
        >
          {{ $t('pages.showAllTags', { n: freeTags.length }) }}
        </button>
      </div>
    </section>

    <NewPageModal
      v-if="showNew"
      :initial-tag="newTag"
      :initial-kind="kind"
      :tag-counts="tagCounts"
      @close="showNew = false"
      @created="onCreated"
    />
    <RenameTagModal
      v-if="renamingTag"
      :tag="renamingTag"
      :count="tagCounts.get(renamingTag) ?? 0"
      @close="onRenamed"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useLocalStorage, watchDebounced } from '@vueuse/core'
import { PencilIcon, ViewColumnsIcon } from '@heroicons/vue/24/outline'
import HiddenCollections from '@/components/HiddenCollections.vue'
import LockedMark from '@/components/LockedMark.vue'
import NewPageModal from '@/components/NewPageModal.vue'
import PageCover from '@/components/PageCover.vue'
import PageKindIcon from '@/components/PageKindIcon.vue'
import PeopleNames from '@/components/PeopleNames.vue'
import RenameTagModal from '@/components/RenameTagModal.vue'
import { useJourneyPeople } from '@/composables/useJourneyPeople'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore, type EntryRef } from '@/stores/pages'
import { PAGE_KINDS, type Page, type PageKind } from '@/types/page'
import { byCount, isSameTag } from '@/utils/tags'
import { formatEventDates, spanOf, toPeriod } from '@/utils/lifeEvents'
import { pagesByGroup } from '@/utils/pageGroups'
import { overlayStack } from '@/utils/overlayStack'
import { pageRoute } from '@/utils/pageRoute'

const FEW_TAGS = 12
const isKind = (kind: string): kind is PageKind => (PAGE_KINDS as readonly string[]).includes(kind)

const { t, locale } = useI18n()
const router = useRouter()
const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const pagesStore = usePagesStore()

const failed = ref(false)
const tagged = ref(new Map<string, EntryRef[]>())
const readOnly = computed(() => lockStore.encryptionEnabled && !lockStore.keyring)

/** The order of journeys and people depends on their entries, so nothing shows before they are known */
const ready = ref(false)

let latestRefresh = 0
async function refresh(): Promise<void> {
  const run = ++latestRefresh
  failed.value = false
  try {
    const allTags = entriesStore.loadAllTags()
    await pagesStore.ensureLoaded()
    // Finding all tags takes longer, and only the list below the collections needs them
    const ofPages = await pagesStore.entriesByTag(pagesStore.tags)
    if (run !== latestRefresh) return
    tagged.value = new Map([...tagged.value, ...ofPages])
    ready.value = pagesStore.loaded
    await allTags
    const all = await pagesStore.entriesByTag([
      ...new Set([...entriesStore.allTags, ...pagesStore.tags]),
    ])
    if (run === latestRefresh) tagged.value = all
  } catch (e) {
    console.error('Failed to load collections', e)
    failed.value = true
    // Better in the wrong order than not at all
    ready.value = true
  }
}
onMounted(refresh)
// The diary was unlocked while this page is open
watch(() => lockStore.keyring, refresh)
// Entries changed on another device arrive in batches
watchDebounced(() => pagesStore.syncedEntries, refresh, { debounce: 500 })

/** The most used tags first */
const tagCounts = computed(
  () =>
    new Map(
      [...tagged.value]
        .map(([name, entries]) => ({
          name,
          count: entries.length,
          latest: entries.at(-1)?.timestamp ?? -Infinity,
        }))
        .sort(byCount)
        .map(({ name, count }) => [name, count]),
    ),
)

const people = useJourneyPeople(tagged)

const isHidden = (page: Page) => !!page.restricted && !lockStore.entriesUnlocked
/** Locked collections are left out until they are unlocked */
const shownPages = computed(() => pagesStore.pages.filter((p) => !isHidden(p)))
// Kinds from a newer version of the app go under "other"
const kindOf = (page: Page): PageKind => (isKind(page.kind) ? page.kind : 'other')

const pagesByKind = computed(() => {
  const groups: Record<PageKind, Page[]> = { journey: [], person: [], other: [] }
  for (const page of shownPages.value) groups[kindOf(page)].push(page)
  // A journey without entries is new, so it comes first
  groups.journey.sort((a, b) => byLatestEntry(a, b, Infinity))
  // The keeper's page, then those last written about, and those without entries at the end
  groups.person.sort((a, b) => Number(isMe(b)) - Number(isMe(a)) || byLatestEntry(a, b, -Infinity))
  groups.other.sort(byTitle)
  return groups
})

const hiddenByKind = computed(() => {
  const counts: Record<PageKind, number> = { journey: 0, person: 0, other: 0 }
  for (const page of pagesStore.pages) if (isHidden(page)) counts[kindOf(page)]++
  return counts
})

/** The tab last chosen on this device */
const chosenKind = useLocalStorage<string>('memoir_collections_kind', '')
const kind = computed<PageKind>(() =>
  isKind(chosenKind.value)
    ? chosenKind.value
    : (PAGE_KINDS.find((k) => pagesByKind.value[k].length > 0) ??
      PAGE_KINDS.find((k) => hiddenByKind.value[k] > 0) ??
      'journey'),
)

/** The entries on each collection, by its id */
const entriesById = computed(
  () => new Map(pagesStore.pages.map((p) => [p._id, pagesStore.entriesOn(p, tagged.value)])),
)
const entriesOf = (page: Page) => entriesById.value.get(page._id) ?? []
const byTitle = (a: Page, b: Page) => a.title.localeCompare(b.title, locale.value)
/** Newest entry first. `without` is the time that counts for one without entries. */
function byLatestEntry(a: Page, b: Page, without: number): number {
  const latest = (p: Page) => entriesOf(p).at(-1)?.timestamp ?? without
  if (latest(a) === latest(b)) return byTitle(a, b)
  return latest(b) > latest(a) ? 1 : -1
}

/** The collections in view under their groups, or without headings if there are none */
const shownGroups = computed(() => {
  const all = pagesByKind.value[kind.value]
  const own = all.filter(isMe)
  const groups = pagesByGroup(
    all.filter((page) => !isMe(page)),
    locale.value,
    (page) => (kind.value === 'journey' ? undefined : page.group),
  )
  const hasGroups = groups.some((group) => group.name)
  return [
    // The keeper's page stays above all groups
    ...(own.length ? [{ key: 'me', heading: '', pages: own }] : []),
    ...groups.map((group) => ({
      key: `group ${group.name ?? ''}`,
      pages: group.pages,
      heading: group.name ?? (hasGroups ? t('pages.noGroup') : ''),
    })),
  ]
})

const entryCount = (page: Page) =>
  t('pages.entryCount', { n: entriesOf(page).length }, entriesOf(page).length)

// Only people: journeys of the same name differ in their dates, shown anyway
const sharesName = (page: Page) =>
  !!page.tag &&
  page.kind === 'person' &&
  shownPages.value.some(
    (p) =>
      p._id !== page._id && p.kind === 'person' && isSameTag(p.title.trim(), page.title.trim()),
  )
const isMe = (page: Page) => page._id === pagesStore.me?._id
/** Drawn beside the years in the life view, by choice or because it is long */
const isChapter = (page: Page) => !isMe(page) && !!toPeriod(page, spanOf(entriesOf(page)))?.chapter

/** The period, as in the life view. A person's one is told on their page only. */
function summary(page: Page): string {
  const period = page.kind === 'person' ? null : toPeriod(page, spanOf(entriesOf(page)))
  if (!period) return entriesOf(page).length === 0 && !isMe(page) ? t('pages.noEntries') : ''
  const date = formatEventDates(period, locale.value)
  return period.ongoing ? t('life.since', { date }) : date
}

const showAllTags = ref(false)
const freeTags = computed(() =>
  [...tagCounts.value.keys()].filter((tag) => !pagesStore.byTag.has(tag)),
)
const shownTags = computed(() =>
  showAllTags.value ? freeTags.value : freeTags.value.slice(0, FEW_TAGS),
)

/** Tapping a tag renames it instead of giving it a page */
const renaming = ref(false)
const renamingTag = ref<string>()
async function onRenamed(): Promise<void> {
  renamingTag.value = undefined
  // Also when it was cancelled: it can have stopped halfway
  await refresh()
}

const showNew = ref(false)
const newTag = ref<string>()
function openNew(tag?: string): void {
  newTag.value = tag
  showNew.value = true
}

async function onCreated(page: Page): Promise<void> {
  showNew.value = false
  // Going back shows it in the list
  chosenKind.value = page.kind
  await nextTick()
  // The dialog's history entry, left under the page, would turn one press of
  // Back into two, past the question about unsaved changes
  await overlayStack.historySettled()
  await router.push(pageRoute(page._id))
}
</script>

<style scoped>
.page-icon :deep([data-slot='icon']) {
  width: 2.5rem;
  height: 2.5rem;
}
.page-icon .chapter-mark :deep([data-slot='icon']) {
  width: 0.875rem;
  height: 0.875rem;
}
</style>
