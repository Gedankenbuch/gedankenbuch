<template>
  <BaseModal :title="$t('settings.sync.qr.showTitle')" max-width="max-w-sm" @close="emit('close')">
    <form v-if="!code" class="p-5 space-y-4" @submit.prevent="reveal">
      <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('settings.sync.qr.pinInfo') }}</p>
      <input
        ref="pinInput"
        v-model="pin"
        type="text"
        class="input-field masked-input"
        data-test="sync-code-pin"
        :placeholder="$t('settings.sync.qr.pin')"
        :aria-label="$t('settings.sync.qr.pin')"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        data-bwignore
        data-1p-ignore
        data-lpignore="true"
        data-form-type="other"
      />
      <p v-if="error" class="text-sm text-red-600 dark:text-red-400" role="alert">{{ error }}</p>
      <button type="submit" class="btn-primary w-full justify-center" :disabled="!pin || busy">
        {{ $t('settings.sync.qr.show') }}
      </button>
    </form>

    <div v-else class="p-5 space-y-4">
      <!-- Always dark on white: many scanners can't read inverted codes -->
      <div class="bg-white p-5 rounded-lg border border-gray-200">
        <svg
          :viewBox="`0 0 ${code.size} ${code.size}`"
          class="block w-full"
          shape-rendering="crispEdges"
          role="img"
          :aria-label="$t('settings.sync.qr.showTitle')"
          data-test="sync-code"
        >
          <path :d="code.path" fill="#000" />
        </svg>
      </div>
      <p class="text-sm text-gray-700 dark:text-gray-300">
        {{ $t('settings.sync.qr.showSteps') }}
      </p>
      <p class="text-sm text-amber-700 dark:text-amber-500">
        {{ $t('settings.sync.qr.showWarning') }}
      </p>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from './BaseModal.vue'
import { useConfigStore } from '@/stores/config'
import { useLockStore } from '@/stores/lock'
import { encodeSyncSetup } from '@/utils/syncSetup'

/** The code holds the sync password, so it doesn't stay on screen for long. */
const VISIBLE_MS = 2 * 60 * 1000

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const config = useConfigStore()
const lock = useLockStore()

const pinInput = ref<HTMLInputElement | null>(null)
const pin = ref('')
const busy = ref(false)
const error = ref('')
const code = ref<{ size: number; path: string } | null>(null)
let hideTimer: ReturnType<typeof setTimeout> | undefined

onMounted(() => pinInput.value?.focus())
onBeforeUnmount(() => clearTimeout(hideTimer))

async function reveal() {
  busy.value = true
  error.value = ''
  try {
    if (!(await lock.checkPin(pin.value))) {
      error.value = t('settings.sync.qr.wrongPin')
      return
    }
    pin.value = ''
    const { encodeQR } = await import('qr')
    const rows = encodeQR(
      encodeSyncSetup({
        url: config.remoteUrl,
        username: config.remoteUsername,
        password: config.remotePassword,
        encrypted: lock.encryptionEnabled,
      }),
      'raw',
    )
    const path = rows
      .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
      .join('')
    code.value = { size: rows.length, path }
    hideTimer = setTimeout(() => emit('close'), VISIBLE_MS)
  } catch (e) {
    console.error('Failed to create the sync setup code', e)
    error.value = t('settings.sync.qr.failed')
  } finally {
    busy.value = false
  }
}
</script>
