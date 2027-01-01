<template>
  <RouterLink
    v-for="page in pages"
    :key="page._id"
    :to="pageRoute(page._id)"
    class="shrink-0 flex items-center gap-2 p-1.5 pr-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors max-w-[220px]"
    data-test="birthday"
    @click="emit('open')"
  >
    <span
      class="size-10 sm:size-12 shrink-0 rounded overflow-hidden flex items-center justify-center bg-amber-50 dark:bg-gray-700 text-amber-700 dark:text-amber-200"
    >
      <PageCover :page="page">
        <UserIcon v-if="page.died" />
        <CakeIcon v-else />
      </PageCover>
    </span>
    <span class="min-w-0">
      <span class="block text-[10px] font-bold text-amber-700 dark:text-amber-300">
        {{ label(page) }}
      </span>
      <span class="block text-xs font-medium text-gray-800 dark:text-gray-200 truncate">
        {{ page.title || page.tag }}
      </span>
    </span>
  </RouterLink>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CakeIcon, UserIcon } from '@heroicons/vue/24/outline'
import type { Page } from '@/types/page'
import { yearsSinceBirth } from '@/utils/birthday'
import { pageRoute } from '@/utils/pageRoute'
import PageCover from './PageCover.vue'

/** People whose birthday is today, linked to their pages. */
defineProps<{ pages: Page[] }>()
const emit = defineEmits<{ (e: 'open'): void }>()

const { t } = useI18n()

function label(page: Page): string {
  const years = yearsSinceBirth(page.born, new Date())
  // No birthday to celebrate, and nobody turns an age after their death
  if (page.died) {
    return years === null ? t('onThisDay.born') : t('onThisDay.bornYearsAgo', { n: years }, years)
  }
  return years === null ? t('pages.born') : t('onThisDay.birthday', { n: years })
}
</script>
