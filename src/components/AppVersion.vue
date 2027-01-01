<!-- The version of the app, tiny and quiet. It lies in the padding below the menu, so it takes no room
     from it. Opens what is new in it. -->
<template>
  <button
    type="button"
    class="flex flex-col justify-center h-4 -mb-4 text-[8px] leading-none tabular-nums text-gray-500 dark:text-gray-400 hover:underline"
    :aria-label="$t('version.number', { version: appVersion })"
    :title="$t('settings.system.whatsNew')"
    data-test="app-version"
    @click="openReleaseNotes('current')"
  >
    <!-- The closed sidebar has room for the date; the time goes below it -->
    <template v-if="narrow">
      <span v-for="line in lines" :key="line" class="text-[7px]">{{ line }}</span>
    </template>
    <template v-else>{{ appVersion }}</template>
  </button>
</template>

<script setup lang="ts">
import { appVersion, openReleaseNotes } from '@/release'

defineProps<{ narrow?: boolean }>()

const lines = [appVersion.slice(0, 10), appVersion.slice(11)].filter(Boolean)
</script>
