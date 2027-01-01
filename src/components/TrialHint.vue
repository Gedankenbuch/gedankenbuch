<script setup lang="ts">
import { CheckCircleIcon } from '@heroicons/vue/24/outline'
import { setupDone, startSetup, trialStarted } from '@/composables/useFirstUseNotice'

/** `row`: in the list of the phone menu, but standing out from it */
const { look = 'text' } = defineProps<{ look?: 'text' | 'icon' | 'row' }>()

const LOOKS = {
  text: 'tap-target whitespace-nowrap text-xs text-gray-500 dark:text-gray-400 hover:underline underline-offset-4',
  icon: 'tap-target text-gray-500 dark:text-gray-400',
  row: 'flex items-center gap-3 p-2 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-200 font-medium',
}
</script>

<!-- In the menu while the diary is only tried out. Leads to the setup, which ends the trial. -->
<template>
  <button
    v-if="trialStarted && !setupDone"
    type="button"
    :class="LOOKS[look]"
    :aria-label="$t('setup.start')"
    :title="look === 'icon' ? $t('setup.start') : undefined"
    data-test="trial-hint"
    @click="startSetup"
  >
    <CheckCircleIcon v-if="look !== 'text'" class="w-6 h-6" />
    <span v-if="look !== 'icon'">{{ $t('setup.start') }}</span>
  </button>
</template>
