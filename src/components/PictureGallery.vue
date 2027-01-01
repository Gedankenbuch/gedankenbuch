<template>
  <div class="grid" data-test="picture-gallery">
    <template v-for="(group, i) in groups" :key="group.key">
      <div
        v-if="years && yearOf(group) !== yearOf(groups[i - 1])"
        class="col-span-full text-3xl font-bold text-gray-700 border-b border-gray-300 pb-2 mb-2 sticky top-0 z-10 bg-soft pt-2"
        data-testid="year-separator"
      >
        {{ yearOf(group) }}
      </div>
      <div
        v-if="months"
        class="aspect-square flex items-center justify-center rounded-3xl dark:border-neutral-500 border-amber-50 border-4 shadow-lg bg-white/50 dark:bg-neutral-800/50 backdrop-blur-sm p-1 text-center font-bold text-neutral-500 dark:text-neutral-400 uppercase"
        :class="years ? 'text-xl tracking-widest' : 'leading-tight sm:text-xl'"
        data-test="gallery-month"
      >
        {{ formatMonth(group.entries[0]) }}
      </div>
      <template v-for="entry in group.entries" :key="entry._id">
        <!-- One covered picture stands for a locked entry -->
        <div
          v-if="isHidden(entry)"
          class="relative isolate aspect-square cursor-pointer overflow-hidden rounded-3xl"
          :title="$t('pages.unlock')"
          :data-date="localDateKey(entryTime(entry))"
          data-test="gallery-locked"
          @click="showLocked"
        >
          <EntryImage
            :entry="entry"
            :image="entryPhotos(entry)[0].name"
            :img-style="FILL"
            class="blur-2xl pointer-events-none"
            readonly
          />
          <LockOpenIcon class="w-8 h-8 absolute inset-0 m-auto text-gray-500" />
          <EntryTick :entry="entry" class="!rounded-3xl" />
        </div>
        <template v-else>
          <div
            v-for="photo in entryPhotos(entry)"
            :key="photo.name"
            class="relative isolate aspect-square"
            :data-date="localDateKey(entryTime(entry))"
            data-test="gallery-picture"
          >
            <EntryImage
              :entry="entry"
              :image="photo.name"
              :img-style="FILL"
              :all-images="images"
              :open-entry="openEntry"
              readonly
            />
            <span
              v-if="entry.restricted"
              class="absolute top-2 left-2 p-1 rounded-full bg-black/60 text-white pointer-events-none"
            >
              <LockedMark />
            </span>
            <EntryTick :entry="entry" class="!rounded-3xl" />
          </div>
        </template>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { LockOpenIcon } from '@heroicons/vue/24/outline'
import { useShowLocked } from '@/composables/useConfirmPin'
import { useLockStore } from '@/stores/lock'
import type { Entry } from '@/types'
import { entryPhotos } from '@/utils/entryPhotos'
import { entryDate, entryTime } from '@/utils/entryTime'
import { localDateKey } from '@/utils/localDate'
import { groupEntries } from '@/utils/pageEntryView'
import EntryImage from './EntryImage.vue'
import EntryTick from './EntryTick.vue'
import LockedMark from './LockedMark.vue'

/**
 * Every picture of some entries: of the whole diary, a collection or a month.
 * The parent sets the columns and gaps through `class`.
 */
const props = withDefaults(
  defineProps<{
    /** Those with pictures, in the order to show them */
    entries: Entry[]
    /** How many of them have tiles now; the large view leads through all */
    limit?: number
    /** Puts a heading before each year */
    years?: boolean
    /** Puts a tile with its name before the pictures of a month */
    months?: boolean
    /** Shows an entry instead of going to it in the timeline */
    openEntry?: (id: string) => void
  }>(),
  { limit: Infinity, openEntry: undefined },
)

const FILL = { height: '100%', maxHeight: 'none' }

const { locale } = useI18n()
const lockStore = useLockStore()
const showLocked = useShowLocked()

const isHidden = (entry: Entry) => !!entry.restricted && !lockStore.entriesUnlocked
const groups = computed(() => groupEntries(props.entries.slice(0, props.limit), 'month'))
const images = computed(() =>
  props.entries.flatMap(entryPhotos).map(({ entry, name }) => ({ entry, filename: name })),
)

const yearOf = (group?: { entries: Entry[] }) => group && entryDate(group.entries[0]).getFullYear()

function formatMonth(entry: Entry): string {
  return entryDate(entry).toLocaleDateString(locale.value, {
    month: 'short',
    ...(!props.years && { year: 'numeric' }),
  })
}
</script>
