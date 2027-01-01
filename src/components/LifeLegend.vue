<template>
  <!-- Stays in sight while scrolling: the lines of the chapters have no names -->
  <div
    class="sticky z-[34] -mx-2.5 px-2.5 flex items-center gap-1 bg-[var(--color-background-soft)] top-[var(--legend-top,0px)] pt-[env(safe-area-inset-top)]"
    data-test="life-legend"
  >
    <button
      type="button"
      class="shrink-0 min-h-11 min-w-8 flex items-center gap-2 text-sm"
      :class="shown ? 'text-amber-600 dark:text-amber-400' : 'text-text-light'"
      :title="$t('life.chooseChapters')"
      :aria-label="$t('life.chooseChapters')"
      data-test="life-choose-chapters"
      @click="emit('choose')"
    >
      <ViewColumnsIcon />
      <span v-if="!chapters.length" aria-hidden="true">{{ $t('life.chapterList') }}</span>
    </button>
    <ul class="min-w-0 flex overflow-x-auto [scrollbar-width:none]">
      <li v-for="c in chapters" :key="c.id" class="shrink-0">
        <RouterLink
          :to="pageRoute(c.id)"
          class="min-h-11 px-2 flex items-center gap-1.5 text-sm text-gray-900 dark:text-gray-100 hover:underline"
        >
          <span
            class="w-[3px] bg-current h-4 rounded-full"
            :class="colors.get(c.id)"
            aria-hidden="true"
          ></span>
          <span class="max-w-40 truncate">{{ c.title || $t('common.untitled') }}</span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ViewColumnsIcon } from '@heroicons/vue/24/outline'
import type { LifeEvent } from '@/utils/lifeEvents'
import { pageRoute } from '@/utils/pageRoute'

/** Which color of line is which chapter, beside the button to choose them. */
defineProps<{
  chapters: LifeEvent[]
  colors: Map<string, string>
  shown: boolean
}>()
const emit = defineEmits<{ (e: 'choose'): void }>()
</script>
