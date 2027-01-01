<template>
  <BaseModal :title="$t(locked ? 'confirmPin.title' : 'confirmPin.securityTitle')" max-width="max-w-sm" @close="answerPinRequest(false)">
    <form class="p-5 space-y-4" @submit.prevent="submit">
      <p class="text-sm text-gray-600 dark:text-gray-400">
        {{ $t(infos[pinReason]) }}
      </p>
      <input
        ref="pinInput"
        v-model="pin"
        type="text"
        class="input-field masked-input"
        data-test="confirm-pin"
        :placeholder="$t('security.enterPin')"
        :aria-label="$t('security.enterPin')"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        data-bwignore
        data-1p-ignore
        data-lpignore="true"
        data-form-type="other"
        @input="error = ''"
      />
      <p v-if="error" class="text-sm text-red-600 dark:text-red-400" role="alert">{{ error }}</p>
      <div class="flex flex-wrap justify-end gap-2">
        <button
          v-if="lock.biometricCredentialId"
          type="button"
          class="btn-secondary gap-2 mr-auto"
          :disabled="busy"
          data-test="confirm-passkey"
          @click="usePasskey"
        >
          <FingerPrintIcon />
          {{ $t('confirmPin.passkey') }}
        </button>
        <button
          type="submit"
          class="btn-primary"
          :disabled="!pin || busy"
          data-test="confirm-pin-submit"
        >
          {{ $t(locked ? 'security.unlock' : 'confirmPin.continue') }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { FingerPrintIcon } from '@heroicons/vue/24/outline'
import { answerPinRequest, pinReason } from '@/composables/useConfirmPin'
import { useLockStore } from '@/stores/lock'
import BaseModal from './BaseModal.vue'

/** Asks for the PIN or the passkey while the diary is open; see useConfirmPin. */
const { t } = useI18n()
const lock = useLockStore()

const locked = computed(() => pinReason.value === 'locked')
const infos = {
  locked: 'confirmPin.info',
  security: 'confirmPin.securityInfo',
}
const pin = ref('')
const error = ref('')
const busy = ref(false)
const pinInput = useTemplateRef<HTMLInputElement>('pinInput')

onMounted(() => {
  // As on the lock screen, the passkey comes first where there is one
  if (lock.biometricCredentialId) void usePasskey()
  else pinInput.value?.focus()
})
let closed = false
onBeforeUnmount(() => {
  closed = true
  answerPinRequest(false) // the diary has locked itself meanwhile
})

async function check(run: () => Promise<boolean>): Promise<boolean> {
  busy.value = true
  try {
    const ok = await run()
    // Closed or locked while it was being checked: then it counts for nothing
    if (closed) return true
    if (ok) answerPinRequest(true)
    return ok
  } finally {
    busy.value = false
  }
}

async function usePasskey(): Promise<void> {
  if (busy.value) return
  if (await check(() => lock.checkBiometrics())) return
  await nextTick()
  pinInput.value?.focus()
}

async function submit(): Promise<void> {
  if (!pin.value || busy.value) return
  if (await check(() => lock.checkPin(pin.value))) return
  error.value = t('security.invalidPin')
  pin.value = ''
}
</script>
