<template>
  <div class="space-y-8">
    <section class="space-y-4" data-test="create-backup">
      <div v-if="!createOnly">
        <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">
          {{ $t('backup.create') }}
        </h3>
        <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">{{ $t('backup.description') }}</p>
      </div>

      <template v-if="locked">
        <p class="text-sm text-amber-700 dark:text-amber-400">{{ $t('backup.unlockFirst') }}</p>
        <div class="flex justify-end"><slot /></div>
      </template>

      <template v-else-if="settingUp || !lock.encryptionEnabled">
        <p v-if="!settingUp" class="text-sm text-gray-900 dark:text-gray-100">
          {{ $t('backup.encryptFirst') }}
        </p>
        <EncryptionSetup
          v-model:active="settingUp"
          :button="$t('backup.setUp')"
          :guided="createOnly"
          :pin-confirmed="pinConfirmed"
          @done="finishSetup"
        >
          <slot />
        </EncryptionSetup>
      </template>

      <template v-else>
        <div v-if="backup.config" class="space-y-3">
          <div class="text-sm text-gray-900 dark:text-gray-100">
            <p v-if="!backup.byHand">{{ $t('backup.folder', { name: folder }) }}</p>
            <p data-test="last-backup">{{ lastBackup }}</p>
          </div>
          <label class="block text-sm text-gray-900 dark:text-gray-100">
            {{ $t(backup.byHand ? 'backup.every.offer' : 'backup.every.label') }}
            <select v-model="every" class="input-field mt-1" data-test="backup-interval">
              <option v-for="value in INTERVALS" :key="value" :value="value">
                {{ $t(`backup.every.${value}`) }}
              </option>
            </select>
          </label>
          <BackupReminder v-if="backup.offerInterval || backup.interval" />
        </div>
        <p v-if="problem" class="text-sm text-amber-700 dark:text-amber-400" role="status">
          {{ problem }}
        </p>
        <!-- In the setup, all of them fit into one row on a phone -->
        <div
          class="flex gap-2"
          :class="createOnly ? 'justify-end [&_button]:min-h-11 [&_button]:px-3' : 'flex-wrap'"
        >
          <slot />
          <template v-if="backup.canUseFolder && !hasBackup">
            <button
              v-if="folder && !createOnly"
              type="button"
              class="btn-primary"
              :disabled="busy"
              data-test="backup-now"
              @click="saveNow"
            >
              {{ $t('backup.now') }}
            </button>
            <button
              type="button"
              :class="folder && !createOnly ? 'btn-secondary' : 'btn-primary'"
              :disabled="busy"
              data-test="choose-folder"
              @click="chooseFolder"
            >
              {{
                $t(
                  createOnly
                    ? 'setup.copy.folder'
                    : folder
                      ? 'backup.changeFolder'
                      : 'backup.chooseFolder',
                )
              }}
            </button>
          </template>
          <button
            v-if="!hasBackup"
            type="button"
            :class="backup.canUseFolder ? 'btn-secondary' : 'btn-primary'"
            :disabled="busy"
            data-test="download-backup"
            @click="download"
          >
            {{ $t(createOnly ? 'setup.copy.file' : 'backup.download') }}
          </button>
        </div>
        <p v-if="!hasBackup" class="text-xs text-gray-500 dark:text-gray-400">
          {{ $t(backup.canUseFolder ? 'backup.folderHint' : 'backup.noFolder') }}
        </p>
      </template>

      <p v-if="message" class="text-sm" :class="messageClass" role="status">{{ message }}</p>
      <ProgressBar
        v-if="backup.running"
        :label="$t('backup.keepOpen')"
        :done="backup.progress?.done ?? 0"
        :total="backup.progress?.total ?? 0"
      />
    </section>

    <RestoreBackup v-if="!createOnly" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBackupDownload } from '@/composables/useBackupDownload'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { pickFolder } from '@/services/backupFolder'
import type { BackupInterval } from '@/services/db'
import { useBackupStore } from '@/stores/backup'
import type { MigrationResult } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import BackupReminder from './BackupReminder.vue'
import EncryptionSetup from './EncryptionSetup.vue'
import ProgressBar from './ProgressBar.vue'
import RestoreBackup from './RestoreBackup.vue'

/** `createOnly`: in the setup, which has its own heading and nothing to restore. Its button to go on is the slot. */
defineProps<{ createOnly?: boolean; hasBackup?: boolean; pinConfirmed?: boolean }>()

const INTERVALS: BackupInterval[] = ['day', 'week', 'month', 'manual']

const { t } = useI18n()
const clockLocale = useTimeLocale()
const backup = useBackupStore()
const lock = useLockStore()
const downloadBackup = useBackupDownload()
const settingUp = ref(false)
const picking = ref(false)
const message = ref('')
const messageIsError = ref(false)

const locked = computed(() => lock.encryptionEnabled && !lock.keyring && !settingUp.value)
const busy = computed(() => picking.value || backup.running)
const folder = computed(() => backup.config?.folder)
const messageClass = computed(() =>
  messageIsError.value ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400',
)

const every = computed({
  get: () => backup.config?.every ?? 'week',
  set: (value) => backup.setInterval(value),
})

const lastBackup = computed(() => {
  const at = backup.config?.lastAt
  if (!at) return t('backup.none')
  const date = new Intl.DateTimeFormat(clockLocale.value, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(at)
  return t('backup.last', { date })
})

const problem = computed(() => {
  if (backup.running) return ''
  if (backup.failure === 'folder') return t('backup.failed.folder')
  if (backup.failure) return t('backup.failed.other')
  return backup.needsPermission ? t('backup.waiting') : ''
})

function say(text: string, isError = false) {
  message.value = text
  messageIsError.value = isError
}

/** Entries that couldn't be encrypted can be backed up all the same. */
function finishSetup(result: MigrationResult | null) {
  if (!result) say(t('e2e.failed'), true)
  else if (result.failed.length) say(t('e2e.someFailed', { n: result.failed.length }), true)
  else say('')
}

async function chooseFolder() {
  say('')
  picking.value = true
  try {
    const picked = await pickFolder()
    if (picked) await backup.setFolder(picked)
  } catch (e) {
    console.error('Failed to use the backup folder', e)
    say(t('backup.folderRefused'), true)
  } finally {
    picking.value = false
  }
}

async function saveNow() {
  say('')
  await backup.backUp(true)
}

async function download() {
  say('')
  try {
    const count = await downloadBackup()
    if (count !== null) say(t('backup.exported', { n: count }))
  } catch {
    say(t('backup.exportFailed'), true)
  }
}
</script>
