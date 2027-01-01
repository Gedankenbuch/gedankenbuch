<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from 'vue'
import { RouterLink } from 'vue-router'
import router from '@/router'
import { useLockStore } from '@/stores/lock'
import { useDraftsStore } from '@/stores/drafts'
import { useSharedContent } from '@/composables/useSharedContent'
import { FingerPrintIcon } from '@heroicons/vue/24/outline'
import { useWindowFocus } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/config'
import { LOCK_SEASONS, LOCK_STYLES, pickRandom } from '@/lockscreen/types'
import { docSection } from '@/data/docs'
import { PASSKEY_ABORT_MS } from '@/services/passkeys'
import { appVersion } from '@/release'
import HelpLinks from './HelpLinks.vue'
import LockBackground from './LockBackground.vue'
import LockSkyInfo from './LockSkyInfo.vue'

/** Nobody may be there when the app asks by itself, so it gives up sooner */
const FOCUS_ABORT_MS = 30_000

const { t, locale } = useI18n()

const lock = useLockStore()
const drafts = useDraftsStore()
const config = useConfigStore()
// This component is made anew on each lock, so a random look stays until the diary is unlocked
const look = {
  style: config.lockStyle === 'random' ? pickRandom(LOCK_STYLES) : config.lockStyle,
  season: config.lockSeason === 'random' ? pickRandom(LOCK_SEASONS) : config.lockSeason,
}
// Set by the background: light text on a dark one, dark text on a light one
const onDark = ref(false)
const logoPlace = ref<HTMLElement | null>(null)
const openSharedContent = useSharedContent()
const pin = ref('')
const error = ref('')
const showPin = ref(!lock.biometricCredentialId)
const isRequesting = ref(false)
const focused = useWindowFocus()

const checking = ref(false)

const submit = async () => {
  // PIN checking is deliberately slow; ignore repeat submits meanwhile
  if (checking.value) return
  checking.value = true
  try {
    const ok = await lock.unlock(pin.value)
    if (!ok) {
      error.value = t('security.invalidPin')
      pin.value = ''
    } else {
      error.value = ''
      pin.value = ''
      await router.push(drafts.takeLandingRoute())
      void openSharedContent()
    }
  } finally {
    checking.value = false
  }
}

// Set while the fingerprint or face dialog is open
let request: AbortController | null = null
// The window can get the focus by accident, and gets it back when the dialog
// closes, so the focus asks only if nothing has asked since the diary locked
let asked = false

const biometricUnlock = async (giveUpAfter = PASSKEY_ABORT_MS) => {
  if (isRequesting.value || !lock.locked) return
  isRequesting.value = true
  asked = true
  const controller = new AbortController()
  request = controller
  const timer = setTimeout(() => controller.abort(), giveUpAfter)
  try {
    const ok = await lock.unlockWithBiometrics(controller.signal)
    if (ok) {
      await router.push(drafts.takeLandingRoute())
      void openSharedContent()
    }
  } finally {
    clearTimeout(timer)
    request = null
    isRequesting.value = false
  }
}

watch(focused, (isFocused) => {
  if (!isFocused || asked) return
  if (lock.locked && lock.biometricCredentialId && !showPin.value) {
    void biometricUnlock(FOCUS_ABORT_MS)
  }
})

// Don't leave the dialog open over the PIN field or the unlocked diary
watch(showPin, () => request?.abort())
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <div class="lock select-none min-h-screen flex items-center justify-center relative" :class="{ 'on-dark': onDark }">
    <LockBackground :variant="look.style" :season="look.season" :logo-place="logoPlace" @dark="onDark = $event" />
    <HelpLinks class="help absolute z-10" />
    <div class="text-center space-y-6 w-64 relative z-10">
      <div ref="logoPlace" class="relative w-48 h-48 mx-auto">
        <!-- in the Zen style, the background draws it -->
        <template v-if="look.style !== 'zen'">
          <div class="logo absolute inset-0"></div>
          <div class="logo-shimmer absolute inset-0"></div>
        </template>
      </div>
      <h1 class="text-[2.6rem] brand-text brand-name">{{ $t('common.diaryName') }}</h1>

      <div v-if="!showPin && lock.biometricCredentialId" class="space-y-8 animate-in fade-in duration-500">
        <button 
          @click="biometricUnlock()"
          class="group relative flex flex-col items-center justify-center gap-4 mx-auto transition-all"
        >
          <div class="w-24 h-24 flex items-center justify-center rounded-full soft-button border group-hover:scale-110 transition-all duration-300 backdrop-blur-md">
            <FingerPrintIcon class="w-12 h-12 scale-300" />
          </div>
          <span class="text-sm font-medium tracking-wide muted">{{ $t('security.tapToUnlock') }}</span>
        </button>

        <button 
          @click="showPin = true" 
          class="px-4 py-2 rounded-md soft-button border text-sm font-medium"
        >
          {{ $t('security.usePinInstead') }}
        </button>
      </div>

      <div v-else class="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <input
          v-model="pin"
          type="text"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="off"
          spellcheck="false"
          data-bwignore
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          :placeholder="$t('security.enterPin')"
          class="masked-input select-text w-full border-b-2 text-center text-2xl focus:outline-none py-2 bg-transparent"
          @keyup.enter="submit"
        />
        <div v-if="error" class="text-sm">
          <p class="error" role="alert">{{ error }}</p>
          <RouterLink
            :to="docSection('pin', locale)"
            class="inline-flex items-center min-h-11 underline underline-offset-4"
            data-test="pin-help"
            >{{ $t('help.pin') }}</RouterLink
          >
        </div>
        <button @click="submit" :disabled="checking" class="w-full py-2 disabled:opacity-60 disabled:cursor-wait main-button rounded">{{ $t('security.unlock') }}</button>
        
        <button 
          v-if="lock.biometricCredentialId" 
          @click="showPin = false"
          class="px-4 py-2 rounded-md soft-button border text-sm font-medium"
        >
          {{ $t('security.backToBiometrics') }}
        </button>
      </div>
    </div>
    <LockSkyInfo v-if="look.style === 'hills'" :season="look.season" class="sky-info absolute left-1/2 -translate-x-1/2 whitespace-nowrap" />
    <!-- So that a screenshot of a problem tells which version it was -->
    <p class="version absolute z-10 text-[8px] leading-none tabular-nums" data-test="lock-version">
      {{ appVersion }}
    </p>
  </div>
</template>

<style scoped>
.lock {
  --ink: #14181f;
  --paper: #ffffff;
  --error: #a3121f;
  color: var(--ink);
}
.lock.on-dark {
  --ink: #f1f4f8;
  --paper: #10151d;
  --error: #ffb4b4;
}

.muted,
.masked-input::placeholder {
  color: color-mix(in srgb, var(--ink) 75%, transparent);
}
.masked-input {
  border-color: color-mix(in srgb, var(--ink) 50%, transparent);
}
.help {
  top: calc(0.5rem + env(safe-area-inset-top));
  left: calc(1.25rem + env(safe-area-inset-left));
  color: color-mix(in srgb, var(--ink) 60%, transparent);
}
.version {
  bottom: calc(0.25rem + env(safe-area-inset-bottom));
  left: calc(1.25rem + env(safe-area-inset-left));
  color: color-mix(in srgb, var(--ink) 60%, transparent);
}
.error {
  color: var(--error);
}
.sky-info {
  bottom: calc(-0.25rem + env(safe-area-inset-bottom));
  padding: 1.5rem 4rem;
  color: color-mix(in srgb, var(--ink) 85%, transparent);
  /* a patch of mist, since the nearest hill can be as dark as the text */
  background: radial-gradient(
    closest-side,
    color-mix(in srgb, var(--paper) 48%, transparent),
    color-mix(in srgb, var(--paper) 36%, transparent) 45%,
    color-mix(in srgb, var(--paper) 10%, transparent) 78%,
    transparent
  );
}
/* no room below the buttons, for example with the keyboard open */
@media (max-height: 620px) {
  .sky-info {
    display: none;
  }
}
.main-button {
  background: var(--ink);
  color: var(--paper);
}
.soft-button {
  border-color: color-mix(in srgb, var(--ink) 20%, transparent);
  background: color-mix(in srgb, var(--paper) 40%, transparent);
}
.soft-button:hover,
.group:hover .soft-button {
  background: color-mix(in srgb, var(--paper) 60%, transparent);
}

.logo {
  background: var(--ink);
  mask: url('@/assets/images/logo.svg') center / contain no-repeat;
}

.logo-shimmer {
  background: linear-gradient(
    120deg,
    transparent 30%,
    rgba(255, 255, 255, 0.6) 50%,
    transparent 70%
  );
  background-size: 200% 100%;
  mask-image: url('@/assets/images/logo.svg');
  -webkit-mask-image: url('@/assets/images/logo.svg');
  mask-size: contain;
  -webkit-mask-size: contain;
  mask-repeat: no-repeat;
  -webkit-mask-repeat: no-repeat;
  mask-position: center;
  -webkit-mask-position: center;
  animation: shimmer 4s infinite linear;
}

@media (prefers-reduced-motion: reduce) {
  .logo-shimmer {
    display: none;
  }
}

@keyframes shimmer {
  0% {
    background-position: 100% 0;
  }
  100% {
    background-position: -100% 0;
  }
}
</style>
