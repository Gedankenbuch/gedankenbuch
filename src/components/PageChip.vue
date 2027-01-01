<template>
  <RouterLink
    :to="pageRoute(page._id)"
    class="flex items-center gap-2 min-h-11 p-1.5 pr-3 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm"
    data-test="page-link"
  >
    <span
      class="size-8 shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-amber-50 dark:bg-gray-700 text-amber-700 dark:text-amber-200"
    >
      <PageCover :page="page"><PageKindIcon :kind="page.kind" /></PageCover>
    </span>
    <span class="truncate">{{ page.title || page.tag }}</span>
  </RouterLink>
</template>

<script setup lang="ts">
import type { Page } from '@/types/page'
import { pageRoute } from '@/utils/pageRoute'
import PageCover from './PageCover.vue'
import PageKindIcon from './PageKindIcon.vue'

/** A link to a collection, with its picture. */
defineProps<{ page: Page }>()
</script>
