<template>
  <!-- Spans, because it is also used inside links and buttons -->
  <span
    v-if="people.length"
    class="flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-gray-600 dark:text-gray-400"
    data-test="people-names"
  >
    <span class="sr-only">{{ $t('pages.with') }}</span>
    <span
      v-for="person in shown"
      :key="person._id"
      class="flex items-center gap-1 min-w-0 max-w-full"
      data-test="person-name"
    >
      <span
        class="person-picture size-4 shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-amber-50 dark:bg-gray-700 text-amber-700 dark:text-amber-200"
        aria-hidden="true"
      >
        <PageCover :page="person"><PageKindIcon kind="person" /></PageCover>
      </span>
      <span class="truncate">{{ person.title || person.tag }}</span>
    </span>
    <span v-if="people.length > shown.length" :title="restNames" data-test="people-more">
      +{{ people.length - shown.length }}
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Page } from '@/types/page'
import PageCover from './PageCover.vue'
import PageKindIcon from './PageKindIcon.vue'

/** A quiet line with the people who took part in something. */
const props = defineProps<{ people: Page[] }>()

const FEW_PEOPLE = 3

// "+1" would take the room of the name it leaves out
const shown = computed(() =>
  props.people.length > FEW_PEOPLE + 1 ? props.people.slice(0, FEW_PEOPLE) : props.people,
)
const restNames = computed(() =>
  props.people
    .slice(shown.value.length)
    .map((p) => p.title || p.tag)
    .join(', '),
)
</script>

<style scoped>
.person-picture :deep([data-slot='icon']) {
  width: 0.75rem;
  height: 0.75rem;
}
</style>
