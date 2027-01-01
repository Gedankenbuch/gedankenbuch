<template>
  <section
    ref="section"
    class="[--month-bar:3.5rem] scroll-mt-[env(safe-area-inset-top)]"
    data-test="life-month-entries"
  >
    <!-- Sticks to the top like the bar of a collection, so the view can be switched from anywhere -->
    <div
      class="sticky top-0 z-[35] mb-2 -mx-2.5 px-2.5 pt-[env(safe-area-inset-top)] bg-[var(--color-background-soft)]"
    >
      <div class="h-[var(--month-bar)] flex items-center justify-between gap-3">
        <p class="min-w-0 text-sm leading-tight text-gray-500 dark:text-gray-400">
          {{ name }} · {{ $t('pages.entryCount', { n: count }, count) }}
        </p>
        <div class="flex items-center gap-x-2 pointer-coarse:gap-x-0 shrink-0">
          <EntryViewSwitch :view="view" @choose="setView" />
          <button
            type="button"
            class="tap-target"
            :class="views?.selecting ? 'text-amber-600 dark:text-amber-400' : 'text-text-light'"
            :title="$t('selection.start')"
            :aria-label="$t('selection.start')"
            :aria-pressed="!!views?.selecting"
            data-test="page-select-entries"
            @click="views?.toggleSelecting()"
          >
            <CheckCircleIcon />
          </button>
        </div>
      </div>
    </div>

    <p v-if="failed" class="text-sm text-red-600 dark:text-red-400" role="alert">
      {{ $t('pages.failedToLoad') }}
    </p>
    <!-- Entries open beside the list, so the place in it isn't lost -->
    <PageEntryViews
      v-else
      ref="views"
      class="[--sticky-top:var(--month-bar)]"
      :entries="shown"
      :view="view"
      @open="views?.select($event)"
    />
    <HiddenCollections class="mt-2" :entries="entries.length - shown.length" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteUpdate } from 'vue-router'
import { useLocalStorage, watchDebounced } from '@vueuse/core'
import { CheckCircleIcon } from '@heroicons/vue/24/outline'
import db from '@/services/db'
import { decryptEntry, useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Entry } from '@/types'
import { editSession } from '@/utils/editSession'
import type { PageEntryView } from '@/utils/pageEntryView'
import EntryViewSwitch from './EntryViewSwitch.vue'
import HiddenCollections from './HiddenCollections.vue'
import PageEntryViews from './PageEntryViews.vue'

/** The entries of a month in the life view, which can be read and edited here. */
const props = defineProps<{
  /** Of the entries, in the order to show them */
  ids: string[]
  /** Name of the month */
  name: string
}>()

const entriesStore = useEntriesStore()
const lockStore = useLockStore()
const pagesStore = usePagesStore()

const entries = ref<Entry[]>([])
const failed = ref(false)
/** Without locked entries, of which the life view tells nothing but their number */
const shown = computed(() =>
  entries.value.filter((e) => !e.restricted || lockStore.entriesUnlocked),
)
// Known before the entries are read
const count = computed(() => props.ids.length - (entries.value.length - shown.value.length))

let latestLoad = 0
async function load(): Promise<void> {
  const load = ++latestLoad
  try {
    const found = await Promise.all((await db.getEntriesByIds(props.ids)).map(decryptEntry))
    if (load !== latestLoad) return
    // Text that is being written must not be replaced
    const kept = new Map(editSession.hasUnsaved() ? entries.value.map((e) => [e._id, e]) : [])
    entries.value = found.map((e) => kept.get(e._id) ?? e)
    failed.value = false
  } catch (e) {
    if (load !== latestLoad) return
    console.error('Failed to load the entries of a month', e)
    failed.value = true
  }
}
watch([() => props.ids.join(), () => lockStore.keyring], load, { immediate: true })
// Entries changed on another device
watchDebounced(() => pagesStore.syncedEntries, load, { debounce: 500 })

// The store reports every changed entry this way, also those the timeline
// hasn't loaded. New, moved and deleted ones change `ids`.
entriesStore.$onAction(({ name, args }) => {
  if (name !== 'updateEntryInState') return
  entries.value = entries.value.map((e) => (e._id === args[0] ? args[1] : e))
})

// Another month is the same page to the router, which only asks when leaving it
onBeforeRouteUpdate((to, from) => {
  const isSame = to.query.year === from.query.year && to.query.month === from.query.month
  return isSame || editSession.leave()
})

const section = useTemplateRef<HTMLElement>('section')
const views = useTemplateRef<InstanceType<typeof PageEntryViews>>('views')
const view = useLocalStorage<PageEntryView>('memoir_month_view', 'full')
async function setView(option: PageEntryView): Promise<void> {
  if (!(await editSession.leave())) return
  view.value = option
  await nextTick()
  // Another place in the entries means nothing in the new view
  section.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>
