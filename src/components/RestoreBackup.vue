<template>
  <section
    class="space-y-4 pt-6 border-t border-gray-100 dark:border-gray-800"
    data-test="restore-backup"
  >
    <div>
      <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">
        {{ $t('backup.restore') }}
      </h3>
      <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">{{ $t('backup.restoreHint') }}</p>
    </div>

    <ul
      v-if="files"
      class="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 border-y border-gray-100 dark:border-gray-800"
      data-test="backup-list"
    >
      <li v-if="!files.length" class="py-3 text-sm text-gray-600 dark:text-gray-400">
        {{ $t('backup.emptyFolder') }}
      </li>
      <li
        v-for="file in files"
        :key="file.name"
        class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
      >
        <div class="flex-1 min-w-40">
          <p class="text-sm text-gray-900 dark:text-gray-100">
            {{ dateOf(file) }} · {{ formatFileSize(file.size, locale) }}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400 break-all">{{ file.name }}</p>
        </div>
        <button
          type="button"
          class="btn-secondary shrink-0"
          :disabled="busy || locked"
          @click="choose(file)"
        >
          {{ $t('backup.restoreButton') }}
        </button>
      </li>
    </ul>

    <div class="flex flex-wrap gap-2">
      <button
        v-if="backup.canUseFolder"
        type="button"
        class="btn-secondary"
        :disabled="busy || locked"
        data-test="list-backups"
        @click="showFolder"
      >
        {{ $t(files ? 'backup.otherFolder' : 'backup.showFolder') }}
      </button>
      <button
        type="button"
        class="btn-secondary"
        :disabled="busy || locked"
        @click="fileInput?.click()"
      >
        {{ $t('backup.chooseFile') }}
      </button>
      <input ref="fileInput" type="file" accept=".gdbackup" class="hidden" @change="onFile" />
    </div>

    <!-- Out of the way once it is running -->
    <BaseModal
      v-if="asking && !encrypting && !progress"
      :title="$t(needsPin ? 'e2e.steps.pin' : 'backup.restore')"
      max-width="max-w-md"
      :show-close="!busy"
      @close="close"
    >
      <div class="p-5 space-y-4" data-test="restore-secret">
        <template v-if="needsPin">
          <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('e2e.needsPin') }}</p>
          <NewPinForm v-model:busy="busy" :done="pinSet" @cancel="asking = null" />
        </template>
        <form v-else class="space-y-4" @submit.prevent="submit">
          <p class="text-sm text-gray-900 dark:text-gray-100 wrap-anywhere">
            {{ $t(passwordText, { name: asking.file.name }) }}
          </p>
          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            class="input-field"
            :placeholder="passwordLabel"
            :aria-label="passwordLabel"
            :disabled="busy"
          />
          <p v-if="message" class="text-sm text-red-600 dark:text-red-400" role="alert">
            {{ message }}
          </p>
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn-secondary" :disabled="busy" @click="close">
              {{ $t('common.cancel') }}
            </button>
            <button type="submit" class="btn-primary" :disabled="busy || !password">
              {{ $t('backup.restoreButton') }}
            </button>
          </div>
        </form>
      </div>
    </BaseModal>

    <ProgressBar
      v-if="encrypting"
      :label="$t('e2e.encrypting')"
      :done="encrypting.done"
      :total="encrypting.total"
    />
    <ProgressBar
      v-if="progress"
      :label="$t('backup.restoring')"
      :done="progress.done"
      :total="progress.total"
      :text="`${Math.round(progress.done / 1e6)} / ${Math.round(progress.total / 1e6)} MB`"
    />
    <p
      v-if="message && !asking"
      class="text-sm"
      :class="
        messageIsError ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'
      "
      role="status"
    >
      {{ message }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { finishSetup } from '@/composables/useFirstUseNotice'
import { useConfirmSecurityChange } from '@/composables/useConfirmPin'
import {
  BackupFormatError,
  BackupPasswordError,
  BackupVersionError,
  backupEncryption,
  checkBackup,
} from '@/services/backup'
import { listBackups, loadFolder, pickFolder, type BackupFolder } from '@/services/backupFolder'
import { unlockKeyring, type EncryptionSettings, type Keyring } from '@/services/e2e'
import { useBackupStore } from '@/stores/backup'
import { useConfigStore } from '@/stores/config'
import { useEntriesStore } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { formatFileSize } from '@/utils/fileSize'
import BaseModal from './BaseModal.vue'
import NewPinForm from './NewPinForm.vue'
import ProgressBar from './ProgressBar.vue'

const { t, locale } = useI18n()
const clockLocale = useTimeLocale()
const backup = useBackupStore()
const lock = useLockStore()
const config = useConfigStore()
const confirmSecurityChange = useConfirmSecurityChange()

/** The backups of the folder; null while none is shown */
const files = shallowRef<File[] | null>(null)
/**
 * This file needs the passphrase of the diary it comes from, or in older ones
 * the backup password: then `encryption` is null.
 */
const asking = shallowRef<{ file: File; encryption: EncryptionSettings | null } | null>(null)
const pinIsNew = ref(false)
const password = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
const busy = ref(false)
function pinSet() {
  pinIsNew.value = true
  busy.value = false // the form is gone by now and can't say so itself
}
const encrypting = ref<{ done: number; total: number } | null>(null)
const progress = ref<{ done: number; total: number } | null>(null)
const message = ref('')
const messageIsError = ref(false)

// With encryption on but not unlocked here, entries can't be added.
const locked = computed(() => lock.encryptionEnabled && !lock.keyring)

/** A diary that isn't encrypted yet takes over the key, unless its sync server may know another. */
const adoptsKey = computed(
  () => !!asking.value?.encryption && !lock.encryptionEnabled && !config.syncEnabled,
)
const needsPin = computed(() => adoptsKey.value && !lock.hasPin)
const passwordText = computed(() =>
  asking.value?.encryption ? 'backup.passphraseFor' : 'backup.passwordFor',
)
const passwordLabel = computed(() =>
  t(asking.value?.encryption ? 'e2e.secretPlaceholder' : 'backup.password'),
)

const dateOf = (file: File) =>
  new Intl.DateTimeFormat(clockLocale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    file.lastModified,
  )

function say(text: string, isError = false) {
  message.value = text
  messageIsError.value = isError
}

/** The folder for backups if there is one, else any folder the user picks. */
async function showFolder() {
  say('')
  try {
    let folder: BackupFolder | null = null
    if (!files.value) {
      folder = await loadFolder()
      if (folder && (await folder.requestPermission({ mode: 'readwrite' })) !== 'granted') return
    }
    folder ??= await pickFolder('read')
    if (folder) files.value = await listBackups(folder)
  } catch (e) {
    console.error('Failed to list backups', e)
    say(t('backup.folderRefused'), true)
  }
}

function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // so the same file can be chosen again
  if (file) void choose(file)
}

/** Restores right away if the backup is from this diary. */
async function choose(file: File) {
  say('')
  asking.value = null
  password.value = ''
  try {
    const encryption = await backupEncryption(file)
    if (encryption && lock.keyring?.keyId === encryption.keyId) await restore(file, lock.keyring)
    else asking.value = { file, encryption }
  } catch (e) {
    explain(e)
  }
}

async function submit() {
  if (busy.value || !asking.value || !password.value) return
  const { file, encryption } = asking.value
  busy.value = true
  say('')
  try {
    let secret: string | Keyring = password.value
    if (encryption) {
      const keyring = await unlockKeyring(encryption, password.value.trim())
      if (!keyring) throw new BackupPasswordError()
      if (adoptsKey.value && !(await adoptKey(file, encryption, keyring))) return
      secret = keyring
    }
    await restore(file, secret)
  } catch (e) {
    explain(e)
  } finally {
    busy.value = false
    encrypting.value = null
  }
}

/** So the diary keeps its passphrase and recovery key on this device. */
async function adoptKey(file: File, encryption: EncryptionSettings, keyring: Keyring) {
  await checkBackup(file, keyring) // before anything changes here
  if (!pinIsNew.value && !(await confirmSecurityChange())) return false
  await lock.adoptEncryption(encryption, keyring)
  const entries = useEntriesStore()
  if (await entries.countUnencryptedEntries()) {
    await entries.encryptAllEntries((done, total) => (encrypting.value = { done, total }))
    encrypting.value = null
  }
  return true
}

async function restore(file: File, secret: string | Keyring) {
  busy.value = true
  try {
    const { restored, skipped, pages } = await useEntriesStore().restoreBackup(
      file,
      secret,
      (done, total) => (progress.value = { done, total }),
    )
    finishSetup()
    asking.value = null
    password.value = ''
    const parts = [t('backup.restored', { restored, skipped })]
    if (pages > 0) parts.push(t('backup.restoredPages', { n: pages }, pages))
    say(parts.join(' '))
  } finally {
    busy.value = false
    progress.value = null
  }
}

function close() {
  if (busy.value) return
  asking.value = null
  say('')
}

function explain(e: unknown) {
  if (e instanceof BackupPasswordError)
    return say(t(asking.value?.encryption ? 'e2e.wrongSecret' : 'backup.wrongPassword'), true)
  asking.value = null // another passphrase wouldn't help
  if (e instanceof BackupVersionError) say(t('backup.newerVersion'), true)
  else if (e instanceof BackupFormatError) say(t('backup.notABackup'), true)
  else {
    console.error('Restore failed', e)
    say(t('backup.restoreFailed'), true)
  }
}

/** Without a question, where the browser still allows the folder. */
async function listOwnFolder() {
  if (!backup.canUseFolder) return
  try {
    const folder = await loadFolder()
    if (folder && (await folder.queryPermission({ mode: 'readwrite' })) === 'granted') {
      files.value = await listBackups(folder)
    }
  } catch (e) {
    console.warn('Failed to list backups', e)
  }
}
onMounted(listOwnFolder)
// A new backup, or another folder
watch(() => backup.config?.lastAt, (at) => at && listOwnFolder())
</script>
