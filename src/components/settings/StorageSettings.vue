<template>
  <div class="space-y-6">
    <SettingRow :title="$t('settings.data.storageUsed')">
      <p class="text-gray-700 dark:text-gray-300" data-test="storage-used">{{ used }}</p>
    </SettingRow>
    <SettingRow
      v-if="kept"
      :title="$t(`safety.checks.storage.${kept.result}.title`)"
      :hint="$t(refused ? 'safety.persistRefused' : `safety.checks.storage.${kept.result}.detail`)"
      wrap
    >
      <button v-if="kept.action" type="button" class="btn-secondary shrink-0" @click="keep">
        {{ $t('safety.checks.storage.action') }}
      </button>
    </SettingRow>
    <section class="space-y-3 pt-6 border-t border-gray-200 dark:border-gray-800">
      <h3 class="text-lg font-medium text-red-600 dark:text-red-400">
        {{ $t('settings.data.reset') }}
      </h3>
      <p class="text-sm text-gray-700 dark:text-gray-300">{{ $t('settings.data.resetDesc1') }}</p>
      <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('settings.data.resetDesc2') }}</p>
      <button
        type="button"
        class="btn-secondary text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50"
        data-test="reset-diary"
        @click="resetDiary"
      >
        <TrashIcon class="mr-2" />
        {{ $t('settings.data.reset') }}
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { computedAsync } from '@vueuse/core'
import { TrashIcon } from '@heroicons/vue/24/outline'
import router from '@/router'
import db from '@/services/db'
import { forgetFolder } from '@/services/backupFolder'
import { useDialogStore } from '@/stores/dialog'
import { useSafetyStore } from '@/stores/safety'
import { formatFileSize } from '@/utils/fileSize'
import { turnOffReminder } from '@/utils/writingReminder'
import SettingRow from './SettingRow.vue'

const { t, locale } = useI18n()
const dialogStore = useDialogStore()

// Whether the browser may clear the diary when space runs low
const safety = useSafetyStore()
const kept = computed(() => safety.checks.find((check) => check.id === 'storage'))
const refused = ref(false)
async function keep() {
  refused.value = !(await safety.requestPersistence())
}

const estimate = computedAsync(async () => navigator.storage?.estimate?.())
const used = computed(() => {
  const { usage, quota } = estimate.value ?? {}
  if (usage === undefined) return t('settings.data.unknown')
  const size = formatFileSize(usage, locale.value)
  return quota
    ? t('settings.data.usedOf', { used: size, quota: formatFileSize(quota, locale.value) })
    : size
})

const resetDiary = async () => {
  const confirmed = await dialogStore.confirmDialog(
    t('settings.data.confirmReset'),
    t('settings.data.resetTitle'),
  )

  if (confirmed) {
    try {
      await db.reset()
      await forgetFolder().catch((e) => console.warn('Failed to forget the backup folder', e))
      await turnOffReminder().catch((e) => console.warn('Failed to turn off the reminder', e))
      localStorage.removeItem('memoir_unsynced_ids')
      // Start the app afresh. The stores still hold the old PIN key, diary keys
      // and sync state, and the reset dropped the listeners that notice when a
      // synced diary turns out to be encrypted.
      window.location.replace(router.resolve('/').href)
    } catch (e) {
      console.error('Failed to reset diary', e)
      dialogStore.alert(t('settings.data.failedToReset'))
    }
  }
}
</script>
