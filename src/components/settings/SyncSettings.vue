<template>
  <div class="space-y-6">
    <div
      class="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 space-y-2"
    >
      <div class="flex items-center justify-between">
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300">{{
          $t('settings.sync.status')
        }}</span>
        <div class="flex flex-col items-end">
          <span
            class="text-sm font-bold"
            :class="
              config.syncStatus === 'offline'
                ? 'text-amber-600 dark:text-amber-500'
                : config.syncEnabled
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-gray-500'
            "
            data-test="sync-state"
          >
            {{ $t(`settings.sync.states.${STATES[config.syncStatus] ?? 'failed'}`) }}
          </span>
          <!-- Sync Verification Info -->
          <div v-if="config.syncEnabled && remoteInfo && localInfo" class="text-xs mt-1 text-right">
            <span
              v-if="localDocCount === remoteDocCount"
              class="text-green-600 dark:text-green-400 font-medium"
            >
              {{ $t('settings.sync.everythingIsFine', { n: localDocCount }) }}
            </span>
            <span v-else class="text-amber-600 dark:text-amber-500">
              {{
                $t('settings.sync.syncing', {
                  local: localDocCount,
                  remote: remoteDocCount,
                })
              }}
            </span>
          </div>
        </div>
      </div>
      <div v-if="config.syncEnabled && remoteInfo" class="mt-3 space-y-2">
        <button
          type="button"
          class="btn-secondary !py-1 !px-2 !text-xs"
          :disabled="checkingSync"
          @click="checkSync"
        >
          {{ checkingSync ? $t('common.processing') : $t('settings.sync.check') }}
        </button>
        <p
          v-if="syncCheckMessage"
          class="text-xs"
          :class="
            syncCheckOk
              ? 'text-green-600 dark:text-green-400'
              : 'text-amber-600 dark:text-amber-500'
          "
        >
          {{ syncCheckMessage }}
        </p>
      </div>
      <div v-if="config.syncError" class="text-sm mt-2">
        <p class="text-red-500" role="alert">{{ config.syncError }}</p>
        <RouterLink
          :to="docSection('sync', locale)"
          class="inline-flex items-center min-h-11 underline underline-offset-4 text-gray-600 dark:text-gray-400"
          data-test="sync-help"
          >{{ $t('help.sync') }}</RouterLink
        >
      </div>
    </div>

    <dl v-if="config.syncEnabled" class="space-y-3" data-test="sync-server">
      <div class="flex flex-wrap justify-between gap-x-4">
        <dt class="font-medium">{{ $t('settings.sync.server') }}</dt>
        <dd class="min-w-0 break-all text-gray-700 dark:text-gray-300">{{ config.remoteUrl }}</dd>
      </div>
      <div class="flex flex-wrap justify-between gap-x-4">
        <dt class="font-medium">{{ $t('settings.sync.username') }}</dt>
        <dd class="min-w-0 break-all text-gray-700 dark:text-gray-300">
          {{ config.remoteUsername || '–' }}
        </dd>
      </div>
      <div class="flex flex-wrap gap-3 pt-1">
        <button
          type="button"
          class="btn-secondary"
          data-test="disable-sync"
          @click="config.disableSync()"
        >
          {{ $t('settings.sync.disable') }}
        </button>
        <button
          type="button"
          class="btn-secondary"
          :aria-expanded="changing"
          data-test="change-server"
          @click="toggleChanging"
        >
          {{ $t('settings.sync.change') }}
          <ChevronDownIcon class="ml-2 transition-transform" :class="changing && 'rotate-180'" />
        </button>
      </div>
    </dl>

    <!-- Hand the settings below from a syncing device to a new one -->
    <div class="flex items-center justify-between gap-4">
      <p class="text-sm text-gray-500 dark:text-gray-400">
        {{ $t(config.syncEnabled ? 'settings.sync.qr.showHint' : 'settings.sync.qr.scanHint') }}
      </p>
      <button
        v-if="config.syncEnabled"
        type="button"
        class="btn-secondary shrink-0"
        data-test="show-sync-code"
        :disabled="!lock.hasPin"
        @click="syncCodeOpen = true"
      >
        <QrCodeIcon class="w-4 h-4 mr-2" />
        {{ $t('settings.sync.qr.show') }}
      </button>
      <button
        v-else
        type="button"
        class="btn-secondary shrink-0"
        data-test="scan-sync-code"
        :disabled="!lock.hasPin"
        @click="((scanned = false), (syncScanOpen = true))"
      >
        <QrCodeIcon class="w-4 h-4 mr-2" />
        {{ $t('settings.sync.qr.scan') }}
      </button>
    </div>
    <SyncCodeModal v-if="syncCodeOpen" @close="syncCodeOpen = false" />
    <SyncScanModal v-if="syncScanOpen" @close="syncScanOpen = false" @scanned="handleSyncScanned" />

    <div v-if="!config.syncEnabled || changing" class="space-y-6" data-test="sync-setup-fields">
      <div class="space-y-4">
        <div class="space-y-2">
          <label class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
            $t('settings.sync.remoteUrl')
          }}</label>
          <input
            type="text"
            v-model="remoteUrl"
            class="input-field"
            :disabled="saving"
            placeholder="https://couch.example.com/diary"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="space-y-2">
            <label class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
              $t('settings.sync.username')
            }}</label>
            <input
              type="text"
              v-model="remoteUsername"
              class="input-field"
              :disabled="!lock.hasPin || saving"
              :placeholder="$t('settings.sync.username')"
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
          <div class="space-y-2">
            <label class="block text-sm font-medium text-gray-900 dark:text-gray-100">{{
              $t('settings.sync.password')
            }}</label>
            <input
              type="text"
              v-model="remotePassword"
              class="input-field masked-input"
              :disabled="!lock.hasPin || saving"
              :placeholder="$t('settings.sync.password')"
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
        </div>

        <p
          v-if="!lock.hasPin"
          class="text-sm text-amber-600 dark:text-amber-500 flex items-center gap-1"
        >
          <span>⚠️</span> {{ $t('settings.sync.credentialsRequired') }}
        </p>
      </div>

      <p
        v-if="scanned && !config.syncEnabled"
        role="status"
        class="text-sm text-green-700 dark:text-green-400"
        data-test="sync-scan-result"
      >
        {{ $t('settings.sync.qr.scanned') }}
      </p>

      <p
        v-if="changing && changeProblem"
        role="alert"
        class="text-sm text-red-600 dark:text-red-400"
        data-test="change-problem"
      >
        {{ changeProblem }}
      </p>

      <div class="flex flex-wrap gap-3">
        <button
          v-if="changing"
          type="button"
          class="btn-primary"
          data-test="save-and-sync"
          :disabled="!complete || saving"
          @click="saveAndSync"
        >
          {{ $t('settings.sync.saveAndSync') }}
        </button>
        <template v-else>
          <button
            type="button"
            class="btn-primary"
            :disabled="!complete"
            @click="config.testSync()"
          >
            {{ $t('settings.sync.test') }}
          </button>
          <button
            type="button"
            class="btn-secondary text-green-700 bg-green-50 hover:bg-green-100 dark:bg-green-900/20 dark:text-green-400 dark:hover:bg-green-900/30 border-green-200 dark:border-green-900"
            data-test="enable-sync"
            :disabled="!!config.syncNeeds || !complete"
            @click="config.enableSync()"
          >
            {{ $t('settings.sync.enable') }}
          </button>
        </template>
      </div>
    </div>

    <div v-if="config.syncNeeds" class="space-y-3" data-test="sync-setup">
      <ProgressBar
        v-if="config.syncNeeds === 'encrypting'"
        :label="$t('e2e.encrypting')"
        :done="config.syncEncrypting?.done ?? 0"
        :total="config.syncEncrypting?.total ?? 0"
      />
      <EncryptionSetup
        v-else-if="config.syncNeeds === 'encryption'"
        :info="$t('settings.sync.needs.encryption')"
        @done="config.enableSync()"
        @cancel="config.syncNeeds = null"
      />
      <BaseModal
        v-else
        :title="$t('e2e.lockedTitle')"
        max-width="max-w-md"
        @close="config.syncNeeds = null"
      >
        <EncryptionUnlockForm
          class="p-5"
          data-test="sync-passphrase"
          :info="$t('settings.sync.needs.passphrase')"
          @unlocked="config.enableSync()"
        />
      </BaseModal>
    </div>

    <DocsLink page="sync" />
    <SyncDevices class="pt-6 border-t border-gray-200 dark:border-gray-800" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ChevronDownIcon, QrCodeIcon } from '@heroicons/vue/24/outline'
import { docSection } from '@/data/docs'
import db from '@/services/db'
import { useConfigStore } from '@/stores/config'
import { useLockStore } from '@/stores/lock'
import { useSafetyStore } from '@/stores/safety'
import type { SyncSetup } from '@/utils/syncSetup'
import BaseModal from '../BaseModal.vue'
import DocsLink from '../DocsLink.vue'
import EncryptionSetup from '../EncryptionSetup.vue'
import EncryptionUnlockForm from '../EncryptionUnlockForm.vue'
import ProgressBar from '../ProgressBar.vue'
import SyncCodeModal from '../SyncCodeModal.vue'
import SyncDevices from '../SyncDevices.vue'
import SyncScanModal from '../SyncScanModal.vue'

/** What the settings call each `syncStatus`. While there is nothing to sync, it is 'paused'. */
const STATES: Record<string, string> = {
  disabled: 'off',
  connecting: 'connecting',
  connected: 'synced',
  active: 'syncing',
  paused: 'synced',
  offline: 'offline',
  error: 'failed',
  'auth failed': 'authFailed',
  testing: 'testing',
  'test ok': 'testOk',
  'test failed': 'testFailed',
}

const { t, locale } = useI18n()
const config = useConfigStore()
const lock = useLockStore()
const safety = useSafetyStore()

const localInfo = ref<Record<string, unknown> | null>(null)

/** The fields show what is saved. While sync is on, they are a draft until “Save and sync”. */
const draft = ref<Omit<SyncSetup, 'encrypted'> | null>(null)
const changing = computed(() => config.syncEnabled && !!draft.value)
const saving = ref(false)
const changeProblem = ref('')

const remoteUrl = computed({
  get: () => draft.value?.url ?? config.remoteUrl,
  set: (url: string) => {
    if (draft.value) draft.value.url = url
    else config.saveRemoteUrl(url)
  },
})

const remoteUsername = computed({
  get: () => draft.value?.username ?? config.remoteUsername,
  set: (username: string) => {
    if (draft.value) draft.value.username = username
    else config.saveRemoteCredentials(username, config.remotePassword)
  },
})

const remotePassword = computed({
  get: () => draft.value?.password ?? config.remotePassword,
  set: (password: string) => {
    if (draft.value) draft.value.password = password
    else config.saveRemoteCredentials(config.remoteUsername, password)
  },
})

const complete = computed(
  () => lock.hasPin && !!remoteUrl.value && !!remoteUsername.value && !!remotePassword.value,
)

function toggleChanging() {
  changeProblem.value = ''
  draft.value = draft.value
    ? null
    : {
        url: config.remoteUrl,
        username: config.remoteUsername,
        password: config.remotePassword,
      }
}
// What is typed belongs to the sync that was on
watch(
  () => config.syncEnabled,
  (on) => {
    if (!on && !saving.value) draft.value = null
  },
)

async function saveAndSync() {
  const setup = draft.value
  if (!setup || saving.value) return
  saving.value = true
  changeProblem.value = ''
  try {
    if (await config.changeSync(setup)) draft.value = null
  } catch (error) {
    changeProblem.value = (error as Error).message
  } finally {
    saving.value = false
  }
}

const syncCodeOpen = ref(false)
const syncScanOpen = ref(false)
const scanned = ref(false)

const handleSyncScanned = async (setup: SyncSetup) => {
  syncScanOpen.value = false
  await config.applySyncSetup(setup)
  scanned.value = true
}

const remoteInfo = ref<Record<string, unknown> | null>(null)

// Index (design) documents are built on each device and may be refused by
// the server, so the document counts leave them out.
// The local count is counted from the documents themselves: the browser
// database's own doc_count leaves out documents that arrived with photos.
const localDocCount = ref(0)
let localCountedAt: unknown = null
const remoteDesignDocs = ref(0)
let remoteDesignCountedAt: unknown = null
const remoteDocCount = computed(
  () => ((remoteInfo.value?.doc_count as number) ?? 0) - remoteDesignDocs.value,
)

const checkingSync = ref(false)
const syncCheckMessage = ref('')
const syncCheckOk = ref(false)

/** Compares every document with the server by id and revision. */
async function checkSync() {
  checkingSync.value = true
  syncCheckMessage.value = ''
  try {
    const result = await safety.compareWithServer()
    const pending = result.onlyLocal.length + result.differentRev.length
    syncCheckOk.value = pending === 0 && result.onlyRemote.length === 0
    if (syncCheckOk.value) {
      syncCheckMessage.value = t('settings.sync.checkOk', { n: result.local })
    } else {
      console.warn('Sync check', result)
      syncCheckMessage.value = t('settings.sync.checkPending', {
        missing: result.onlyLocal.length,
        different: result.differentRev.length,
        extra: result.onlyRemote.length,
      })
    }
  } catch (e) {
    console.error('Sync check failed', e)
    syncCheckOk.value = false
    syncCheckMessage.value = t('settings.sync.checkFailed')
  } finally {
    checkingSync.value = false
  }
}

const parseSeq = (seq: unknown) => {
  return typeof seq === 'string' ? seq.split('-')[0] : seq
}

// Only ask the server for stats once sync is on and it accepted the login.
// Polling while sync is off sent a failed login every second (and one per
// keystroke while typing the password), which tripped CouchDB's lockout.
const remoteStatsAllowed = () =>
  config.syncEnabled && ['connected', 'active', 'paused'].includes(config.syncStatus)

const fetchStats = async () => {
  const local = (await db.info()) as unknown as Record<string, unknown>
  // Recount only when something changed on this device
  if (local.update_seq !== localCountedAt) {
    localDocCount.value = await db.countLocalDocs()
    localCountedAt = local.update_seq
  }
  localInfo.value = local
  if (!config.remoteUrl || !remoteStatsAllowed()) {
    remoteInfo.value = null
    return
  }
  try {
    const info = (await db.getRemoteInfo(
      config.remoteUrl,
      config.remoteUsername,
      config.remotePassword,
    )) as unknown as Record<string, unknown>
    info.update_seq = parseSeq(info.update_seq)
    info.purge_seq = parseSeq(info.purge_seq)
    // Recount the server's design docs only when its document count changes
    if (info.doc_count !== remoteDesignCountedAt) {
      remoteDesignDocs.value = await db.countDesignDocs('remote')
      remoteDesignCountedAt = info.doc_count
    }
    remoteInfo.value = info
  } catch (err) {
    console.error('Error fetching remote db info:', err)
    remoteInfo.value = null
  }
}

let statsInterval: ReturnType<typeof setInterval>

onMounted(() => {
  fetchStats()
  statsInterval = setInterval(fetchStats, 1000)
})

onUnmounted(() => {
  clearInterval(statsInterval)
})
</script>
