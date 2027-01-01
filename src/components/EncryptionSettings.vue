<template>
  <div class="space-y-4">
    <div>
      <h3 class="text-sm font-medium text-gray-900 dark:text-gray-100 flex items-center gap-2">
        {{ $t('e2e.title') }}
        <span
          v-if="lock.encryptionEnabled"
          class="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
        >
          {{ $t('common.enabled') }}
        </span>
      </h3>
      <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{{ $t('e2e.description') }}</p>
      <DocsLink page="encryption" />
    </div>

    <!-- Shown once after it is created -->
    <BaseModal
      v-if="recoveryKey"
      :title="$t('e2e.newRecoveryKey')"
      max-width="max-w-md"
      :show-close="false"
    >
      <RecoveryKey
        class="p-5"
        :value="recoveryKey"
        :button="$t('e2e.finish')"
        @done="recoveryKey = ''"
      />
    </BaseModal>

    <!-- Progress of encrypting or decrypting all entries -->
    <ProgressBar
      v-if="progress"
      :label="progress.label"
      :done="progress.done"
      :total="progress.total"
    />

    <p
      v-if="message"
      class="text-xs"
      :class="
        messageIsError ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-gray-300'
      "
    >
      {{ message }}
    </p>

    <template v-if="!progress">
      <!-- Off -->
      <EncryptionSetup
        v-if="!lock.encryptionEnabled || settingUp"
        v-model:active="settingUp"
        :button="$t('e2e.enable')"
        @done="finishSetup"
      />

      <!-- On, but this device has not unlocked it -->
      <EncryptionUnlockForm v-else-if="!lock.keyring" />

      <!-- On and unlocked -->
      <div v-else class="space-y-3">
        <div
          class="p-3 bg-blue-50 dark:bg-blue-900/10 rounded-lg border border-blue-100 dark:border-blue-900/30 text-xs text-blue-800 dark:text-blue-300 space-y-2"
        >
          <p class="font-medium">{{ $t('e2e.active') }}</p>
          <p>{{ $t('e2e.freshRemote') }}</p>
        </div>

        <div v-if="pendingCount > 0" class="flex items-center justify-between gap-2">
          <p class="text-xs text-amber-700 dark:text-amber-400">
            {{ $t('e2e.pending', { n: pendingCount }) }}
          </p>
          <button type="button" class="btn-secondary !py-1 !px-2 !text-xs" @click="runEncryptAll">
            {{ $t('e2e.encryptRemaining') }}
          </button>
        </div>

        <BaseModal
          v-if="showChangePassphrase"
          :title="$t('e2e.changePassphrase')"
          max-width="max-w-md"
          :show-close="!busy"
          @close="busy || (showChangePassphrase = false)"
        >
          <PassphraseForm
            class="p-5"
            change
            :busy="busy"
            @submit="handleChangePassphrase"
            @cancel="showChangePassphrase = false"
          />
        </BaseModal>

        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-secondary" @click="showChangePassphrase = true">
            {{ $t('e2e.changePassphrase') }}
          </button>
          <button type="button" class="btn-secondary" @click="handleNewRecoveryKey">
            {{ $t('e2e.newRecoveryKey') }}
          </button>
          <button
            type="button"
            class="btn-secondary text-red-600 hover:text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-900/20"
            @click="handleDisable"
          >
            {{ $t('e2e.disable') }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfirmSecurityChange } from '@/composables/useConfirmPin'
import { useLockStore } from '@/stores/lock'
import { useEntriesStore, type MigrationResult } from '@/stores/entries'
import { useDialogStore } from '@/stores/dialog'
import { useSafetyStore } from '@/stores/safety'
import { useBackupStore } from '@/stores/backup'
import { useConfigStore } from '@/stores/config'
import BaseModal from './BaseModal.vue'
import DocsLink from './DocsLink.vue'
import EncryptionSetup from './EncryptionSetup.vue'
import EncryptionUnlockForm from './EncryptionUnlockForm.vue'
import PassphraseForm from './PassphraseForm.vue'
import ProgressBar from './ProgressBar.vue'
import RecoveryKey from './RecoveryKey.vue'

const { t } = useI18n()
const lock = useLockStore()
const entriesStore = useEntriesStore()
const dialog = useDialogStore()
const safety = useSafetyStore()
const config = useConfigStore()
const confirmSecurityChange = useConfirmSecurityChange()

const backup = useBackupStore()

const settingUp = ref(false)
const showChangePassphrase = ref(false)
const busy = ref(false)
const recoveryKey = ref('')
const progress = ref<{ label: string; done: number; total: number } | null>(null)
const pendingCount = ref(0)
const message = ref('')
const messageIsError = ref(false)

function setMessage(text: string, isError = false) {
  message.value = text
  messageIsError.value = isError
}

async function refreshPending() {
  const active = lock.encryptionEnabled && !!lock.keyring
  pendingCount.value = active ? await entriesStore.countUnencryptedEntries() : 0
  safety.unencryptedCount = active ? pendingCount.value : null
}

onMounted(refreshPending)
watch(() => [lock.encryptionEnabled, lock.keyring], refreshPending)

async function runMigration(
  label: string,
  run: (onProgress: (done: number, total: number) => void) => Promise<MigrationResult>,
): Promise<MigrationResult | null> {
  progress.value = { label, done: 0, total: 0 }
  try {
    return await run((done, total) => {
      progress.value = { label, done, total }
    })
  } catch (e) {
    console.error('Migration failed', e)
    setMessage(t('e2e.failed'), true)
    return null
  } finally {
    progress.value = null
  }
}

async function runEncryptAll() {
  setMessage('')
  const result = await runMigration(t('e2e.encrypting'), (p) => entriesStore.encryptAllEntries(p))
  if (result) await finishSetup(result)
}

async function finishSetup(result: MigrationResult | null) {
  await refreshPending()
  if (!result) return setMessage(t('e2e.failed'), true)
  if (result.failed.length) setMessage(t('e2e.someFailed', { n: result.failed.length }), true)
  else setMessage(t('e2e.done'))
}

async function handleChangePassphrase(passphrase: string) {
  if (busy.value || !(await confirmSecurityChange())) return
  busy.value = true
  try {
    await lock.changePassphrase(passphrase)
    setMessage(t('e2e.passphraseChanged'))
  } catch (e) {
    console.error('Failed to change passphrase', e)
    setMessage(t('e2e.failed'), true)
  } finally {
    showChangePassphrase.value = false
    busy.value = false
  }
}

async function handleNewRecoveryKey() {
  if (!(await dialog.confirmDialog(t('e2e.newRecoveryConfirm'), t('e2e.newRecoveryKey')))) return
  if (!(await confirmSecurityChange())) return
  try {
    recoveryKey.value = await lock.regenerateRecoveryKey()
  } catch (e) {
    console.error('Failed to create recovery key', e)
    setMessage(t('e2e.failed'), true)
  }
}

async function handleDisable() {
  // Readable entries never leave the device
  if (config.syncEnabled || backup.interval) return void dialog.alert(t('e2e.disableFirst'))
  if (!(await dialog.confirmDialog(t('e2e.disableConfirm'), t('e2e.disable')))) return
  if (!(await confirmSecurityChange())) return
  setMessage('')
  const result = await runMigration(t('e2e.decrypting'), (p) => entriesStore.decryptAllEntries(p))
  if (!result) return
  if (result.failed.length) {
    setMessage(t('e2e.disableIncomplete'), true)
    return
  }
  await lock.disableEncryption()
  setMessage(t('e2e.disabled'))
}
</script>
