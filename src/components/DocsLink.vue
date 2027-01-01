<!-- Leads from a setting to the page of the documentation that explains it -->
<template>
  <RouterLink
    :to="{ name: 'docs', params: { page } }"
    class="inline-flex items-center min-h-11 text-sm underline underline-offset-4 text-gray-600 dark:text-gray-400"
    :data-test="`docs-link-${page}`"
    >{{ $t(`docs.links.${page}`) }}</RouterLink
  >
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'

defineProps<{ page: 'encryption' | 'sync' | 'immich' }>()
</script>
