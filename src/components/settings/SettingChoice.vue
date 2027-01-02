<!-- A setting with a few choices, all of them visible -->
<template>
  <SettingRow :title="title" :hint="hint" :label-id="`${id}-label`" wrap>
    <div
      role="group"
      :aria-labelledby="`${id}-label`"
      class="flex gap-0.5 p-0.5 rounded-lg bg-gray-200 dark:bg-gray-700"
    >
      <button
        v-for="option in options"
        :key="option.id"
        type="button"
        :data-test="`${id}-${option.id}`"
        :aria-pressed="model === option.id"
        class="min-h-9 pointer-coarse:min-h-11 px-3 text-sm rounded-md transition-colors"
        :class="
          model === option.id
            ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
            : 'text-gray-700 hover:text-black dark:text-gray-200 dark:hover:text-white'
        "
        :style="option.style"
        @click="model = option.id"
      >
        {{ option.label }}
      </button>
    </div>
  </SettingRow>
</template>

<script setup lang="ts" generic="T extends string">
import type { CSSProperties } from 'vue'
import SettingRow from './SettingRow.vue'

defineProps<{
  id: string
  title: string
  hint?: string
  options: { id: T; label: string; style?: CSSProperties }[]
}>()
const model = defineModel<T>({ required: true })
</script>
