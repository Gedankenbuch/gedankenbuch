<template>
  <component :is="icon" aria-hidden="true" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { BookmarkIcon, GlobeEuropeAfricaIcon, UserIcon } from '@heroicons/vue/24/outline'

const props = defineProps<{ kind: string }>()

const icon = computed(() => {
  if (props.kind === 'person') return UserIcon
  if (props.kind === 'journey') return GlobeEuropeAfricaIcon
  return BookmarkIcon
})
</script>
