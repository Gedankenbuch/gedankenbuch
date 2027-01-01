<template>
  <section v-if="chapters.length" data-test="life-chapters">
    <h2 class="text-sm text-gray-600 dark:text-gray-400">{{ $t('life.chapters') }}</h2>
    <LifeEventList :events="chapters" :colors="colors" />
  </section>
</template>

<script setup lang="ts">
import type { LifeEvent } from '@/utils/lifeEvents'
import LifeEventList from './LifeEventList.vue'

/** Chapters that a year or month is part of. */
defineProps<{ chapters: LifeEvent[]; colors?: Map<string, string> }>()
</script>
