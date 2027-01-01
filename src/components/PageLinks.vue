<template>
  <section v-if="links.length">
    <h2 class="text-sm text-gray-500 dark:text-gray-400 mb-2">
      {{ $t('pages.kindsPlural.person') }}
    </h2>
    <ul class="flex flex-wrap gap-2">
      <li v-for="{ page: other, count } in links" :key="other._id" class="max-w-full">
        <PageChip :page="other" :title="$t('pages.sharedEntries', { n: count }, count)" />
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import type { Entry } from '@/types'
import type { Page } from '@/types/page'
import PageChip from './PageChip.vue'

/** The people in a journey: those whose tag is on its entries. */
const props = defineProps<{ entries: Entry[] }>()

const lockStore = useLockStore()
const pagesStore = usePagesStore()

const links = computed(() => {
  const found = new Map<string, { page: Page; count: number }>()
  for (const { tags = [], restricted } of props.entries) {
    if (restricted && !lockStore.entriesUnlocked) continue
    for (const tag of new Set(tags)) {
      const page = pagesStore.byTag.get(tag)
      if (page?.kind !== 'person' || page._id === pagesStore.me?._id) continue
      if (page.restricted && !lockStore.entriesUnlocked) continue
      found.set(tag, { page, count: (found.get(tag)?.count ?? 0) + 1 })
    }
  }
  // The people who appear most first
  return [...found.values()].sort((a, b) => b.count - a.count)
})
</script>
