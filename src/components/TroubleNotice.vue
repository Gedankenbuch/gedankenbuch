<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ExclamationTriangleIcon } from '@heroicons/vue/24/outline'
import { useTrouble } from '@/composables/useTrouble'

const { stacked = false } = defineProps<{ stacked?: boolean }>()
const trouble = useTrouble()
</script>

<!-- In the menu when sync or the backup has stopped. Leads to where it can be fixed. -->
<template>
  <RouterLink
    v-if="trouble"
    :to="trouble.to"
    class="flex items-center bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 font-semibold rounded-lg"
    :class="
      stacked
        ? 'flex-col gap-0.5 px-0.5 py-1 text-center text-[11px] leading-tight'
        : 'gap-2 min-h-11 px-3 text-sm'
    "
    data-test="trouble"
  >
    <ExclamationTriangleIcon class="no-global-icon-hover shrink-0" />
    <span>{{ $t(trouble.label) }}</span>
  </RouterLink>
</template>
