<template>
  <button
    type="button"
    class="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium"
    :class="
      iconOnly
        ? 'p-2 rounded'
        : 'min-h-11 max-w-full px-4 py-1.5 rounded-lg justify-between text-left'
    "
    :title="$t('lockedVisible.title')"
    :aria-label="`${$t('lockedVisible.title')}: ${$t('lockedVisible.hide')}`"
    data-test="locked-visible"
    @click="hideLocked"
  >
    <LockOpenIcon class="no-global-icon-hover shrink-0" />
    <template v-if="!iconOnly">
      <span class="min-w-0 flex-1 leading-tight">{{ $t('lockedVisible.title') }}</span>
      <span class="shrink-0 underline">{{ $t('lockedVisible.hide') }}</span>
    </template>
  </button>
</template>

<script setup lang="ts">
import { LockOpenIcon } from '@heroicons/vue/24/outline'
import { useHideLocked } from '@/composables/useHideLocked'

/** Warns that locked entries can be read at the moment, and covers them again. */
defineProps<{ iconOnly?: boolean }>()

const hideLocked = useHideLocked()
</script>
