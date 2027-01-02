<script setup lang="ts">
import { useDark, useToggle } from '@vueuse/core'
import { useRoute } from 'vue-router'
import {
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  ListBulletIcon,
  MoonIcon,
  SunIcon,
  TableCellsIcon,
} from '@heroicons/vue/24/outline'
import { focusMode } from '@/composables/useFocusMode'
import { useConfigStore } from '@/stores/config'
import { SHORTCUT_KEYS, withKeys } from '@/utils/shortcuts'

defineEmits<{ (e: 'toggleFocusMode'): void }>()

const route = useRoute()
const config = useConfigStore()
const isDark = useDark()
const toggleDark = useToggle(isDark)
</script>

<!-- How the page looks, in the corner beside the text. In focus mode, only the way out of it is left. -->
<template>
  <div class="view-switches fixed top-2 right-1.5 z-10 flex flex-col" data-test="view-switches">
    <button
      type="button"
      class="switch"
      :title="withKeys($t(focusMode ? 'view.leaveFocus' : 'view.focus'), SHORTCUT_KEYS.focusMode)"
      :aria-label="$t(focusMode ? 'view.leaveFocus' : 'view.focus')"
      data-test="focus-switch"
      @click="$emit('toggleFocusMode')"
    >
      <component :is="focusMode ? ArrowsPointingInIcon : ArrowsPointingOutIcon" />
    </button>
    <template v-if="!focusMode">
      <button
        v-if="route.name === 'timeline'"
        type="button"
        class="switch"
        :title="$t(config.timelineViewMode === 'list' ? 'view.grid' : 'view.list')"
        :aria-label="$t(config.timelineViewMode === 'list' ? 'view.grid' : 'view.list')"
        data-test="grid-switch"
        @click="config.toggleTimelineViewMode()"
      >
        <component :is="config.timelineViewMode === 'list' ? TableCellsIcon : ListBulletIcon" />
      </button>
      <button
        type="button"
        class="switch"
        :title="$t(isDark ? 'common.light' : 'common.dark')"
        :aria-label="$t(isDark ? 'common.light' : 'common.dark')"
        data-test="theme-switch"
        @click="toggleDark()"
      >
        <component :is="isDark ? SunIcon : MoonIcon" />
      </button>
    </template>
  </div>
</template>

<style scoped>
@reference "../assets/main.css";

.switch {
  @apply flex items-center justify-center w-9 h-9 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-800;
}
.view-switches :deep([data-slot='icon']) {
  width: 1.125rem;
  height: 1.125rem;
}
</style>
