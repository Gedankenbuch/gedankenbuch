<template>
  <form class="space-y-3" @submit.prevent="submit">
    <p v-if="info" class="text-sm text-gray-900 dark:text-gray-100">{{ info }}</p>
    <div v-else>
      <h3 class="text-sm font-medium text-gray-900 dark:text-gray-100">
        {{ $t('e2e.lockedTitle') }}
      </h3>
      <p class="text-xs text-gray-600 dark:text-gray-400 mt-0.5">{{ $t('e2e.lockedInfo') }}</p>
    </div>
    <div class="flex gap-2">
      <input
        v-model="secret"
        type="password"
        autocomplete="current-password"
        class="input-field flex-1"
        :placeholder="$t('e2e.secretPlaceholder')"
        :disabled="busy"
      />
      <button type="submit" class="btn-primary" :disabled="!secret || busy">
        {{ busy ? $t('common.processing') : $t('e2e.unlock') }}
      </button>
    </div>
    <div v-if="error" class="text-xs">
      <p class="text-red-600 dark:text-red-400" role="alert">{{ error }}</p>
      <RouterLink
        :to="docSection('passphrase', locale)"
        class="inline-flex items-center min-h-11 underline underline-offset-4"
        data-test="passphrase-help"
        >{{ $t('help.passphrase') }}</RouterLink
      >
    </div>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { docSection } from '@/data/docs'
import { useLockStore } from '@/stores/lock'
import { useSharedContent } from '@/composables/useSharedContent'

defineProps<{
  /** Says why the passphrase is needed, where the diary itself can be read */
  info?: string
}>()
const emit = defineEmits<{ unlocked: [] }>()
const { t, locale } = useI18n()
const lock = useLockStore()
const openSharedContent = useSharedContent()
const secret = ref('')
const busy = ref(false)
const error = ref('')

async function submit() {
  busy.value = true
  error.value = ''
  try {
    if (await lock.unlockEncryption(secret.value)) {
      secret.value = ''
      emit('unlocked')
      void openSharedContent()
    } else {
      error.value = t('e2e.wrongSecret')
    }
  } catch (e) {
    console.error('Failed to unlock encryption', e)
    error.value = t('e2e.failed')
  } finally {
    busy.value = false
  }
}
</script>
