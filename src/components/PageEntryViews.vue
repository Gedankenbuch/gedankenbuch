<template>
  <div class="space-y-3">
    <PageEntryList
      v-if="view === 'list'"
      :entries="shown"
      :tag="tag"
      :removing="removing"
      @open="emit('open', $event)"
      @remove="emit('remove', $event)"
    />

    <!-- The negative margin lines the days up with the page; DayContainer has its own -->
    <div
      v-else-if="view === 'full'"
      class="on-page-background -mx-2.5"
      data-test="page-entries-full"
    >
      <DayContainer
        v-for="group in groups"
        :key="group.key"
        :date="group.key"
        :entries="group.entries"
        hide-add
      />
    </div>

    <template v-else-if="view === 'gallery'">
      <PictureGallery
        v-if="listed.length"
        :entries="listed"
        :limit="limit"
        :months="!!tag && severalMonths"
        :open-entry="select"
        class="grid-cols-3 sm:grid-cols-4 gap-2"
      />
      <p
        v-else
        class="text-sm text-gray-500 dark:text-gray-400"
        data-test="page-no-pictures"
      >
        {{ $t('pages.noPictures') }}
      </p>
    </template>

    <div v-else class="space-y-6" data-test="page-entries-grid">
      <section v-for="group in groups" :key="group.key">
        <h3 v-if="tag" class="mb-3 text-lg text-gray-900 dark:text-gray-100">{{ formatMonth(group.entries[0]) }}</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <EntryCard
            v-for="entry in group.entries"
            :key="entry._id"
            :entry="entry"
            role="button"
            tabindex="0"
            @click="select(entry._id)"
            @keydown.enter.self="select(entry._id)"
          />
        </div>
      </section>
    </div>

    <button
      v-if="shown.length < listed.length"
      ref="more"
      type="button"
      class="btn-secondary"
      data-test="page-show-more"
      @click="showMore"
    >
      {{ $t('pages.showMore') }}
    </button>

    <EntrySelectionBar :fixed-tag="tag" />

    <EntrySidePanel ref="panel" :entry="selected" @close="closePanel" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useIntersectionObserver } from '@vueuse/core'
import type { Entry } from '@/types'
import { editSession } from '@/utils/editSession'
import { entryPhotos } from '@/utils/entryPhotos'
import { groupEntries, type PageEntryView } from '@/utils/pageEntryView'
import DayContainer from './DayContainer.vue'
import EntryCard from './EntryCard.vue'
import { provideEntrySelection } from '@/composables/useEntrySelection'
import EntrySelectionBar from './EntrySelectionBar.vue'
import EntrySidePanel from './EntrySidePanel.vue'
import PageEntryList from './PageEntryList.vue'
import PictureGallery from './PictureGallery.vue'

import { entryDate } from '@/utils/entryTime'
const PAGE_SIZE = 20

const props = defineProps<{
  /** In the order to show them */
  entries: Entry[]
  /** Of the collection they are in; without one they are the entries of one month */
  tag?: string
  view: PageEntryView
  /** Offer to take entries off the page */
  removing?: boolean
}>()
const emit = defineEmits<{ (e: 'open', id: string): void; (e: 'remove', entry: Entry): void }>()

const { locale } = useI18n()

const limit = ref(PAGE_SIZE)
/** The entries that the view has something of to show */
const listed = computed(() =>
  props.view === 'gallery'
    ? props.entries.filter((e) => !e.isEncrypted && entryPhotos(e).length)
    : props.entries,
)
const shown = computed(() => listed.value.slice(0, limit.value))
const showMore = () => (limit.value += PAGE_SIZE)
// Scrolling on is enough; the button is for keyboards and screen readers
useIntersectionObserver(
  useTemplateRef<HTMLElement>('more'),
  ([{ isIntersecting }]) => {
    if (isIntersecting) showMore()
  },
  { rootMargin: '400px' },
)

const groups = computed(() => groupEntries(shown.value, props.view === 'grid' ? 'month' : 'day'))
const severalMonths = computed(() => groupEntries(listed.value, 'month').length > 1)

const panel = useTemplateRef<InstanceType<typeof EntrySidePanel>>('panel')
const selectedId = ref<string | null>(null)
const selected = computed(() => props.entries.find((e) => e._id === selectedId.value) ?? null)
// Deleted or without the tag now: don't reopen the panel if it comes back
watch(selected, (entry) => {
  if (!entry) selectedId.value = null
})

/** Shows an entry beside the page. */
async function select(id: string): Promise<void> {
  if (await editSession.leave()) selectedId.value = id
}

async function closePanel(): Promise<void> {
  if (await editSession.leave()) selectedId.value = null
}

/** Opens an entry for writing beside the page, in every view. */
async function edit(id: string): Promise<void> {
  selection.stop()
  await select(id)
  await nextTick()
  panel.value?.edit()
}

const selection = provideEntrySelection({
  order: () => listed.value.map((e) => e._id),
  onStart: () => (selectedId.value = null),
})
// Both turn a tap on an entry into something else
watch(
  () => props.removing,
  (removing) => removing && selection.stop(),
)
function toggleSelecting(): void {
  if (selection.active.value) selection.stop()
  else void selection.start()
}

defineExpose({ edit, select, selecting: selection.active, toggleSelecting })

function formatMonth(entry: Entry): string {
  return entryDate(entry).toLocaleDateString(locale.value, { month: 'long', year: 'numeric' })
}
</script>
