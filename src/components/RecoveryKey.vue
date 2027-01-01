<template>
  <div class="space-y-4">
    <p class="text-sm text-gray-700 dark:text-gray-300">{{ $t('e2e.recoveryInfo') }}</p>
    <!-- Small enough to stay on one line on any phone -->
    <div class="@container space-y-2">
      <code
        data-testid="recovery-key"
        class="block font-mono text-[min(0.875rem,3.9cqw)] text-center whitespace-nowrap overflow-x-auto select-all p-2 rounded bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
        >{{ value }}</code
      >
      <button type="button" class="btn-secondary" @click="copy">
        {{ copied ? $t('e2e.copied') : $t('e2e.copy') }}
      </button>
    </div>
    <label class="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
      <input v-model="saved" type="checkbox" />
      {{ $t('e2e.recoverySaved') }}
    </label>
    <div class="flex justify-end">
      <button
        type="button"
        class="btn-primary"
        :disabled="!saved"
        data-test="recovery-done"
        @click="emit('done')"
      >
        {{ button }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

/** Shows a new recovery key, once, until the user has saved it. */
const props = defineProps<{ value: string; button: string }>()
const emit = defineEmits<{ done: [] }>()

const saved = ref(false)
const copied = ref(false)

async function copy() {
  try {
    await navigator.clipboard.writeText(props.value)
    copied.value = true
  } catch (e) {
    console.error('Copy failed', e)
  }
}
</script>
