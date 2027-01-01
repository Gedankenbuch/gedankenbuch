<template>
  <p
    v-if="count > 0 || entries > 0"
    class="flex flex-wrap items-center gap-x-3 text-sm text-gray-500 dark:text-gray-400"
    data-test="hidden-collections"
  >
    <span class="flex items-center gap-1.5">
      <LockClosedIcon class="shrink-0" />
      <span>
        <template v-if="count">{{ $t('pages.hiddenCount', { n: count }, count) }}</template>
        {{ entries ? $t('pages.hiddenEntries', { n: entries }, entries) : '' }}
      </span>
    </span>
    <button
      type="button"
      class="tap-target underline hover:text-gray-900 dark:hover:text-gray-100"
      data-test="unlock-collections"
      @click="showLocked"
    >
      {{ $t('pages.unlock') }}
    </button>
  </p>
</template>

<script setup lang="ts">
import { LockClosedIcon } from '@heroicons/vue/24/outline'
import { useShowLocked } from '@/composables/useConfirmPin'

/** Tells that locked collections or entries are left out of a list, and unlocks them. */
withDefaults(
  defineProps<{
    /** Of the collections */
    count?: number
    entries?: number
  }>(),
  { count: 0, entries: 0 },
)

const showLocked = useShowLocked()
</script>
