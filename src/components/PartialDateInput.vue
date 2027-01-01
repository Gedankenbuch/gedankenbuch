<template>
  <fieldset>
    <legend class="block text-sm font-medium mb-1">{{ label }}</legend>
    <div class="flex gap-2">
      <select
        v-model="day"
        class="input-field !w-20"
        :aria-label="$t('pages.day')"
        data-test="date-day"
      >
        <option :value="undefined">{{ $t('pages.day') }}</option>
        <option v-for="d in 31" :key="d" :value="d">{{ d }}</option>
      </select>
      <select
        v-model="month"
        class="input-field !w-auto min-w-0"
        :aria-label="$t('pages.month')"
        data-test="date-month"
      >
        <option :value="undefined">{{ $t('pages.month') }}</option>
        <option v-for="(name, i) in months" :key="i" :value="i + 1">{{ name }}</option>
      </select>
      <input
        v-model="yearText"
        type="text"
        inputmode="numeric"
        maxlength="4"
        class="input-field !w-20"
        :placeholder="$t('pages.year')"
        :aria-label="$t('pages.year')"
        data-test="date-year"
      />
    </div>
    <p
      v-if="isInvalid || hint"
      class="mt-1 text-xs"
      :class="isInvalid ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'"
    >
      {{ isInvalid ? $t('pages.dateInvalid') : hint }}
    </p>
  </fieldset>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  isValidPartialDate,
  parsePartialDate,
  toPartialDateText,
  type PartialDate,
} from '@/utils/partialDate'

defineProps<{ label: string; hint?: string }>()
/** The date as text (see utils/partialDate.ts), or null while it isn't valid. */
const model = defineModel<string | null>({ required: true })

const { locale } = useI18n()

const initial = parsePartialDate(model.value ?? undefined) ?? {}
const parts = ref<PartialDate>({ ...initial })
const yearInput = ref(initial.year === undefined ? '' : String(initial.year))

const isEmpty = computed(
  () => parts.value.day === undefined && parts.value.month === undefined && !yearInput.value.trim(),
)
const isInvalid = computed(() => !isEmpty.value && !isValidPartialDate(parts.value))

function change(part: Partial<PartialDate>): void {
  parts.value = { ...parts.value, ...part }
  if (isEmpty.value) model.value = ''
  else model.value = isInvalid.value ? null : toPartialDateText(parts.value)
}

// Set from outside, as by a button that fills it in
watch(model, (text) => {
  if (text === null || text === (isEmpty.value ? '' : toPartialDateText(parts.value))) return
  parts.value = parsePartialDate(text) ?? {}
  yearInput.value = parts.value.year === undefined ? '' : String(parts.value.year)
})

const day = computed({ get: () => parts.value.day, set: (v) => change({ day: v }) })
const month = computed({ get: () => parts.value.month, set: (v) => change({ month: v }) })
const yearText = computed({
  get: () => yearInput.value,
  set: (v) => {
    yearInput.value = v
    // NaN for anything that isn't a number, which makes the date invalid
    change({ year: v.trim() ? Number(v) : undefined })
  },
})

const months = computed(() =>
  Array.from({ length: 12 }, (_, i) =>
    new Date(2000, i, 1).toLocaleDateString(locale.value, { month: 'long' }),
  ),
)
</script>
