<!-- Shown on every device before the diary opens for the first time: the disclaimer, then how to start. -->
<template>
  <div class="min-h-screen font-sans text-gray-800 dark:text-gray-200" data-test="first-use-notice">
    <div class="max-w-xl mx-auto px-5 pb-16">
      <header class="flex items-center justify-between py-5">
        <span class="inline-flex items-center gap-2 min-h-11 brand-text text-2xl">
          <AppLogo class="size-9 text-black dark:text-white" />
          <span class="brand-name">Gedankenbuch</span>
        </span>
        <LanguageSwitch />
      </header>
      <main v-if="!noticeConfirmed" class="leading-relaxed">
        <h1 :class="HEADING">{{ $t('notice.title') }}</h1>
        <p class="mb-8">{{ $t('notice.intro') }}</p>
        <LegalSections :sections="disclaimer[config.language === 'de' ? 'de' : 'en']" />
        <div class="flex flex-wrap gap-3 pt-6 border-t border-gray-200 dark:border-gray-700">
          <button
            type="button"
            class="btn-primary min-h-11"
            data-test="notice-confirm"
            @click="agree"
          >
            {{ $t('notice.confirm') }}
          </button>
          <a
            :href="productUrl(config.language)"
            class="btn-secondary min-h-11"
            data-test="notice-leave"
            >{{ $t('notice.leave') }}</a
          >
        </div>
      </main>
      <main v-else class="leading-relaxed">
        <h1 ref="choiceHeading" tabindex="-1" :class="HEADING">{{ $t('notice.start.title') }}</h1>
        <div class="space-y-3">
          <button
            v-for="way in WAYS"
            :key="way.id"
            type="button"
            class="block w-full p-4 rounded-lg border text-left cursor-pointer"
            :class="
              way.id === 'setup'
                ? 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40'
                : 'border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
            "
            :data-test="`notice-${way.id}`"
            @click="way.go"
          >
            <strong class="block font-medium text-gray-900 dark:text-white">{{
              $t(`notice.start.${way.id}.title`)
            }}</strong>
            {{ $t(`notice.start.${way.id}.text`, { n: TRIAL_ENTRIES }) }}
          </button>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import AppLogo from './AppLogo.vue'
import LanguageSwitch from './LanguageSwitch.vue'
import LegalSections from './LegalSections.vue'
import {
  confirmNotice,
  connecting,
  noticeConfirmed,
  startSetup,
  startTrial,
  TRIAL_ENTRIES,
} from '@/composables/useFirstUseNotice'
import { pinSetupOpen } from '@/composables/useLockDiary'
import { disclaimer } from '@/data/disclaimer'
import { productUrl } from '@/data/site'
import { useConfigStore } from '@/stores/config'
import { useLockStore } from '@/stores/lock'

const HEADING = 'mt-6 mb-4 text-3xl tracking-tight text-gray-900 dark:text-white outline-none'

const lock = useLockStore()
const config = useConfigStore()
const router = useRouter()
/** The diary has opened, unless the setup comes first */
const emit = defineEmits<{ opened: [] }>()
const choiceHeading = useTemplateRef('choiceHeading')

const WAYS = [
  { id: 'setup', go: startSetup },
  { id: 'try', go: tryOut },
  { id: 'connect', go: connect },
  { id: 'restore', go: () => openSettings('backup') },
] as const

async function agree(): Promise<void> {
  confirmNotice()
  emit('opened') // someone who came for the samples has chosen already
  window.scrollTo(0, 0)
  await nextTick()
  choiceHeading.value?.focus()
}

function tryOut(): void {
  startTrial()
  emit('opened')
}

/** A diary from elsewhere brings what the setup asks for, so none follows */
async function openSettings(page: 'sync' | 'backup'): Promise<void> {
  await router.push({ name: 'settings', params: { page } })
  tryOut()
}

async function connect(): Promise<void> {
  await openSettings('sync')
  if (lock.hasPin) return
  // The server's login is only kept with a PIN
  connecting.value = true
  pinSetupOpen.value = true
}
</script>
