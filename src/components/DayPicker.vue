<template>
  <div v-if="days.length">
    <div class="grid grid-cols-7 gap-1 text-center text-xs text-gray-500 dark:text-gray-400 mb-1">
      <div v-for="name in weekdays" :key="name">{{ name }}</div>
    </div>
    <!-- Half a week more than fits shows that there is more -->
    <div
      class="grid grid-cols-7 gap-1 max-h-56 pointer-coarse:max-h-64 overflow-y-auto"
      data-test="day-picker"
    >
      <div v-if="leadingBlanks" :style="{ gridColumn: `span ${leadingBlanks}` }"></div>
      <button
        v-for="day in days"
        :key="day.key"
        type="button"
        class="relative min-h-9 pointer-coarse:min-h-11 rounded border text-sm text-gray-900 dark:text-gray-100 disabled:opacity-40"
        :class="[
          marks.get(day.key) === 'here' ? 'bg-blue-400/40 dark:bg-blue-600/40' : '',
          day.key === selected
            ? 'border-blue-600 dark:border-blue-400 ring-1 ring-blue-600 dark:ring-blue-400'
            : 'border-gray-300 dark:border-gray-700',
        ]"
        :disabled="day.key > today"
        :aria-label="label(day)"
        :aria-pressed="day.key === selected"
        :data-test="`day-${day.key}`"
        @click="selected = day.key === selected ? null : day.key"
      >
        <span v-if="day.month" class="block text-[0.625rem] leading-none">{{ day.month }}</span>
        {{ day.date.getDate() }}
        <span
          v-if="marks.get(day.key) === 'elsewhere'"
          class="absolute top-1 right-1 size-1.5 rounded-full bg-gray-500 dark:bg-gray-400"
          aria-hidden="true"
        ></span>
      </button>
    </div>
    <p
      class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400"
      aria-hidden="true"
    >
      <span class="flex items-center gap-1.5">
        <span class="size-3 rounded-sm bg-blue-400/40 dark:bg-blue-600/40"></span>
        {{ $t('pages.dayHere') }}
      </span>
      <span class="flex items-center gap-1.5">
        <span class="size-1.5 rounded-full bg-gray-500 dark:bg-gray-400"></span>
        {{ $t('pages.dayElsewhere') }}
      </span>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toDateInput } from '@/utils/dateSpan'
import { daysBetween, noonOf } from '@/utils/dayRange'

/** The days of a period in weeks, to choose one. Days are YYYY-MM-DD. */
const props = defineProps<{
  from: string
  to: string
  /** Days with entries in the collection, or only with others */
  marks: Map<string, 'here' | 'elsewhere'>
}>()
const selected = defineModel<string | null>({ required: true })

const { t, locale } = useI18n()
const today = toDateInput(Date.now())

const days = computed(() =>
  daysBetween(props.from, props.to).map((key, i) => {
    const date = noonOf(key)
    const named = i === 0 || date.getDate() === 1
    return {
      key,
      date,
      month: named ? date.toLocaleDateString(locale.value, { month: 'short' }) : '',
    }
  }),
)
const leadingBlanks = computed(() => (days.value[0].date.getDay() + 6) % 7)
const weekdays = computed(() =>
  Array.from({ length: 7 }, (_, i) =>
    // 1 January 2024 was a Monday
    new Date(2024, 0, 1 + i).toLocaleDateString(locale.value, { weekday: 'short' }),
  ),
)

function label({ key, date }: { key: string; date: Date }): string {
  const text = date.toLocaleDateString(locale.value, { dateStyle: 'long' })
  const mark = props.marks.get(key)
  if (!mark) return text
  return `${text}, ${t(mark === 'here' ? 'pages.dayHere' : 'pages.dayElsewhere')}`
}
</script>
