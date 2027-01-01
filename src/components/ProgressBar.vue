<template>
  <div class="space-y-2">
    <div class="flex justify-between text-xs text-gray-600 dark:text-gray-400">
      <span>{{ label }}</span>
      <span>{{ text ?? (total ? `${done} / ${total}` : '') }}</span>
    </div>
    <div class="h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
      <div
        class="h-full bg-blue-600 transition-all duration-300"
        :style="{ width: `${total ? (done / total) * 100 : 0}%` }"
      ></div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ label: string; done: number; total: number; text?: string }>()
</script>
