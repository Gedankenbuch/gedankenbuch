<template>
  <form class="space-y-4" @submit.prevent="save">
    <input
      ref="pinInput"
      v-model="pin"
      v-bind="fieldAttrs"
      class="input-field masked-input"
      :placeholder="$t('settings.security.newPin')"
      :aria-label="$t('settings.security.newPin')"
      data-test="pin-setup-new"
      @input="error = ''"
    />
    <input
      ref="confirmInput"
      v-model="confirmPin"
      v-bind="fieldAttrs"
      class="input-field masked-input"
      :placeholder="$t('settings.security.confirmPin')"
      :aria-label="$t('settings.security.confirmPin')"
      data-test="pin-setup-confirm"
      @input="error = ''"
    />
    <p v-if="error" class="text-sm text-red-600 dark:text-red-400" role="alert">{{ error }}</p>
    <p class="text-xs text-gray-500 dark:text-gray-400">
      {{ $t('pinSetup.forgotten') }}
      <template v-if="lockAfter && lock.lockTimeout > 0">
        {{ $t('pinSetup.autoLock', { n: lock.lockTimeout }) }}
      </template>
    </p>
    <div class="flex justify-end gap-2">
      <button type="button" class="btn-secondary" @click="emit('cancel')">
        {{ cancelLabel ?? $t(lockAfter ? 'pinSetup.notNow' : 'common.cancel') }}
      </button>
      <button type="submit" class="btn-primary" :disabled="!pin || busy" data-test="pin-setup-save">
        {{ $t(lockAfter ? 'pinSetup.save' : 'settings.security.setPin') }}
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLockStore } from '@/stores/lock'

/** Sets a first PIN. */
const props = defineProps<{
  /** Lock the diary with the new PIN right away */
  lockAfter?: boolean
  cancelLabel?: string
  /** Not an event: locking may have removed this form, which then can't send any */
  done?: (pin: string) => void
}>()
const emit = defineEmits<{ cancel: [] }>()
const busy = defineModel<boolean>('busy', { default: false })

const { t } = useI18n()
const lock = useLockStore()

const pin = ref('')
const confirmPin = ref('')
const error = ref('')

const pinInput = useTemplateRef<HTMLInputElement>('pinInput')
const confirmInput = useTemplateRef<HTMLInputElement>('confirmInput')
onMounted(() => pinInput.value?.focus())

// Keeps password managers from offering to save the PIN
const fieldAttrs = {
  type: 'text',
  autocomplete: 'off',
  autocorrect: 'off',
  autocapitalize: 'off',
  spellcheck: false,
  'data-bwignore': '',
  'data-1p-ignore': '',
  'data-lpignore': 'true',
  'data-form-type': 'other',
} as const

async function save(): Promise<void> {
  if (!pin.value || busy.value) return
  if (pin.value !== confirmPin.value) {
    // Enter in the first field goes on to the second one
    if (confirmPin.value) error.value = t('pinSetup.mismatch')
    confirmInput.value?.focus()
    return
  }
  busy.value = true
  try {
    await lock.setPin(pin.value, { lock: props.lockAfter })
    props.done?.(pin.value)
  } catch (e) {
    console.error('Failed to set the PIN', e)
    error.value = t('pinSetup.failed')
  } finally {
    busy.value = false
  }
}
</script>
