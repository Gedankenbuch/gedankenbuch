<template>
  <span
    class="w-full min-h-11 px-2 -mx-2 box-content flex items-center gap-3 rounded hover:bg-gray-100 dark:hover:bg-gray-800"
  >
    <!-- The same look as on an entry: collections have a colour and an icon -->
    <span class="w-1/2 sm:w-2/5 shrink-0 flex text-sm">
      <span
        class="inline-flex min-w-0 items-center gap-1 px-2 py-1 rounded"
        :class="
          kind
            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100'
            : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
        "
        :data-test="kind ? 'collection-tag' : 'plain-tag'"
      >
        <PageKindIcon v-if="kind" :kind="kind" class="shrink-0" />
        <span class="truncate">{{ labelOf(tag) }}</span>
        <span v-if="kind" class="sr-only">({{ $t('stats.collection') }})</span>
      </span>
    </span>
    <span class="flex-1" aria-hidden="true">
      <span
        class="block h-3 rounded-sm bg-gray-600 dark:bg-gray-400"
        :style="{ width: `${(count / most) * 100}%` }"
      ></span>
    </span>
    <span class="min-w-8 text-right text-sm text-gray-600 dark:text-gray-400">
      <span aria-hidden="true">{{ count.toLocaleString(locale) }}</span>
      <span class="sr-only">{{ $t('life.entries', { n: count }, count) }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useTagLabel } from '@/composables/useTagLabel'
import PageKindIcon from './PageKindIcon.vue'

/** A tag in the statistics, with a bar for how often it is used. */
defineProps<{
  tag: string
  /** The kind of collection it has, if any */
  kind?: string
  count: number
  /** Uses of the tag with the longest bar */
  most: number
}>()

const { locale } = useI18n()
const { labelOf } = useTagLabel()
</script>
