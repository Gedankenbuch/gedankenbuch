<template>
  <div class="flex items-center gap-1.5 font-sans">
    <button
      type="button"
      class="px-2.5 py-1 rounded-md border border-gray-300 dark:border-gray-600 text-sm text-text-light hover:bg-gray-100 dark:hover:bg-gray-800"
      :title="withKeys($t('common.cancel'), 'Esc')"
      data-test="editor-cancel"
      @click="emit('cancel')"
    >
      {{ $t('common.cancel') }}
    </button>
    <button
      type="button"
      class="px-2.5 py-1 rounded-md text-sm font-semibold bg-amber-500 hover:bg-amber-600 text-white"
      :title="withKeys($t('common.save'), 'Mod+Enter')"
      data-test="editor-save"
      @click="emit('save')"
    >
      {{ $t('common.save') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { withKeys } from '@/utils/shortcuts'

/** Ends writing. Phones have their own, larger ones in the editing bar. */
const emit = defineEmits<{ (e: 'cancel'): void; (e: 'save'): void }>()
</script>
