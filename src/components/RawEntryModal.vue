<template>
  <BaseModal :title="$t('rawData.title')" max-width="max-w-3xl" @close="emit('close')">
    <div class="p-4 space-y-3">
      <p v-if="failed" role="alert" data-test="raw-failed">{{ $t('rawData.failed') }}</p>
      <p v-else-if="!data">{{ $t('common.loading') }}</p>
      <template v-else>
        <div class="flex flex-wrap items-center gap-2">
          <template v-if="data.readable && isEncrypted">
            <button
              v-for="option in [false, true]"
              :key="`${option}`"
              type="button"
              :class="option === asStored ? 'btn-primary' : 'btn-secondary'"
              :aria-pressed="option === asStored"
              :data-test="option ? 'raw-stored' : 'raw-readable'"
              @click="asStored = option"
            >
              {{ $t(option ? 'rawData.stored' : 'rawData.readable') }}
            </button>
          </template>
          <button
            type="button"
            class="btn-secondary gap-2 ml-auto"
            data-test="raw-copy"
            @click="copy"
          >
            <ClipboardDocumentIcon />
            <span aria-live="polite">{{ $t(copied ? 'rawData.copied' : 'rawData.copy') }}</span>
          </button>
        </div>
        <p class="text-sm text-gray-600 dark:text-gray-400" data-test="raw-hint">{{ hint }}</p>
        <!-- Focusable, so that it can be scrolled with the keyboard -->
        <pre
          tabindex="0"
          class="max-h-[60vh] overflow-auto rounded-lg bg-gray-100 dark:bg-gray-800 p-3 font-mono text-xs whitespace-pre-wrap [overflow-wrap:anywhere] select-text"
          data-test="raw-json"
          >{{ json }}</pre
        >
      </template>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ClipboardDocumentIcon } from '@heroicons/vue/24/outline'
import BaseModal from './BaseModal.vue'
import { useEntriesStore, type RawEntry } from '@/stores/entries'
import { hasEncryptedParts } from '@/services/entryCrypto'
import { useDialogStore } from '@/stores/dialog'

/** Shows what the database holds for an entry, without a way to change it. */
const props = defineProps<{ entryId: string; rev?: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const { t } = useI18n()
const dialog = useDialogStore()
const entriesStore = useEntriesStore()

const data = ref<RawEntry | null>(null)
const failed = ref(false)
const asStored = ref(false)
const copied = ref(false)

const isEncrypted = computed(() => !!data.value && hasEncryptedParts(data.value.stored))
const json = computed(() => {
  if (!data.value) return ''
  const { stored, readable } = data.value
  return JSON.stringify(asStored.value || !readable ? stored : readable, null, 2)
})
const hint = computed(() => {
  if (!isEncrypted.value) return t('rawData.hint')
  if (!data.value?.readable) return t('rawData.hintLocked')
  return t(asStored.value ? 'rawData.hintStored' : 'rawData.hintReadable')
})

// Again when the entry changes, for example by sync
watch(
  () => [props.entryId, props.rev],
  async (_now, _before, onCleanup) => {
    let outdated = false
    onCleanup(() => (outdated = true))
    try {
      const loaded = await entriesStore.getRawEntry(props.entryId)
      if (outdated) return
      data.value = loaded
      failed.value = false
    } catch (e) {
      if (outdated) return
      console.error('Failed to read the raw data of an entry', e)
      failed.value = true
    }
  },
  { immediate: true },
)
watch(json, () => (copied.value = false))

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(json.value)
    copied.value = true
  } catch (e) {
    console.error('Copy failed', e)
    dialog.alert(t('rawData.copyFailed'))
  }
}
</script>
