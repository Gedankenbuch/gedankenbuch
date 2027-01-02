<template>
  <!-- Above the grid view's side panel and the phone editing bar in it (z-510).
       The width is set by min/max because the editor's list placement overrides
       a plain width. -->
  <div
    class="z-[520] font-sans min-w-72 max-w-72 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-[var(--color-background)] shadow-lg py-1"
    :class="{ hidden: items.length === 0 }"
    role="listbox"
    :aria-label="$t('entry.emojiSuggestions')"
    data-test="emoji-suggestions"
  >
    <!-- mousedown.prevent keeps the focus, and the phone keyboard, in the text -->
    <button
      v-for="(emoji, index) in items"
      :key="emoji.char"
      ref="options"
      type="button"
      role="option"
      tabindex="-1"
      :aria-selected="index === selected"
      class="flex w-full items-center gap-3 px-3 py-1.5 pointer-coarse:min-h-11 text-left text-sm"
      :class="{ 'bg-gray-100 dark:bg-gray-800': index === selected }"
      @mousedown.prevent
      @mousemove="selected = index"
      @click="select(emoji)"
    >
      <span class="text-xl leading-none">{{ emoji.char }}</span>
      <span class="flex-1 min-w-0 truncate">{{
        locale === 'de' && emoji.label.de ? emoji.label.de : emoji.label.en
      }}</span>
      <span class="max-w-[45%] truncate text-xs text-gray-500 dark:text-gray-400"
        >:{{ emoji.codes[0] }}:</span
      >
    </button>
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSuggestionList } from '@/composables/useSuggestionList'
import type { Emoji } from '@/utils/emoji'

const props = defineProps<{ items: Emoji[]; select: (emoji: Emoji) => void }>()

const { locale } = useI18n()
const { selected, onKeyDown } = useSuggestionList(
  () => props.items,
  (emoji) => props.select(emoji),
  useTemplateRef<HTMLElement[]>('options'),
)

defineExpose({ onKeyDown })
</script>
