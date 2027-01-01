<!-- Whether a backup that is due also shows as a notification -->
<template>
  <div v-if="supported" class="space-y-2">
    <label class="flex items-center justify-between gap-4 text-sm text-gray-900 dark:text-gray-100">
      {{ $t('backup.reminder.setting') }}
      <input
        type="checkbox"
        class="toggle-checkbox shrink-0"
        :checked="enabled"
        :disabled="busy"
        data-test="backup-reminder"
        @change="toggle"
      />
    </label>
    <p v-if="problem" class="text-sm text-amber-700 dark:text-amber-400" role="status">
      {{ $t(`reminder.problem.${problem}`) }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  isBackupReminderOn,
  turnOffBackupReminder,
  turnOnBackupReminder,
} from '@/utils/backupReminder'
import { isReminderSupported } from '@/utils/reminder'

const { t } = useI18n()
const supported = isReminderSupported()
const enabled = ref(false)
const busy = ref(false)
const problem = ref<'blocked' | 'not-installed' | 'failed' | null>(null)

onMounted(async () => {
  enabled.value = supported && (await isBackupReminderOn())
  // Taken away in the settings of the browser or phone meanwhile
  if (enabled.value && Notification.permission !== 'granted') problem.value = 'blocked'
})

async function toggle(event: Event) {
  const box = event.target as HTMLInputElement
  busy.value = true
  problem.value = null
  try {
    if (box.checked) {
      const result = await turnOnBackupReminder({
        title: t('backup.reminder.title'),
        body: t('backup.reminder.body'),
      })
      enabled.value = result === 'on'
      if (result !== 'on') problem.value = result
    } else {
      await turnOffBackupReminder()
      enabled.value = false
    }
  } catch (error) {
    console.error('Failed to change the backup reminder', error)
    problem.value = 'failed'
  } finally {
    box.checked = enabled.value
    busy.value = false
  }
}
</script>
