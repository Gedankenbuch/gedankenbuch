<template>
  <BaseModal :title="$t('entry.changeDate')" max-width="max-w-sm" @close="emit('close')">
    <form id="entry-date-form" class="p-4 space-y-4" @submit.prevent="save">
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          class="step-button"
          :aria-label="$t('entry.previousDay')"
          :title="$t('entry.previousDay')"
          data-test="previous-day"
          @click="moveDay(-1)"
        >
          <ChevronLeftIcon />
        </button>
        <p class="text-center font-medium" aria-live="polite" data-test="chosen-day">
          {{ fullDate(day) }}
        </p>
        <button
          type="button"
          class="step-button"
          :aria-label="$t('entry.nextDay')"
          :title="$t('entry.nextDay')"
          data-test="next-day"
          @click="moveDay(1)"
        >
          <ChevronRightIcon />
        </button>
      </div>

      <div class="flex min-h-12 flex-wrap items-center justify-center gap-3">
        <template v-if="!noTime">
          <TimeButtons
            v-if="isTouch && time !== null"
            v-model="time"
            v-model:picking="picking"
          />
          <TimeInput v-else ref="timeInput" v-model="time" />
        </template>
        <button
          type="button"
          class="btn-secondary min-h-11 !text-sm"
          data-test="toggle-time"
          @click="toggleTime"
        >
          {{ $t(noTime ? 'entry.addTime' : 'entry.noTime') }}
        </button>
      </div>

      <!-- The hours and minutes take the place of the calendar, so nothing moves -->
      <div class="relative">
        <TimeGrid
          v-if="picking && time !== null"
          v-model="time"
          v-model:picking="picking"
          class="absolute inset-0"
        />
        <div :class="{ invisible: picking }">
          <div class="flex items-center gap-2 mb-2">
            <button
              type="button"
              class="step-button"
              :aria-label="$t('common.previousMonth')"
              :title="$t('common.previousMonth')"
              data-test="previous-month"
              @click="showMonth(year, month - 1)"
            >
              <ChevronLeftIcon />
            </button>
            <select
              :value="month"
              class="picker flex-1"
              :aria-label="$t('calendar.month')"
              data-test="pick-month"
              @change="showMonth(year, Number(($event.target as HTMLSelectElement).value))"
            >
              <option v-for="(name, i) in monthNames" :key="i" :value="i">{{ name }}</option>
            </select>
            <select
              :value="year"
              class="picker"
              :aria-label="$t('calendar.year')"
              data-test="pick-year"
              @change="showMonth(Number(($event.target as HTMLSelectElement).value), month)"
            >
              <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
            </select>
            <button
              type="button"
              class="step-button"
              :aria-label="$t('common.nextMonth')"
              :title="$t('common.nextMonth')"
              data-test="next-month"
              @click="showMonth(year, month + 1)"
            >
              <ChevronRightIcon />
            </button>
          </div>
          <div class="grid grid-cols-7 gap-1 text-center text-sm">
            <div
              v-for="name in weekdays"
              :key="name"
              class="text-xs text-gray-500 dark:text-gray-400"
            >
              {{ name }}
            </div>
            <div v-for="n in leadingBlanks" :key="`blank-${n}`"></div>
            <button
              v-for="key in days"
              :key="key"
              type="button"
              class="min-h-9 pointer-coarse:min-h-11 rounded border"
              :class="[
                key === day
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-gray-200 hover:bg-gray-100 dark:border-gray-700 dark:hover:bg-gray-800',
                key === today && key !== day ? 'text-red-600 dark:text-red-400' : '',
                key > today ? 'opacity-50' : '',
              ]"
              :aria-label="fullDate(key)"
              :aria-pressed="key === day"
              :data-day="key"
              @click="day = key"
            >
              {{ Number(key.slice(8)) }}
            </button>
            <!-- Always six weeks, so nothing moves from month to month -->
            <div
              v-for="n in 42 - leadingBlanks - days.length"
              :key="`trail-${n}`"
              class="min-h-9 pointer-coarse:min-h-11"
            ></div>
          </div>
        </div>
      </div>

      <p
        v-if="history.length"
        class="text-xs text-gray-500 dark:text-gray-400"
        data-test="entry-history"
      >
        <span v-for="line in history" :key="line" class="block">{{ line }}</span>
      </p>
    </form>
    <template #footer>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">
          {{ $t('common.cancel') }}
        </button>
        <button
          type="submit"
          form="entry-date-form"
          class="btn-primary"
          :disabled="time === null && !noTime"
          data-test="save-date"
        >
          {{ $t('common.save') }}
        </button>
      </div>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMediaQuery } from '@vueuse/core'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/vue/24/outline'
import { useTimeLocale } from '@/composables/useTimeLocale'
import { localDateKey, localDay } from '@/utils/localDate'
import BaseModal from './BaseModal.vue'
import TimeButtons from './TimeButtons.vue'
import TimeGrid from './TimeGrid.vue'
import TimeInput from './TimeInput.vue'

const props = defineProps<{
  timestamp: number
  timeUnknown?: boolean
  /** When the entry was written and last changed, where known */
  created?: number
  modified?: number
  /** The app it was imported from */
  importedFrom?: string
}>()
const emit = defineEmits<{ close: []; save: [timestamp: number, timeUnknown: boolean] }>()

const { t, locale } = useI18n()
const clockLocale = useTimeLocale()

const initial = new Date(props.timestamp)
const initialTime = initial.getHours() * 60 + initial.getMinutes()
/** YYYY-MM-DD */
const day = ref(localDateKey(initial))
/** Minutes since midnight, or null while what is typed is no time */
const time = ref<number | null>(initialTime)
const noTime = ref(!!props.timeUnknown)

// Typing would open the keyboard over the dialog, so there the time is tapped
const isTouch = useMediaQuery('(pointer: coarse)')
const picking = ref<'hour' | 'minute' | null>(null)

const today = localDateKey(Date.now())
const year = ref(initial.getFullYear())
/** 0 to 11 */
const month = ref(initial.getMonth())

const thisYear = new Date().getFullYear()
const newestYear = Math.max(thisYear + 1, year.value)
const oldestYear = Math.min(1900, year.value)
const years = Array.from({ length: newestYear - oldestYear + 1 }, (_, i) => newestYear - i)

function showMonth(y: number, m: number) {
  const first = new Date(y, m, 1)
  if (first.getFullYear() > newestYear || first.getFullYear() < oldestYear) return
  year.value = first.getFullYear()
  month.value = first.getMonth()
}

// The calendar follows the day steps
watch(day, (key) => {
  const date = localDay(key)
  showMonth(date.getFullYear(), date.getMonth())
})

function moveDay(by: number) {
  picking.value = null
  const date = localDay(day.value)
  date.setDate(date.getDate() + by)
  if (date.getFullYear() > newestYear || date.getFullYear() < oldestYear) return
  day.value = localDateKey(date)
}

const fullDate = (key: string) =>
  localDay(key).toLocaleDateString(locale.value, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

const monthNames = computed(() =>
  Array.from({ length: 12 }, (_, i) =>
    new Date(2024, i, 1).toLocaleDateString(locale.value, { month: 'long' }),
  ),
)
const weekdays = computed(() =>
  // 1 January 2024 was a Monday
  Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(locale.value, { weekday: 'short' }),
  ),
)
const leadingBlanks = computed(() => (new Date(year.value, month.value, 1).getDay() + 6) % 7)
const days = computed(() =>
  Array.from({ length: new Date(year.value, month.value + 1, 0).getDate() }, (_, i) =>
    localDateKey(new Date(year.value, month.value, i + 1)),
  ),
)

async function toggleTime() {
  picking.value = null
  noTime.value = !noTime.value
  if (noTime.value) return
  // What was typed before may have been no time
  time.value ??= initialTime
  await nextTick()
  timeInput.value?.focus()
}

const history = computed(() => {
  const format = (at: number) =>
    new Date(at).toLocaleString(clockLocale.value, { dateStyle: 'long', timeStyle: 'short' })
  const written = props.created && t('entry.writtenAt', { time: format(props.created) })
  // Finishing a new entry is no change worth a line
  const isLater = !props.created || !props.modified || props.modified - props.created > 60 * 60_000
  const changed = props.modified && isLater && t('entry.modifiedAt', { time: format(props.modified) })
  const imported = props.importedFrom && t('entry.importedFrom', { app: props.importedFrom })
  return [written, changed, imported].filter((line) => !!line) as string[]
})

function save() {
  const minutes = noTime.value ? 12 * 60 : time.value
  if (minutes === null) return
  const sameTime = noTime.value === !!props.timeUnknown && (noTime.value || minutes === initialTime)
  if (day.value === localDateKey(initial) && sameTime) {
    emit('close')
    return
  }
  // Seconds stay, so entries of the same minute keep their order
  const date = localDay(day.value)
  date.setHours(
    Math.floor(minutes / 60),
    minutes % 60,
    initial.getSeconds(),
    initial.getMilliseconds(),
  )
  emit('save', date.getTime(), noTime.value)
}

const timeInput = ref<InstanceType<typeof TimeInput> | null>(null)
onMounted(() => timeInput.value?.focus())
</script>

<style scoped>
@reference "../assets/main.css";

.step-button {
  @apply flex size-9 pointer-coarse:size-11 shrink-0 items-center justify-center rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer;
}

.picker {
  @apply min-w-0 min-h-9 pointer-coarse:min-h-11 px-1 border rounded border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 cursor-pointer;
}
</style>
