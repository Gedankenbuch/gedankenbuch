<template>
  <ul
    class="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 divide-y divide-gray-100 dark:divide-gray-700"
  >
    <li v-for="entry in entries" :key="entry._id" class="relative flex items-start">
      <button
        type="button"
        class="flex-1 min-w-0 flex items-start gap-3 text-left px-4 py-3 text-sm cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded-xl"
        :class="{ '!pl-12': selection?.active.value }"
        :inert="selection?.active.value || undefined"
        data-test="page-entry"
        @click="emit('open', entry._id)"
      >
        <span class="flex-1 min-w-0">
          <span class="block text-xs text-gray-500 dark:text-gray-400">
            <time>{{ formatDate(entry) }}</time>
            <FlagIcon
              v-if="entry.milestone"
              class="inline-block align-[-3px] ml-1.5 text-blue-700 dark:text-blue-300"
              role="img"
              :aria-label="$t('milestones.one')"
            />
            <LockedMark
              v-if="entry.restricted"
              class="inline-block align-[-3px] ml-1.5 text-red-600 dark:text-red-400"
            />
          </span>
          <span
            v-if="entry.title || isHidden(entry)"
            class="block font-medium text-gray-900 dark:text-gray-100 break-words"
          >
            {{ entry.title || $t('common.locked') }}
          </span>
          <span
            v-if="!isHidden(entry)"
            class="text-gray-600 dark:text-gray-300 line-clamp-2 break-words"
            >{{ excerpt(entry) }}</span
          >
          <span
            v-if="otherTags(entry).length"
            class="flex flex-wrap gap-x-2 text-xs text-gray-500 dark:text-gray-400 break-words"
            data-test="page-entry-tags"
          >
            <span v-for="name in otherTags(entry)" :key="name" class="min-w-0" :title="fullTag(name)">#{{ labelOf(name) }}</span>
          </span>
        </span>
        <EntryThumbnail v-if="!isHidden(entry)" :entry="entry" class="size-16 shrink-0" />
      </button>
      <button
        v-if="removing"
        type="button"
        class="tap-target p-2 m-1 text-red-600 dark:text-red-400"
        :aria-label="$t('pages.removeTag', { tag })"
        :title="$t('pages.removeTag', { tag })"
        data-test="page-remove-entry"
        @click="emit('remove', entry)"
      >
        <XMarkIcon />
      </button>
      <EntryTick :entry="entry" in-row />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { FlagIcon } from '@heroicons/vue/24/solid'
import { useTagLabel } from '@/composables/useTagLabel'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Entry } from '@/types'
import { htmlToSearchText } from '@/utils/textSearch'
import { useEntrySelection } from '@/composables/useEntrySelection'
import LockedMark from './LockedMark.vue'
import EntryTick from './EntryTick.vue'
import EntryThumbnail from './EntryThumbnail.vue'

import { entryDate } from '@/utils/entryTime'
const props = defineProps<{
  /** In the order to show them */
  entries: Entry[]
  /** Of the collection they are in */
  tag?: string
  /** Offer to take entries off the page */
  removing?: boolean
}>()
const emit = defineEmits<{ (e: 'open', id: string): void; (e: 'remove', entry: Entry): void }>()

const { locale } = useI18n()
const lockStore = useLockStore()
const pagesStore = usePagesStore()
const selection = useEntrySelection()

const isHidden = (entry: Entry) => !!entry.restricted && !lockStore.entriesUnlocked
const { labelOf, fullTag } = useTagLabel()
/** The collection's own tag is on all of them, so it tells nothing */
const otherTags = (entry: Entry) =>
  isHidden(entry)
    ? []
    : (entry.tags ?? []).filter((t) => t !== props.tag && !pagesStore.isTagHidden(t))
const excerpt = (entry: Entry) => htmlToSearchText(entry.content).slice(0, 200)

function formatDate(entry: Entry): string {
  return entryDate(entry).toLocaleDateString(locale.value, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}
</script>
