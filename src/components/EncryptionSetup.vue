<template>
  <div data-test="encryption-setup">
    <EncryptionInfoMissing v-if="encryptedElsewhere && !step" />
    <p
      v-else-if="waitingForSync && !step"
      class="text-xs text-gray-700 dark:text-gray-300"
      data-test="encryption-waits-for-sync"
    >
      {{ $t('e2e.waitingForSync') }}
    </p>
    <div v-if="guided" class="flex justify-end gap-2">
      <!-- The button to skip -->
      <slot />
      <button
        v-if="canStart"
        type="button"
        class="btn-primary min-h-11"
        data-test="encryption-start"
        @click="start"
      >
        {{ button }}
      </button>
    </div>
    <button
      v-else-if="canStart"
      type="button"
      class="btn-secondary"
      data-test="encryption-start"
      @click="start"
    >
      {{ button }}
    </button>

    <BaseModal
      v-if="step"
      :title="$t(progress ? 'e2e.title' : `e2e.steps.${step}`)"
      max-width="max-w-md"
      :show-close="canClose"
      @close="cancel"
    >
      <div class="p-5 space-y-4" data-test="encryption-window">
        <p v-if="!progress" class="text-xs text-gray-500 dark:text-gray-400">
          {{ $t('e2e.steps.count', { n: steps.indexOf(step) + 1, total: steps.length }) }}
        </p>
        <p v-if="info && step === steps[0]" class="text-sm text-gray-900 dark:text-gray-100">
          {{ info }}
        </p>
        <template v-if="step === 'pin'">
          <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('e2e.needsPin') }}</p>
          <NewPinForm v-model:busy="busy" :done="pinSet" @cancel="cancel" />
        </template>
        <PassphraseForm
          v-else-if="step === 'passphrase'"
          :busy="busy"
          @submit="enable"
          @cancel="cancel"
        />
        <ProgressBar
          v-else-if="progress"
          :label="$t('e2e.encrypting')"
          :done="progress.done"
          :total="progress.total"
        />
        <RecoveryKey
          v-else
          :value="recoveryKey"
          :button="$t('e2e.encryptEntries')"
          @done="encryptEntries"
        />
        <p v-if="failed" class="text-xs text-red-600 dark:text-red-400" role="alert">
          {{ $t('e2e.failed') }}
        </p>
      </div>
    </BaseModal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useConfirmSecurityChange } from '@/composables/useConfirmPin'
import db from '@/services/db'
import { useConfigStore } from '@/stores/config'
import { useEntriesStore, type MigrationResult } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import BaseModal from './BaseModal.vue'
import EncryptionInfoMissing from './EncryptionInfoMissing.vue'
import NewPinForm from './NewPinForm.vue'
import PassphraseForm from './PassphraseForm.vue'
import ProgressBar from './ProgressBar.vue'
import RecoveryKey from './RecoveryKey.vue'

/**
 * Encrypts a diary that isn't yet: PIN if there is none, passphrase, recovery
 * key, then all entries, step by step in a window. Opens with a button if it
 * gets a text for one. `info` says why, on the first step. `guided`: as the next
 * step of the setup. `pinConfirmed`: the PIN was set just now, so don't ask for it.
 */
const props = defineProps<{ button?: string; info?: string; guided?: boolean; pinConfirmed?: boolean }>()
/** `result` is null if encrypting the entries failed altogether. */
const emit = defineEmits<{ done: [result: MigrationResult | null]; cancel: [] }>()
/** From the new key until all is done. Keep this component until then, although encryption is on. */
const active = defineModel<boolean>('active', { default: false })

const lock = useLockStore()
const config = useConfigStore()
const entries = useEntriesStore()
const confirmSecurityChange = useConfirmSecurityChange()

const open = ref(false)
const pinIsNew = ref(false)
const busy = ref(false)
function pinSet() {
  pinIsNew.value = true
  busy.value = false // the form is gone by now and can't say so itself
}
const failed = ref(false)
const recoveryKey = ref('')
const progress = ref<{ done: number; total: number } | null>(null)

// Whether the diary is encrypted already is only known once the server answered
const waitingForSync = computed(
  () => config.syncEnabled && !['connected', 'active', 'paused'].includes(config.syncStatus),
)
const encryptedElsewhere = ref(false)
async function lookForEncryptedEntries() {
  encryptedElsewhere.value = !lock.encryptionEnabled && (await db.hasEncryptedEntries())
}
type Step = 'pin' | 'passphrase' | 'recovery'
const steps = ref<Step[]>([])
const step = computed<Step | null>(() => {
  if (recoveryKey.value || progress.value) return 'recovery'
  if (!open.value || encryptedElsewhere.value || waitingForSync.value) return null
  return lock.hasPin ? 'passphrase' : 'pin'
})
const canStart = computed(
  () => !!props.button && (!!step.value || (!encryptedElsewhere.value && !waitingForSync.value)),
)
/** The recovery key is shown only once, so nothing may close the window by accident. */
const canClose = computed(() => step.value !== 'recovery' && !busy.value)

function start() {
  steps.value = lock.hasPin ? ['passphrase', 'recovery'] : ['pin', 'passphrase', 'recovery']
  open.value = true
}
if (!props.button) start()

onMounted(lookForEncryptedEntries)
watch(() => config.syncStatus, lookForEncryptedEntries)

function cancel() {
  if (!canClose.value) return
  open.value = false
  failed.value = false
  emit('cancel')
}

async function enable(passphrase: string) {
  if (busy.value || (!pinIsNew.value && !props.pinConfirmed && !(await confirmSecurityChange()))) return
  busy.value = true
  failed.value = false
  active.value = true
  try {
    recoveryKey.value = await lock.enableEncryption(passphrase)
  } catch (e) {
    console.error('Failed to enable encryption', e)
    failed.value = true
    active.value = false
  } finally {
    busy.value = false
  }
}

async function encryptEntries() {
  progress.value = { done: 0, total: 0 }
  recoveryKey.value = ''
  let result: MigrationResult | null = null
  try {
    result = await entries.encryptAllEntries((done, total) => {
      progress.value = { done, total }
    })
  } catch (e) {
    console.error('Failed to encrypt the entries', e)
  }
  // Before this component may be gone
  open.value = false
  emit('done', result)
  active.value = false
  progress.value = null
}
</script>
