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

async function toggle(event: Event) {
  const box = event.target as HTMLInputElement
  busy.value = true
  problem.value = null
  try {
    if (box.checked) {
      const result = await turnOnReminder(weeks.value, {
        title: t('reminder.title'),
        body: t('reminder.body'),
      })
      enabled.value = result === 'on'
      if (result !== 'on') problem.value = result
    } else {
      await turnOffReminder()
      enabled.value = false
    }
  } catch (error) {
    console.error('Failed to change the reminder', error)
    problem.value = 'failed'
  } finally {
    box.checked = enabled.value
    busy.value = false
  }
}

async function changeWeeks(event: Event) {
  weeks.value = Number((event.target as HTMLSelectElement).value) as ReminderWeeks
  await updateReminder({ weeks: weeks.value })
}
</script>

<template>
  <div class="space-y-2" data-test="writing-reminder">
    <div class="flex items-center justify-between gap-4">
      <div>
        <label
          for="writing-reminder"
          class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
          >{{ $t('reminder.setting') }}</label
        >
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
          {{ $t('reminder.description') }}
        </p>
      </div>
      <input
        id="writing-reminder"
        type="checkbox"
        class="toggle-checkbox shrink-0"
        :checked="enabled"
        :disabled="busy || (!supported && !enabled)"
        @change="toggle"
      />
    </div>
    <label v-if="supported" class="flex items-center justify-between gap-4">
      <span class="text-sm text-gray-900 dark:text-gray-100">{{ $t('reminder.after') }}</span>
      <select
        class="input-field w-auto!"
        data-test="reminder-weeks"
        :value="weeks"
        @change="changeWeeks"
      >
        <option v-for="n in REMINDER_WEEKS" :key="n" :value="n">
          {{ $t(`reminder.weeks.${n}`) }}
        </option>
      </select>
    </label>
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
