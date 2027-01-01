<!-- Turns on unlocking with a passkey, right after the PIN was set -->
<template>
  <div class="flex justify-end gap-2">
    <!-- The button to skip -->
    <slot />
    <button
      type="button"
      class="btn-primary min-h-11"
      :disabled="busy"
      data-test="setup-passkey"
      @click="register"
    >
      {{ $t('setup.passkey.action') }}
    </button>
  </div>
  <p v-if="problem" class="text-sm text-amber-700 dark:text-amber-400" role="alert">
    {{ problem }}
  </p>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLockStore } from '@/stores/lock'

const { pin } = defineProps<{ pin: string }>()
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()
const lock = useLockStore()
const busy = ref(false)
const problem = ref('')

async function register(): Promise<void> {
  busy.value = true
  problem.value = ''
  try {
    const result = await lock.registerBiometrics(pin)
    if (result === 'ok') emit('done')
    else {
      problem.value = t(
        `settings.security.${result === 'failed' ? 'passkeyFailed' : 'passkeyNoPrf'}`,
      )
    }
  } finally {
    busy.value = false
  }
}
</script>
