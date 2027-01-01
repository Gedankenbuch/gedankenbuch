<template>
  <!-- A menu item. Says that typing works too, right where people look for the buttons. -->
  <button
    type="button"
    class="w-full px-4 py-2.5 min-h-11 flex items-center gap-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
    :aria-pressed="showFormatBar"
    data-test="format-toggle"
    @mousedown.prevent
    @click="showFormatBar = !showFormatBar"
  >
    <span class="w-4 shrink-0 text-center font-serif leading-none" aria-hidden="true">A</span>
    <span>
      {{ $t(showFormatBar ? 'formatting.hide' : 'formatting.show') }}
      <span class="block text-xs text-gray-500 dark:text-gray-400">{{
        $t('formatting.markdownHint', { example: $t('formatting.markdownExample') })
      }}</span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { showFormatBar } from '@/composables/useFormatBar'
</script>
