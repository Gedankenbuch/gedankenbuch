<template>
  <!-- On an icon or a tab whose element is "relative": there is a newer version -->
  <span
    v-if="newVersion"
    data-test="update-dot"
    class="absolute w-2.5 h-2.5 rounded-full bg-green-500"
    role="img"
    :aria-label="$t('settings.system.newerRelease')"
    :title="$t('settings.system.newerRelease')"
  />
</template>

<script setup lang="ts">
import { newVersion } from '@/release'
</script>
