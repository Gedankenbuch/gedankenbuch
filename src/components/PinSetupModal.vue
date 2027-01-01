<template>
  <BaseModal :title="$t(connecting ? 'e2e.steps.pin' : 'pinSetup.title')" max-width="max-w-sm" @close="close">
    <div class="p-5 space-y-4">
      <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t(connecting ? 'e2e.needsPin' : 'pinSetup.info') }}</p>
      <NewPinForm
        v-model:busy="busy"
        :lock-after="!connecting"
        :done="() => (pinSetupOpen = false)"
        @cancel="close"
      />
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import BaseModal from './BaseModal.vue'
import NewPinForm from './NewPinForm.vue'
import { connecting } from '@/composables/useFirstUseNotice'
import { pinSetupOpen } from '@/composables/useLockDiary'

const busy = ref(false)
onUnmounted(() => (connecting.value = false))

function close(): void {
  // The PIN is being stored and the diary is about to lock
  if (!busy.value) pinSetupOpen.value = false
}
</script>
