<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowPathIcon, NoSymbolIcon } from '@heroicons/vue/24/outline'
import SafetyShield from './SafetyShield.vue'
import { useConfigStore } from '@/stores/config'

const config = useConfigStore()

const sync = computed(() => {
  const status = config.syncStatus
  if (['active', 'connecting'].includes(status)) return 'syncing'
  if (['paused', 'connected'].includes(status)) return 'synced'
  if (status === 'offline') return 'offline'
  if (['error', 'auth failed'].includes(status)) return 'syncStopped'
  return 'syncOff'
})
</script>

<!-- The shield and the state of sync: quiet while all is well. Without a server there is no sync to show. -->
<template>
  <div class="status-icons flex items-center justify-center">
    <SafetyShield class="status-icon tap-target" />
    <RouterLink
      v-if="config.remoteUrl"
      :to="{ name: 'settings', params: { page: 'sync' } }"
      class="status-icon tap-target"
      :title="$t(`status.${sync}`)"
      :aria-label="$t(`status.${sync}`)"
      data-test="sync-state"
      :data-state="sync"
    >
      <component
        :is="['syncing', 'synced'].includes(sync) ? ArrowPathIcon : NoSymbolIcon"
        class="no-global-icon-hover"
        :class="{
          'text-green-700 dark:text-green-500': sync === 'syncing' || sync === 'synced',
          'animate-spin motion-reduce:animate-none': sync === 'syncing',
          'text-gray-500 dark:text-gray-400': sync === 'offline' || sync === 'syncOff',
          'text-red-600 dark:text-red-400': sync === 'syncStopped',
        }"
      />
    </RouterLink>
  </div>
</template>

<style scoped>
.status-icon {
  min-width: 1.75rem;
  min-height: 1.5rem;
}
/* Side by side, so both icons get the same size and room */
.status-icons :deep([data-slot='icon']) {
  width: 1rem;
  height: 1rem;
  margin: 0;
}
@media (pointer: coarse) {
  .status-icon {
    min-width: 2.75rem;
    min-height: 2.75rem;
  }
  .status-icons :deep([data-slot='icon']) {
    width: 1.25rem;
    height: 1.25rem;
  }
}
</style>
