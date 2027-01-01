<!-- Leads through everything that makes the diary safe to use, step by step, in front of the diary. -->
<template>
  <div
    class="fixed inset-0 z-[600] overflow-y-auto bg-soft font-sans text-gray-800 dark:text-gray-200"
    data-test="app-setup"
    :data-step="step"
  >
    <div class="max-w-xl mx-auto px-5 pb-16">
      <header class="flex items-center justify-between gap-4 py-5 min-h-11">
        <span v-if="step !== 'done'" class="text-sm text-gray-500 dark:text-gray-400">{{
          $t('setup.count', { n: shownSteps.indexOf(step) + 1, total: shownSteps.length - 1 })
        }}</span>
        <button
          v-if="!trialEnded && step !== 'done'"
          type="button"
          class="tap-target ml-auto text-sm hover:underline underline-offset-4"
          data-test="setup-leave"
          @click="leave"
        >
          {{ $t('setup.leave') }}
        </button>
      </header>
      <ProgressTrack
        v-if="step !== 'done'"
        :value="shownSteps.indexOf(step)"
        :max="shownSteps.length - 1"
      />
      <main
        :key="step"
        class="pt-8 space-y-5 leading-relaxed"
        :class="{ 'text-center': step === 'done' }"
      >
        <p v-if="trialEnded && step === steps[0]" data-test="setup-returned">
          {{ $t('setup.returned', { n: TRIAL_ENTRIES }) }}
        </p>
        <AppLogo v-if="step === 'done'" class="size-32 mx-auto text-black dark:text-white" />
        <h1
          ref="heading"
          tabindex="-1"
          class="text-3xl tracking-tight text-balance text-gray-900 dark:text-white outline-none"
        >
          <i18n-t :keypath="`setup.${step}.title`" scope="global">
            <template #name>
              <em>{{ $t('common.diaryName') }}</em>
            </template>
          </i18n-t>
        </h1>
        <p v-if="text" :class="{ 'text-xl text-balance': step === 'done' }">{{ $t(text) }}</p>

        <template v-if="step === 'samples'">
          <label v-if="samplesChanged" class="flex items-center gap-3 min-h-11">
            <input
              v-model="changedToo"
              type="checkbox"
              class="size-5 shrink-0"
              data-test="setup-samples-changed"
            />
            {{ $t('setup.samples.changedToo') }}
          </label>
          <div class="flex justify-end gap-2">
            <GoOnButton />
            <button
              type="button"
              class="btn-primary min-h-11"
              :disabled="busy"
              data-test="setup-samples"
              @click="deleteSamples"
            >
              {{ $t('setup.samples.action') }}
            </button>
          </div>
        </template>
        <SetupAbout v-else-if="step === 'about'" @done="next"><GoOnButton /></SetupAbout>
        <SetupStorage v-else-if="step === 'storage'" @kept="storageKept = true"
          ><GoOnButton
        /></SetupStorage>
        <NewPinForm
          v-else-if="step === 'pin' && !lock.hasPin && !confirmingSkip"
          :done="pinSet"
          :cancel-label="$t('setup.skip')"
          @cancel="skip"
        />
        <SetupPasskey v-else-if="step === 'passkey'" :pin="pin" @done="next">
          <GoOnButton />
        </SetupPasskey>
        <EncryptionSetup
          v-else-if="
            step === 'encryption' && !confirmingSkip && (encrypting || !lock.encryptionEnabled)
          "
          v-model:active="encrypting"
          guided
          :pin-confirmed="!!pin"
          :button="$t('setup.encryption.action')"
          @done="encrypted"
        >
          <GoOnButton />
        </EncryptionSetup>
        <BackupSettings
          v-else-if="step === 'copy' && !confirmingSkip"
          create-only
          :has-backup="ready"
          :pin-confirmed="!!pin"
        >
          <GoOnButton />
        </BackupSettings>
        <ul
          v-else-if="step === 'done'"
          class="w-fit mx-auto space-y-2 text-left"
          data-test="setup-summary"
        >
          <li
            v-for="(state, item) in summary"
            :key="item"
            class="flex items-start gap-3"
            :data-state="state"
          >
            <ExclamationCircleIcon
              v-if="state === 'open'"
              class="size-6 shrink-0 text-amber-700 dark:text-amber-400"
            />
            <CheckCircleIcon v-else class="size-6 shrink-0 text-green-700 dark:text-green-400" />
            {{ $t(`setup.done.${item}.${state}`) }}
          </li>
        </ul>
        <template v-else>
          <MapSettings v-if="step === 'maps'" />
          <WritingReminderSettings v-if="step === 'reminder'" v-model:enabled="reminderOn" />
          <div v-if="!confirmingSkip" class="flex justify-end gap-2">
            <GoOnButton />
            <button
              v-if="step === 'install' && way === 'button' && !installed"
              type="button"
              class="btn-primary min-h-11"
              data-test="setup-install"
              @click="installApp"
            >
              {{ $t('setup.install.action') }}
            </button>
          </div>
        </template>

        <p v-if="problem" class="text-sm text-amber-700 dark:text-amber-400" role="alert">
          {{ problem }}
        </p>

        <div
          v-if="confirmingSkip"
          class="p-3 space-y-4 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/10"
          role="alert"
          data-test="setup-risk"
        >
          <p>{{ $t(`setup.${step}.risk`) }}</p>
          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="btn-secondary min-h-11"
              data-test="setup-risk-confirm"
              @click="next"
            >
              {{ $t('setup.ownRisk') }}
            </button>
            <button type="button" class="btn-primary min-h-11" @click="confirmingSkip = false">
              {{ $t('setup.back') }}
            </button>
          </div>
        </div>
        <p v-if="step === 'done'" class="text-sm text-gray-500 dark:text-gray-400">
          {{ $t('setup.done.settings') }}
        </p>
        <div v-if="step === 'done'">
          <button
            type="button"
            class="btn-primary min-h-11"
            data-test="setup-finish"
            @click="finish"
          >
            {{ $t(syncNext ? 'setup.setUpSync' : 'setup.finish') }}
          </button>
        </div>
        <button
          v-if="step === 'copy'"
          type="button"
          class="block min-h-11 text-left underline underline-offset-4"
          data-test="setup-sync"
          @click="chooseSync"
        >
          {{ $t('setup.copy.sync') }}
        </button>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, h, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { CheckCircleIcon, ExclamationCircleIcon } from '@heroicons/vue/24/outline'
import {
  finishSetup,
  leaveSetup,
  passedSteps,
  passStep,
  samples,
  TRIAL_ENTRIES,
  trialEnded,
} from '@/composables/useFirstUseNotice'
import { install, installed, installWay } from '@/composables/useInstall'
import { useBackupStore } from '@/stores/backup'
import type { MigrationResult } from '@/stores/entries'
import { useLockStore } from '@/stores/lock'
import { usePagesStore } from '@/stores/pages'
import { browserAsksToKeep, useSafetyStore } from '@/stores/safety'
import { overlayStack } from '@/utils/overlayStack'
import { isReminderSupported } from '@/utils/reminder'
import AppLogo from './AppLogo.vue'
import BackupSettings from './BackupSettings.vue'
import EncryptionSetup from './EncryptionSetup.vue'
import MapSettings from './MapSettings.vue'
import NewPinForm from './NewPinForm.vue'
import ProgressTrack from './ProgressTrack.vue'
import SetupAbout from './SetupAbout.vue'
import SetupPasskey from './SetupPasskey.vue'
import SetupStorage from './SetupStorage.vue'
import WritingReminderSettings from './WritingReminderSettings.vue'

const emit = defineEmits<{ opened: [] }>()
const { t } = useI18n()
const router = useRouter()
const lock = useLockStore()
const backup = useBackupStore()
const pages = usePagesStore()
const safety = useSafetyStore()

/** Skipping one of these has a consequence that has to be accepted first. */
const RISKY = ['pin', 'encryption', 'copy']

const way = installWay()
/** Kept from the PIN step for the passkey, which encrypts it, and until the diary locks */
const pin = ref('')

/**
 * The maps come before the page about oneself, which looks up the home.
 * Installing comes first: on an iPhone the app doesn't see what was written in
 * Safari, and the reminder needs it. The reminder comes before the storage, as
 * Chrome keeps the data of sites that may show notifications. What is set up
 * already is left out, and the list then stays as it is until the end.
 */
const steps = [
  Object.keys(samples()).length > 0 && 'samples',
  way && 'install',
  'maps',
  !pages.me && 'about',
  isReminderSupported() && 'reminder',
  !!navigator.storage?.persist && 'storage',
  !lock.hasPin && 'pin',
  !lock.hasPin && lock.isBiometricSupported && 'passkey',
  !lock.encryptionEnabled && 'encryption',
  !hasCopy() && 'copy',
  'done',
].filter((id) => typeof id === 'string')

const storageKept = ref(false)
/** Nothing to do for the storage once the browser agreed */
const shownSteps = computed(() => steps.filter((id) => id !== 'storage' || !storageKept.value))
const step = computed(
  () =>
    shownSteps.value.find(
      (id) => !passedSteps.value.includes(id) && !(id === 'passkey' && !pin.value),
    ) ?? 'done',
)
const text = computed(() => {
  if (step.value === 'install') return `setup.install.${way}`
  if (step.value === 'pin' && lock.isBiometricSupported) return 'setup.pin.textPasskey'
  if (step.value === 'copy' && !backup.canUseFolder) return 'setup.copy.textFile'
  // They have texts of their own
  return ['reminder', 'storage'].includes(step.value) ? '' : `setup.${step.value}.text`
})

const busy = ref(false)
const encrypting = ref(false)
const samplesChanged = ref(false)
const changedToo = ref(false)
/** Sync was chosen instead of a backup */
const syncNext = ref(false)
const reminderOn = ref(false)
const confirmingSkip = ref(false)
const problem = ref('')

function hasCopy() {
  return !!(backup.config?.lastAt || backup.notedAt)
}

const ready = computed(() => {
  if (step.value === 'maps') return true
  if (step.value === 'install') return installed.value
  if (step.value === 'reminder') return reminderOn.value
  if (step.value === 'pin') return lock.hasPin
  if (step.value === 'encryption') return lock.encryptionEnabled && !encrypting.value
  return step.value === 'copy' && hasCopy() && !backup.running
})

const okOrOpen = (ok: boolean) => (ok ? 'ok' : 'open')
function copyState() {
  if (!hasCopy() || backup.interval) return okOrOpen(hasCopy())
  return backup.offerInterval ? 'offered' : 'once'
}
const summary = computed(() => ({
  pin: okOrOpen(lock.hasPin),
  encryption: okOrOpen(lock.encryptionEnabled),
  copy: copyState(),
  ...(steps.includes('storage') ? { storage: okOrOpen(storageKept.value) } : {}),
}))

/** Goes on to the next step, after it is done or without it. Each step puts it beside its own button. */
const GoOnButton = () =>
  h(
    'button',
    {
      type: 'button',
      class: [ready.value ? 'btn-primary' : 'btn-secondary', 'min-h-11'],
      disabled: busy.value || encrypting.value || backup.running,
      'data-test': ready.value ? 'setup-next' : 'setup-skip',
      onClick: ready.value ? next : skip,
    },
    t(ready.value ? 'setup.next' : step.value === 'samples' ? 'setup.samples.keep' : 'setup.skip'),
  )

const heading = useTemplateRef('heading')
watch(step, async () => {
  confirmingSkip.value = false
  await nextTick()
  // The form for the PIN puts the cursor into its first field
  if (step.value !== 'pin') heading.value?.focus()
})

async function next(): Promise<void> {
  problem.value = ''
  const passed = step.value
  // The step before can have changed the browser's mind
  if (['install', 'reminder'].includes(passed)) await askToKeep()
  passStep(passed)
}

/** Browsers that ask the user do so in the step for it. */
async function askToKeep(): Promise<void> {
  storageKept.value = browserAsksToKeep()
    ? ((await navigator.storage?.persisted?.()) ?? false)
    : await safety.requestPersistence().catch(() => false)
}

function skip(): void {
  if (RISKY.includes(step.value)) confirmingSkip.value = true
  else next()
}

function pinSet(newPin: string): void {
  pin.value = newPin
  next()
}

async function installApp(): Promise<void> {
  if (await install()) next()
}

async function deleteSamples(): Promise<void> {
  busy.value = true
  try {
    const { removeDemoDiary } = await import('@/services/demoDiary')
    await removeDemoDiary(samples(), changedToo.value)
    next()
  } catch (e) {
    console.error('Failed to delete the samples', e)
    problem.value = t('setup.samples.failed')
  } finally {
    busy.value = false
  }
}

/** Entries that couldn't be encrypted are no reason to stop here. */
function encrypted(result: MigrationResult | null): void {
  if (!result) problem.value = t('e2e.failed')
  else if (result.failed.length) problem.value = t('e2e.someFailed', { n: result.failed.length })
  else next()
}

/** The summary comes first, then the settings for it. */
function chooseSync(): void {
  syncNext.value = true
  next()
}

async function finish(): Promise<void> {
  if (syncNext.value) await router.push({ name: 'settings', query: { tab: 'sync' } })
  finishSetup()
  emit('opened')
}

function leave(): void {
  // Nothing is left to do at the summary
  if (step.value === 'done') return void finish()
  leaveSetup()
  emit('opened')
}

const OVERLAY = 'app-setup'
onMounted(async () => {
  // After the trial, neither Esc nor Back closes it
  overlayStack.register(OVERLAY, leave, { closeOnBack: !trialEnded.value })
  heading.value?.focus()
  await askToKeep()
  if (step.value === 'samples') {
    const { hasChangedSamples } = await import('@/services/demoDiary')
    samplesChanged.value = await hasChangedSamples(samples())
  }
})
onUnmounted(() => overlayStack.unregister(OVERLAY))
</script>
