<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isReminderSupported } from '@/utils/reminder'
import {
  getReminderWeeks,
  REMINDER_WEEKS,
  turnOffReminder,
  turnOnReminder,
  updateReminder,
  type ReminderWeeks,
} from '@/utils/writingReminder'
import SettingRow from './settings/SettingRow.vue'

const { t } = useI18n()
const supported = isReminderSupported()
const enabled = defineModel<boolean>('enabled', { default: false })
const weeks = ref<ReminderWeeks>(2)
const busy = ref(false)
const problem = ref<'blocked' | 'not-installed' | 'failed' | null>(null)

onMounted(async () => {
  const saved = await getReminderWeeks()
  if (!saved) return
  weeks.value = saved
  enabled.value = true
  // Taken away in the settings of the browser or phone meanwhile
  if (supported && Notification.permission !== 'granted') problem.value = 'blocked'
})

/** One setting: after how long, or never */
async function change(event: Event) {
  const select = event.target as HTMLSelectElement
  const chosen = Number(select.value) as ReminderWeeks | 0
  busy.value = true
  problem.value = null
  try {
    if (!chosen) {
      await turnOffReminder()
      enabled.value = false
    } else {
      if (enabled.value) await updateReminder({ weeks: chosen })
      else {
        const result = await turnOnReminder(chosen, {
          title: t('reminder.title'),
          body: t('reminder.body'),
        })
        enabled.value = result === 'on'
        if (result !== 'on') problem.value = result
      }
      if (enabled.value) weeks.value = chosen
    }
  } catch (error) {
    console.error('Failed to change the reminder', error)
    problem.value = 'failed'
  } finally {
    // Shows what is in effect, also if turning it on didn't work
    select.value = String(enabled.value ? weeks.value : 0)
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-2" data-test="writing-reminder">
    <SettingRow
      :title="$t('reminder.setting')"
      :hint="$t('reminder.description')"
      label-for="writing-reminder"
      wrap
    >
      <select
        id="writing-reminder"
        class="input-field w-auto!"
        data-test="reminder-weeks"
        :value="enabled ? weeks : 0"
        :disabled="busy || (!supported && !enabled)"
        @change="change"
      >
        <option :value="0">{{ $t('reminder.never') }}</option>
        <option v-for="n in REMINDER_WEEKS" :key="n" :value="n">
          {{ $t(`reminder.weeks.${n}`) }}
        </option>
      </select>
    </SettingRow>
    <p v-if="enabled" class="text-sm text-gray-500 dark:text-gray-400">{{ $t('reminder.hint') }}</p>
    <p
      v-if="!supported || problem"
      class="text-sm text-amber-700 dark:text-amber-400"
      role="status"
      data-test="reminder-problem"
    >
      {{ $t(`reminder.problem.${supported ? problem : 'unsupported'}`) }}
    </p>
  </div>
</template>
