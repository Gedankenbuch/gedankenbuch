import { computed, ref } from 'vue'

/**
 * What comes before the diary: the disclaimer, for everyone, and the setup,
 * which someone who tries the diary out can put off for a few entries. All of
 * it is remembered on this device only.
 */
const STORAGE_KEY = 'memoir_notice_confirmed'
/** Raise it when what people agree to changes, so that everyone is asked again */
export const NOTICE_VERSION = 1

/** While the diary is used without the setup being finished */
const TRIAL_KEY = 'memoir_trial'
/** The sample entries, which don't count as written in the trial, and their collections */
const SAMPLES_KEY = 'memoir_sample_entries'
/** With this many own entries, the diary is no longer just tried out */
export const TRIAL_ENTRIES = 5

interface Confirmation {
  version: number
  at: string
  /** Missing on devices from before there was a setup, which don't need it anymore */
  setupOpen?: boolean
}

interface Trial {
  at: string
  /** The setup was open, so it goes on after a reload or in the installed app */
  settingUp?: boolean
  /** Steps of the setup that were done or skipped */
  passed?: string[]
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function remember(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {
    // Asked again next time
    console.warn(`Failed to remember ${key}`, e)
  }
}

const confirmation = readJson(STORAGE_KEY) as Confirmation | null
const trial = readJson(TRIAL_KEY) as Trial | null

/** Whether this device has agreed to the disclaimer */
export const noticeConfirmed = ref(confirmation?.version === NOTICE_VERSION)

/** Whether the setup is behind this device, or not needed on it */
export const setupDone = ref(noticeConfirmed.value && !confirmation?.setupOpen)

/** Whether the diary is, or was, used without finishing the setup */
export const trialStarted = ref(trial !== null)

/** Set by `useTrial` once there are too many entries to go on without the setup */
export const trialEnded = ref(false)

/** Whether the setup is open */
export const settingUp = ref(!!trial?.settingUp)

/** Steps of the setup that needn't come again */
export const passedSteps = ref<string[]>(trial?.passed ?? [])

/** Whether the PIN is asked for to connect this device to an existing diary, which then stays open */
export const connecting = ref(false)

/** Nothing of the diary opens before this */
export const diaryOpen = computed(
  () =>
    noticeConfirmed.value &&
    (setupDone.value || (trialStarted.value && !trialEnded.value && !settingUp.value)),
)

/** Whether the setup lies in front of the diary */
export const showSetup = computed(
  () => noticeConfirmed.value && !setupDone.value && (trialEnded.value || settingUp.value),
)

function rememberTrial(): void {
  const at = (readJson(TRIAL_KEY) as Trial | null)?.at ?? new Date().toISOString()
  remember(TRIAL_KEY, { at, settingUp: settingUp.value, passed: passedSteps.value })
}

function rememberConfirmation(): void {
  remember(STORAGE_KEY, {
    version: NOTICE_VERSION,
    at: new Date().toISOString(),
    ...(setupDone.value ? {} : { setupOpen: true }),
  } satisfies Confirmation)
}

export function confirmNotice(): void {
  noticeConfirmed.value = true
  rememberConfirmation()
}

export function startTrial(): void {
  if (setupDone.value || trialStarted.value) return
  trialStarted.value = true
  rememberTrial()
}

export function startSetup(): void {
  trialStarted.value = true
  settingUp.value = true
  rememberTrial()
}

export function passStep(step: string): void {
  if (!passedSteps.value.includes(step)) passedSteps.value = [...passedSteps.value, step]
  rememberTrial()
}

/** Back to the diary; the menu leads to the setup again. Not once the trial has ended. */
export function leaveSetup(): void {
  if (trialEnded.value) return
  settingUp.value = false
  rememberTrial()
}

/** At the end of the setup, or once a diary from elsewhere has arrived, which doesn't need it. */
export function finishSetup(): void {
  if (setupDone.value || !noticeConfirmed.value) return
  setupDone.value = true
  settingUp.value = false
  rememberConfirmation()
  localStorage.removeItem(TRIAL_KEY)
  localStorage.removeItem(SAMPLES_KEY)
}

/** Ids of samples, each with a mark that changes once someone edits it; null while it is being added */
export type Samples = Record<string, string | number | null>

export function samples(): Samples {
  const stored = readJson(SAMPLES_KEY)
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? (stored as Samples) : {}
}

export function rememberSample(id: string, mark: Samples[string] = null): void {
  if (!setupDone.value) remember(SAMPLES_KEY, { ...samples(), [id]: mark })
}
