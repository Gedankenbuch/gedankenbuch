<template>
  <div class="flex flex-col gap-2">
    <div
      class="grid flex-1 gap-1.5"
      :class="options.length > 12 ? 'grid-cols-4' : 'grid-cols-3'"
      data-test="time-grid"
    >
      <button
        v-for="option in options"
        :key="option.time"
        type="button"
        class="min-h-11 rounded border text-lg tabular-nums"
        :class="
          option.time === model
            ? 'border-blue-600 bg-blue-600 text-white'
            : 'border-gray-200 dark:border-gray-700'
        "
        :aria-pressed="option.time === model"
        @click="pick(option.time)"
      >
        {{ option.label }}
      </button>
    </div>
    <!-- For the few times that have to be exact -->
    <div v-if="picking === 'minute'" class="grid grid-cols-2 gap-1.5">
      <button
        v-for="by in [-1, 1]"
        :key="by"
        type="button"
        class="btn-secondary min-h-11"
        :aria-label="$t(by < 0 ? 'entry.minuteEarlier' : 'entry.minuteLater')"
        :data-test="by < 0 ? 'minute-earlier' : 'minute-later'"
        @click="model = hour * 60 + ((model + by + 60) % 60)"
      >
        {{ by < 0 ? '−1 min' : '+1 min' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { hourLabel, minuteLabel, usesHour12 } from '@/utils/clock'

/** Hours, then minutes in steps of five, to tap. Closes itself after the minutes. */

/** Minutes since midnight */
const model = defineModel<number>({ required: true })
const picking = defineModel<'hour' | 'minute' | null>('picking', { required: true })

const clockLocale = useTimeLocale()
const hour12 = computed(() => usesHour12(clockLocale.value))
const hour = computed(() => Math.floor(model.value / 60))

const options = computed(() => {
  if (picking.value === 'minute') {
    return Array.from({ length: 12 }, (_, i) => ({
      time: hour.value * 60 + i * 5,
      label: minuteLabel(i * 5),
    }))
  }
  // With AM and PM, the twelve hours of the half that is chosen
  const first = hour12.value && hour.value >= 12 ? 12 : 0
  return Array.from({ length: hour12.value ? 12 : 24 }, (_, i) => ({
    time: (first + i) * 60 + (model.value % 60),
    label: hourLabel(first + i, hour12.value),
  }))
})

function pick(time: number) {
  model.value = time
  picking.value = picking.value === 'hour' ? 'minute' : null
}
</script>
