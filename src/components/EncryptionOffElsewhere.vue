<template>
  <!-- In the page, not a dialog, so it can't be dismissed without an answer -->
  <div
    role="alert"
    class="sticky top-0 z-[200] m-4 p-4 space-y-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950"
    data-test="encryption-off-elsewhere"
  >
    <h2 class="text-sm font-medium text-gray-900 dark:text-gray-100">
      {{ $t('e2e.offElsewhereTitle') }}
    </h2>
    <p class="text-sm text-gray-700 dark:text-gray-300">{{ $t('e2e.offElsewhereInfo') }}</p>
    <p v-if="failed" class="text-sm text-red-700 dark:text-red-300">{{ $t('e2e.failed') }}</p>
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        class="btn-primary"
        :disabled="busy"
        data-test="keep-encryption"
        @click="run(lock.keepEncryption)"
      >
        {{ $t('e2e.keepOn') }}
      </button>
      <button
        type="button"
        class="btn-secondary"
        :disabled="busy"
        data-test="accept-encryption-off"
        @click="turnOff"
      >
        {{ $t('e2e.turnOffHere') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfirmSecurityChange } from '@/composables/useConfirmPin'
import { useDialogStore } from '@/stores/dialog'
import { useLockStore } from '@/stores/lock'

const { t } = useI18n()
const lock = useLockStore()
const dialog = useDialogStore()
const confirmSecurityChange = useConfirmSecurityChange()
const busy = ref(false)
const failed = ref(false)

async function run(answer: () => Promise<void>) {
  busy.value = true
  failed.value = false
  try {
    await answer()
  } catch (e) {
    console.error('Failed to answer that encryption was turned off elsewhere', e)
    failed.value = true
  } finally {
    busy.value = false
  }
}

async function turnOff() {
  const confirmed = await dialog.open({
    type: 'confirm',
    title: t('e2e.turnOffHere'),
    message: t('e2e.turnOffHereConfirm'),
    confirmText: t('e2e.turnOffHere'),
    cancelText: t('common.cancel'),
    destructive: true,
  })
  if (confirmed && (await confirmSecurityChange())) await run(lock.disableEncryption)
}
</script>
