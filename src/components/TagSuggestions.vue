<template>
  <!-- Above the grid view's side panel and the phone editing bar in it (z-510).
       The width is set by min/max because the editor's list placement overrides
       a plain width. -->
  <div
    class="z-[520] font-sans min-w-60 max-w-72 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--color-background)] shadow-lg py-1"
    :class="{ hidden: items.length === 0 }"
    role="listbox"
    :aria-label="$t('tags.suggestions')"
    data-test="tag-suggestions"
  >
    <!-- mousedown.prevent keeps the focus, and the phone keyboard, in the text -->
    <button
      v-for="(item, index) in items"
      :key="(item.isNew ? '+' : '#') + item.name"
      ref="options"
      type="button"
      role="option"
      tabindex="-1"
      :aria-selected="index === selected"
      class="flex w-full items-center gap-2 px-3 py-1.5 pointer-coarse:min-h-11 text-left text-sm"
      :class="{ 'bg-gray-100 dark:bg-gray-800': index === selected }"
      @mousedown.prevent
      @mousemove="selected = index"
      @click="select(item)"
    >
      <PlusIcon v-if="item.isNew" class="shrink-0 text-gray-500 dark:text-gray-400" />
      <PageKindIcon
        v-else-if="item.kind"
        :kind="item.kind"
        class="shrink-0 text-amber-600 dark:text-amber-500"
      />
      <HashtagIcon v-else class="shrink-0 text-gray-500 dark:text-gray-400" />
      <span class="truncate">{{
        item.isNew ? $t('tags.create', { value: item.name }) : item.name
      }}</span>
      <span v-if="item.called" class="truncate text-gray-500 dark:text-gray-400">{{
        item.called
      }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { HashtagIcon, PlusIcon } from '@heroicons/vue/24/outline'
import PageKindIcon from './PageKindIcon.vue'
import { useSuggestionList } from '@/composables/useSuggestionList'
import type { TagOption } from '@/utils/tagTyping'

const props = defineProps<{ items: TagOption[]; select: (item: TagOption) => void }>()

const { selected, onKeyDown } = useSuggestionList(
  () => props.items,
  (item) => props.select(item),
  useTemplateRef<HTMLElement[]>('options'),
)

defineExpose({ onKeyDown })
</script>
