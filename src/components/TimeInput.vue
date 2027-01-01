<template>
  <div role="group" :aria-label="$t('entry.time')" class="flex items-center gap-1.5">
    <input
      ref="hourInput"
      v-model="hourText"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      class="time-part"
      :aria-label="$t('entry.hour')"
      :aria-invalid="hour === null"
      data-test="time-hour"
      @focus="selectAll"
      @mousedown="keepSelected"
      @input="onHourInput"
      @blur="showTime"
      @keydown.up.prevent="step(60)"
      @keydown.down.prevent="step(-60)"
    />
    <span class="text-2xl" aria-hidden="true">:</span>
    <input
      ref="minuteInput"
      v-model="minuteText"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      maxlength="2"
      class="time-part"
      :aria-label="$t('entry.minute')"
      :aria-invalid="minute === null"
      data-test="time-minute"
      @focus="selectAll"
      @mousedown="keepSelected"
      @input="onMinuteInput"
      @blur="showTime"
      @keydown.up.prevent="step(1)"
      @keydown.down.prevent="step(-1)"
      @keydown.delete="onMinuteDelete"
    />
    <button
      v-if="hour12"
      type="button"
      class="btn-secondary ml-1 min-h-11"
      data-test="time-half"
      @click="step(12 * 60)"
    >
      {{ isAfternoon ? 'PM' : 'AM' }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { addMinutes, hourLabel, minuteLabel, usesHour12 } from '@/utils/clock'

/** Minutes since midnight, or null while what was typed is no time. */
const model = defineModel<number | null>({ required: true })

const clockLocale = useTimeLocale()
const hour12 = computed(() => usesHour12(clockLocale.value))

const hourInput = ref<HTMLInputElement | null>(null)
const minuteInput = ref<HTMLInputElement | null>(null)
const hourText = ref('')
const minuteText = ref('')
const isAfternoon = ref(false)

/** The hour from 0 to 23. With AM/PM, 0 and 13 to 23 can be typed too. */
const hour = computed(() => {
  if (!/^\d{1,2}$/.test(hourText.value)) return null
  const typed = Number(hourText.value)
  if (typed > 23) return null
  if (!hour12.value || typed === 0 || typed > 12) return typed
  return (typed % 12) + (isAfternoon.value ? 12 : 0)
})
const minute = computed(() => {
  if (!/^\d{1,2}$/.test(minuteText.value)) return null
  const typed = Number(minuteText.value)
  return typed < 60 ? typed : null
})
const typedTime = computed(() =>
  hour.value === null || minute.value === null ? null : hour.value * 60 + minute.value,
)

/** Writes the time out in full, unless it isn't valid and needs correcting. */
function showTime() {
  if (model.value === null) return
  const h = Math.floor(model.value / 60)
  isAfternoon.value = h >= 12
  hourText.value = hourLabel(h, hour12.value)
  minuteText.value = minuteLabel(model.value % 60)
}

watch(
  [model, hour12],
  () => {
    if (model.value !== typedTime.value) showTime()
  },
  { flush: 'sync' },
)
showTime()

function step(minutes: number) {
  if (model.value === null) return
  model.value = addMinutes(model.value, minutes)
  showTime()
}

const selectAll = (event: Event) => (event.target as HTMLInputElement).select()

/** A click into the field in use would put the cursor between the digits. */
function keepSelected(event: MouseEvent) {
  if (event.target !== document.activeElement) return
  event.preventDefault()
  selectAll(event)
}

function onHourInput() {
  // A whole time at once, such as 1430, 14:30 or 9.05
  const whole = /^(\d{1,2})\D?(\d{2})$/.exec(hourText.value.trim())
  if (whole) {
    hourText.value = whole[1]
    minuteText.value = whole[2]
  }
  const separated = !whole && /^\d{1,2}\D$/.test(hourText.value)
  hourText.value = hourText.value.replace(/\D/g, '').slice(0, 2)
  model.value = typedTime.value
  // On to the minutes once no other digit can follow
  const last = hour12.value ? 1 : 2
  const complete = hourText.value.length === 2 || Number(hourText.value) > last
  if (whole || (hour.value !== null && (separated || complete))) {
    void nextTick(() => minuteInput.value?.focus())
  }
}

function onMinuteInput() {
  minuteText.value = minuteText.value.replace(/\D/g, '')
  model.value = typedTime.value
}

function onMinuteDelete(event: KeyboardEvent) {
  if (event.key !== 'Backspace' || minuteText.value) return
  event.preventDefault()
  hourInput.value?.focus()
}

defineExpose({ focus: () => hourInput.value?.focus() })
</script>

<style scoped>
@reference "../assets/main.css";

.time-part {
  @apply w-16 min-h-12 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-center text-2xl tabular-nums text-gray-900 dark:text-gray-100;
}

.time-part:focus {
  @apply outline-2 outline-blue-500;
}

.time-part[aria-invalid='true'] {
  @apply border-red-500;
}
</style>
