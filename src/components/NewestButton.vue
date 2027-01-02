<script setup lang="ts">
import { computed } from 'vue'
import { useWindowScroll, useWindowSize } from '@vueuse/core'
import { ArrowUpIcon } from '@heroicons/vue/24/outline'
import { useShowNewest } from '@/composables/useShowNewest'
import { useEntriesStore } from '@/stores/entries'
import { editSession } from '@/utils/editSession'

const entriesStore = useEntriesStore()
const showNewest = useShowNewest()
const { y } = useWindowScroll()
const { height } = useWindowSize()

// Someone who writes is where they want to be
const isShown = computed(
  () => !editSession.isActive() && (entriesStore.hasNewer || y.value > height.value),
)
</script>

<!-- Beside the timeline, once the newest entry is out of sight -->
<template>
  <button
    v-if="isShown"
    type="button"
    class="fixed bottom-4 right-4 z-10 flex items-center gap-1.5 h-9 min-w-9 justify-center xl:pl-3 xl:pr-4 rounded-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white shadow-sm"
    :title="$t('nav.newest')"
    data-test="newest-entry"
    @click="showNewest"
  >
    <ArrowUpIcon />
    <span class="max-xl:sr-only">{{ $t('nav.newest') }}</span>
  </button>
</template>
