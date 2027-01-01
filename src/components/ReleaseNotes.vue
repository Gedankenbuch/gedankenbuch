<template>
  <BaseModal :title="$t('settings.system.whatsNew')" max-width="max-w-lg" @close="emit('close')">
    <div class="p-5 space-y-5" data-test="release-notes">
      <template v-if="update">
        <div>
          <p class="font-medium text-green-700 dark:text-green-400 tabular-nums">
            {{
              update.number
                ? $t('version.newNumber', { version: update.number })
                : $t('settings.system.newerRelease')
            }}
          </p>
          <p class="text-sm text-gray-500 dark:text-gray-400 tabular-nums">
            {{ $t('version.have', { version: appVersion }) }}
          </p>
        </div>
        <div v-if="!update.ready" class="text-sm text-gray-700 dark:text-gray-300">
          <p>{{ $t('settings.system.newerReleaseHint') }}</p>
          <code
            class="block mt-2 p-3 rounded-lg overflow-x-auto font-mono select-all bg-gray-100 dark:bg-gray-800"
            >docker compose exec web update</code
          >
        </div>
        <ChangelogList v-if="changes?.length" :parts="changes" />
        <p v-else class="text-sm text-gray-600 dark:text-gray-400">
          {{ $t(changes ? 'version.noChanges' : 'version.noNotes') }}
        </p>
      </template>
      <template v-else>
        <p class="font-medium text-gray-900 dark:text-gray-100 tabular-nums">
          {{ $t('version.number', { version: appVersion }) }}
        </p>
        <ChangelogList :parts="showAll ? changelog : changelog.slice(0, 1)" />
        <button v-if="!showAll" class="btn-secondary" @click="showAll = true">
          {{ $t('settings.system.olderChanges') }}
        </button>
      </template>
    </div>
    <template v-if="update?.ready" #footer>
      <button
        class="btn-primary w-full justify-center bg-green-600 hover:bg-green-700 dark:bg-green-600 dark:hover:bg-green-700 dark:text-white"
        data-test="update-now"
        @click="applyUpdate"
      >
        {{ $t('version.updateNow') }}
      </button>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseModal from './BaseModal.vue'
import ChangelogList from './ChangelogList.vue'
import { applyUpdate } from '@/pwa'
import { appVersion, newVersion } from '@/release'
import { changelog } from '@/utils/changelog'
import { changesSince } from '@/utils/release'

const props = defineProps<{ of: 'current' | 'new' }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const update = computed(() => (props.of === 'new' ? newVersion.value : null))
/** Null if the server didn't tell */
const changes = computed(() => {
  const parts = update.value?.release?.changelog
  return parts?.length ? changesSince(parts) : null
})
const showAll = ref(false)
</script>
