<template>
  <div class="space-y-6">
    <SettingChoice
      id="language"
      v-model="language"
      :title="$t('settings.general.language')"
      :options="languages"
    />
    <SettingChoice
      id="time-format"
      v-model="timeFormat"
      :title="$t('settings.general.timeFormat')"
      :hint="$t('settings.general.timeFormatDescription')"
      :options="timeFormats"
    />
    <SettingRow
      :title="$t('settings.general.homeTimeZone')"
      :hint="$t('settings.general.homeTimeZoneDescription')"
      label-for="home-time-zone"
      wrap
    >
      <select
        id="home-time-zone"
        v-model="timeZone"
        class="input-field w-auto! max-w-full"
        data-test="home-time-zone"
      >
        <option v-for="zone in timeZones" :key="zone" :value="zone">
          {{ zone.replace(/_/g, ' ') }}
        </option>
      </select>
    </SettingRow>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/config'
import { deviceTimeZone, homeTimeZone } from '@/utils/entryTime'
import type { TimeFormat } from '@/utils/timeFormat'
import SettingChoice from './SettingChoice.vue'
import SettingRow from './SettingRow.vue'

const { t } = useI18n()
const config = useConfigStore()

const languages = [
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
]
const language = computed({
  get: () => config.language,
  set: (value: string) => config.saveLanguage(value),
})

const timeFormats = computed(() =>
  (['auto', '24h', '12h'] as TimeFormat[]).map((id) => ({
    id,
    label: t(`settings.general.timeFormats.${id}`),
  })),
)
const timeFormat = computed({
  get: () => config.timeFormat,
  set: (value: TimeFormat) => config.saveTimeFormat(value),
})

const timeZone = computed({
  get: () => homeTimeZone.value || deviceTimeZone(),
  set: (value: string) => config.saveHomeTimeZone(value),
})
// Browsers list only one name of each zone, and not always the one in use
const timeZones = computed(() => {
  // In every current browser, but not in the TypeScript library this app targets
  const { supportedValuesOf } = Intl as unknown as { supportedValuesOf?(key: string): string[] }
  const known = supportedValuesOf?.('timeZone') ?? []
  return [...new Set([...known, deviceTimeZone(), timeZone.value])].sort()
})
</script>
