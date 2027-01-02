<template>
  <div class="space-y-6">
    <section class="space-y-6">
      <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">
        {{ $t('settings.security.lock') }}
      </h3>
      <div v-if="lock.hasPin" class="flex items-center gap-2 text-green-700 dark:text-green-400">
        <CheckCircleIcon class="settings-icon" />
        <p class="font-medium">{{ $t('settings.security.pinActive') }}</p>
      </div>
      <form v-else class="space-y-3" @submit.prevent="savePin">
        <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">
          {{ $t('settings.security.pinPrompt') }}
        </p>
        <div class="grid grid-cols-2 gap-3">
          <input
            type="text"
            v-model="pin"
            :placeholder="$t('settings.security.newPin')"
            class="input-field masked-input"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            data-bwignore
            data-1p-ignore
            data-lpignore="true"
            data-form-type="other"
          />
          <input
            type="text"
            v-model="confirmPin"
            :placeholder="$t('settings.security.confirmPin')"
            class="input-field masked-input"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            data-bwignore
            data-1p-ignore
            data-lpignore="true"
            data-form-type="other"
          />
        </div>
        <button
          type="submit"
          class="w-full btn-primary justify-center mt-2"
          :disabled="!pin || pin !== confirmPin"
        >
          {{ $t('settings.security.setPin') }}
        </button>
      </form>

      <template v-if="lock.hasPin">
        <div v-if="lock.isBiometricSupported" class="space-y-4">
          <SettingRow
            :title="$t('settings.security.passkey')"
            :hint="$t('settings.security.passkeyDescription')"
            label-for="passkey"
          >
            <input
              id="passkey"
              type="checkbox"
              class="on-off"
              :checked="!!lock.biometricCredentialId"
              data-test="passkey"
              @change="togglePasskey"
            />
          </SettingRow>
          <!-- Passkey Setup Modal-like inline -->
          <div
            v-if="showPasskeySetup"
            class="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200 dark:border-gray-700 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200"
          >
            <p class="text-xs text-gray-600 dark:text-gray-400 font-medium">
              {{ $t('settings.security.confirmPinPrompt') }}
            </p>
            <input
              type="text"
              v-model="setupPasskeyPin"
              :placeholder="$t('settings.security.enterCurrentPin')"
              class="input-field masked-input"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
              data-bwignore
              data-1p-ignore
              data-lpignore="true"
              data-form-type="other"
            />
            <div class="flex gap-2">
              <button
                @click="handleEnablePasskey()"
                class="btn-primary !py-1 !px-3 !text-xs"
                :disabled="!setupPasskeyPin"
              >
                {{ $t('settings.security.confirmRegister') }}
              </button>
              <button
                @click="((showPasskeySetup = false), (setupPasskeyPin = ''))"
                class="btn-secondary !py-1 !px-3 !text-xs"
              >
                {{ $t('common.cancel') }}
              </button>
            </div>
          </div>
        </div>
        <p v-else class="text-sm text-gray-500 dark:text-gray-400">
          {{ $t('settings.security.notSupported') }}
        </p>

        <SettingRow :title="$t('settings.security.autoLock')" label-for="auto-lock">
          <select id="auto-lock" v-model.number="timeout" class="input-field w-auto!">
            <option :value="2">{{ $t('settings.security.timeout.minutes', { n: 2 }) }}</option>
            <option :value="5">{{ $t('settings.security.timeout.minutes', { n: 5 }) }}</option>
            <option :value="10">
              {{ $t('settings.security.timeout.minutes', { n: 10 }) }}
            </option>
            <option :value="20">
              {{ $t('settings.security.timeout.minutes', { n: 20 }) }}
            </option>
            <option :value="0">{{ $t('settings.security.timeout.never') }}</option>
          </select>
        </SettingRow>
      </template>

      <SettingRow
        :title="$t('settings.general.revealHidden')"
        :hint="$t('settings.general.revealHiddenDescription')"
        label-for="unlock-entries"
      >
        <input
          id="unlock-entries"
          type="checkbox"
          class="on-off"
          :checked="lock.entriesUnlocked"
          data-test="reveal-locked"
          @change="toggleLocked"
        />
      </SettingRow>
    </section>

    <EncryptionSettings
      ref="encryption"
      class="pt-6 border-t border-gray-200 dark:border-gray-800"
    />

    <section
      v-if="lock.hasPin || canDecrypt"
      class="space-y-3 pt-6 border-t border-gray-200 dark:border-gray-800"
    >
      <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">
        {{ $t('settings.security.turnOff') }}
      </h3>
      <p v-if="!lock.encryptionEnabled" class="text-sm text-gray-500 dark:text-gray-400">
        {{ $t('settings.security.turnOffHint') }}
      </p>
      <div class="flex flex-wrap gap-3">
        <button
          v-if="lock.hasPin"
          type="button"
          class="btn-secondary text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50"
          data-test="remove-pin"
          :disabled="!!migration"
          @click="handleRemovePin"
        >
          {{ $t('settings.security.removePin') }}
        </button>
        <button
          v-if="canDecrypt"
          type="button"
          class="btn-secondary text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50"
          data-test="turn-off-encryption"
          :disabled="!!migration"
          @click="encryption?.handleDisable()"
        >
          {{ $t('e2e.disable') }}
        </button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckCircleIcon } from '@heroicons/vue/24/outline'
import { useConfirmSecurityChange, useShowLocked } from '@/composables/useConfirmPin'
import { useHideLocked } from '@/composables/useHideLocked'
import { useBackupStore } from '@/stores/backup'
import { useConfigStore } from '@/stores/config'
import { useDialogStore } from '@/stores/dialog'
import { useLockStore } from '@/stores/lock'
import { migration } from '@/utils/migration'
import EncryptionSettings from '../EncryptionSettings.vue'
import SettingRow from './SettingRow.vue'

const { t } = useI18n()
const backup = useBackupStore()
const config = useConfigStore()
const lock = useLockStore()
const dialogStore = useDialogStore()
const encryption = useTemplateRef('encryption')
// Also without a PIN: then the passphrase opened the diary
const canDecrypt = computed(() => lock.encryptionEnabled && !!lock.keyring)

const hideLocked = useHideLocked()
const showLocked = useShowLocked()
const confirmSecurityChange = useConfirmSecurityChange()
async function toggleLocked(event: Event): Promise<void> {
  const box = event.target as HTMLInputElement
  const show = box.checked
  box.checked = lock.entriesUnlocked // until the PIN is entered
  await (show ? showLocked() : hideLocked())
}

const pin = ref('')
const confirmPin = ref('')
const timeout = computed({
  get: () => lock.lockTimeout,
  set: (val: number) => lock.setLockTimeout(val),
})
const savePin = async () => {
  if (pin.value && pin.value === confirmPin.value) {
    await lock.setPin(pin.value)
    pin.value = ''
    confirmPin.value = ''
  } else {
    dialogStore.alert('PINs do not match')
  }
}

const handleRemovePin = async () => {
  // It protects the key on this device
  if (config.syncEnabled || backup.interval) {
    dialogStore.alert(t('settings.security.removePinFirst'))
    return
  }
  const confirmed = await dialogStore.confirmDialog(
    t('settings.security.removePinConfirm'),
    t('settings.security.removePin'),
  )

  if (confirmed && (await confirmSecurityChange())) {
    try {
      await lock.clearPin()
      await config.disableSync()
    } catch (e) {
      console.error('Failed to remove PIN', e)
      dialogStore.alert('Failed to remove PIN')
    }
  }
}

const showPasskeySetup = ref(false)
const setupPasskeyPin = ref('')

const handleEnablePasskey = async () => {
  if (!(await lock.checkPin(setupPasskeyPin.value))) {
    dialogStore.alert('Invalid PIN')
    return
  }

  const result = await lock.registerBiometrics(setupPasskeyPin.value)
  if (result === 'failed') {
    const detail = lock.biometricSetupError
    dialogStore.alert(
      detail
        ? `${t('settings.security.passkeyFailed')}\n\n${t('settings.security.passkeyErrorDetail', { detail })}`
        : t('settings.security.passkeyFailed'),
    )
    return
  }
  showPasskeySetup.value = false
  setupPasskeyPin.value = ''
  dialogStore.alert(
    t(result === 'ok' ? 'settings.security.passkeyEnabled' : 'settings.security.passkeyNoPrf'),
  )
}

async function togglePasskey(event: Event) {
  const box = event.target as HTMLInputElement
  const on = box.checked
  box.checked = !!lock.biometricCredentialId // until the PIN is entered
  if (on) showPasskeySetup.value = true
  else {
    await lock.removeBiometrics()
    box.checked = !!lock.biometricCredentialId
  }
}
</script>
