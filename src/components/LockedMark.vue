<template>
  <!-- The icons themselves would drop the label and the title -->
  <span role="img" :title="label" :aria-label="label" data-test="locked-mark">
    <component
      :is="lockStore.entriesUnlocked ? LockOpenIcon : LockClosedIcon"
      class="block no-global-icon-hover"
    />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { LockClosedIcon, LockOpenIcon } from '@heroicons/vue/24/outline'
import { useLockStore } from '@/stores/lock'

/** Marks a locked entry or collection: an open lock while it can be read. */
const { t } = useI18n()
const lockStore = useLockStore()
const label = computed(() => t(lockStore.entriesUnlocked ? 'lockedVisible.mark' : 'common.locked'))
</script>
