<template>
  <component :is="part.match ? 'mark' : 'span'" v-for="(part, i) in parts" :key="i">{{
    part.text
  }}</component>
</template>

<script setup lang="ts">
import type { TextSegment } from '@/utils/textSearch'

/** Text with the searched words marked. */
defineProps<{ parts: TextSegment[] }>()
</script>

<style scoped>
mark {
  background-color: #fde68a;
  color: inherit;
  border-radius: 2px;
}
.dark mark {
  background-color: #854d0e;
}
</style>
