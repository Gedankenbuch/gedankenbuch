<!-- Encrypted entries came without what is needed to ask for the passphrase -->
<template>
  <div
    class="p-4 space-y-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/10"
    data-test="encryption-info-missing"
  >
    <h2 class="text-sm font-medium text-gray-900 dark:text-gray-100">
      {{ $t('e2e.infoMissingTitle') }}
    </h2>
    <p class="text-sm text-gray-700 dark:text-gray-300">{{ $t('e2e.infoMissing') }}</p>
    <RouterLink
      :to="{ name: 'settings', params: { page: 'sync' } }"
      class="btn-secondary inline-block no-underline"
      >{{ $t('e2e.openSync') }}</RouterLink
    >
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>
