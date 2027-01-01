<template>
  <div role="radiogroup" :aria-label="$t('pages.kind')" class="flex flex-wrap gap-1">
    <button
      v-for="kind in PAGE_KINDS"
      :key="kind"
      type="button"
      role="radio"
      :aria-checked="model === kind"
      class="inline-flex items-center gap-1.5 px-2.5 py-1 pointer-coarse:min-h-11 rounded-full text-sm transition-colors"
      :class="
        model === kind
          ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100'
          : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
      "
      :data-test="`kind-${kind}`"
      @click="model = kind"
    >
      <PageKindIcon :kind="kind" />
      {{ $t(`pages.kinds.${kind}`) }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { PAGE_KINDS } from '@/types/page'
import PageKindIcon from './PageKindIcon.vue'

const model = defineModel<string>({ required: true })
</script>
