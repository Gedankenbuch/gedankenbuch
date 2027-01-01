<script setup lang="ts">
defineProps<{ value: number; max: number }>()
</script>

<!-- How far along something is, next to a text that says it -->
<template>
  <div class="h-1 rounded-full bg-gray-200 dark:bg-gray-700" aria-hidden="true">
    <div
      class="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-[width]"
      :style="{ width: `${(100 * value) / max}%` }"
    ></div>
  </div>
</template>
