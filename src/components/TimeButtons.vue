<template>
  <div role="group" :aria-label="$t('entry.time')" class="flex items-center gap-1.5">
    <button
      type="button"
      class="time-part"
      :class="{ 'is-picking': picking === 'hour' }"
      :aria-label="`${$t('entry.hour')}: ${hourLabel(hour, hour12)}`"
      :aria-expanded="picking === 'hour'"
      data-test="tap-hour"
      @click="picking = picking === 'hour' ? null : 'hour'"
    >
      {{ hourLabel(hour, hour12) }}
    </button>
    <span class="text-2xl" aria-hidden="true">:</span>
    <button
      type="button"
      class="time-part"
      :class="{ 'is-picking': picking === 'minute' }"
      :aria-label="`${$t('entry.minute')}: ${minuteLabel(minute)}`"
      :aria-expanded="picking === 'minute'"
      data-test="tap-minute"
      @click="picking = picking === 'minute' ? null : 'minute'"
    >
      {{ minuteLabel(minute) }}
    </button>
    <button
      v-if="hour12"
      type="button"
      class="btn-secondary ml-1 min-h-11"
      data-test="time-half"
      @click="model = addMinutes(model, 12 * 60)"
    >
      {{ hour >= 12 ? 'PM' : 'AM' }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { addMinutes, hourLabel, minuteLabel, usesHour12 } from '@/utils/clock'

/** Shows a time on touch screens; TimeGrid changes it, so no keyboard opens. */

/** Minutes since midnight */
const model = defineModel<number>({ required: true })
/** The part that TimeGrid shows, if any */
const picking = defineModel<'hour' | 'minute' | null>('picking', { required: true })

const clockLocale = useTimeLocale()
const hour12 = computed(() => usesHour12(clockLocale.value))
const hour = computed(() => Math.floor(model.value / 60))
const minute = computed(() => model.value % 60)
</script>

<style scoped>
@reference "../assets/main.css";

.time-part {
  @apply w-16 min-h-12 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-center text-2xl tabular-nums;
}

.time-part.is-picking {
  @apply border-blue-600 ring-2 ring-blue-600 dark:border-blue-400 dark:ring-blue-400;
}
</style>
