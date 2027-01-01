<template>
  <form class="space-y-3" @submit.prevent="submit">
    <div>
      <label :for="`${id}-new`" class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
        {{ $t(change ? 'e2e.newPassphrase' : 'e2e.passphrase') }}
      </label>
      <input
        :id="`${id}-new`"
        ref="firstInput"
        v-model="passphrase"
        type="password"
        autocomplete="new-password"
        class="input-field"
      />
    </div>
    <div>
      <label :for="`${id}-repeat`" class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
        {{ $t('e2e.confirmPassphrase') }}
      </label>
      <input
        :id="`${id}-repeat`"
        v-model="repeated"
        type="password"
        autocomplete="new-password"
        class="input-field"
      />
    </div>
    <p class="text-[11px] text-gray-500 dark:text-gray-400">
      {{ $t(change ? 'e2e.changePassphraseHint' : 'e2e.passphraseHint') }}
    </p>
    <p v-if="error" class="text-xs text-red-600 dark:text-red-400">{{ error }}</p>
    <div class="flex flex-wrap justify-end gap-2">
      <button type="button" class="btn-secondary" :disabled="busy" @click="emit('cancel')">
        {{ $t('common.cancel') }}
      </button>
      <button type="submit" class="btn-primary" :disabled="!valid || busy">
        {{ busy && !change ? $t('e2e.creatingKeys') : $t(change ? 'e2e.save' : 'e2e.enable') }}
      </button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

const MIN_PASSPHRASE_LENGTH = 12

/** Asks for a new passphrase twice: a first one, or with `change` another one. */
defineProps<{ change?: boolean; busy?: boolean }>()
const emit = defineEmits<{ submit: [passphrase: string]; cancel: [] }>()

const { t } = useI18n()
const id = useId()
const passphrase = ref('')
const repeated = ref('')
const firstInput = useTemplateRef<HTMLInputElement>('firstInput')
onMounted(() => firstInput.value?.focus())

const error = computed(() => {
  if (!passphrase.value) return ''
  if (passphrase.value.length < MIN_PASSPHRASE_LENGTH) return t('e2e.passphraseTooShort')
  return repeated.value && passphrase.value !== repeated.value ? t('e2e.passphraseMismatch') : ''
})
const valid = computed(
  () => !error.value && !!passphrase.value && passphrase.value === repeated.value,
)

function submit() {
  if (valid.value) emit('submit', passphrase.value)
}
</script>
