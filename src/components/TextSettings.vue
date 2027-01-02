<template>
  <div class="space-y-6" data-test="text-settings">
    <SettingChoice
      id="font"
      v-model="font"
      :title="$t('settings.general.font')"
      :hint="$t('settings.general.fontDescription')"
      :options="fonts"
    />
    <SettingChoice
      id="text-size"
      v-model="textSize"
      :title="$t('settings.general.textSize')"
      :hint="$t('settings.general.textSizeDescription')"
      :options="textSizes"
    />
    <!-- On phones the screen decides -->
    <div class="max-md:hidden">
      <SettingChoice
        id="line-width"
        v-model="lineWidth"
        :title="$t('settings.general.lineWidth')"
        :hint="$t('settings.general.lineWidthDescription')"
        :options="lineWidths"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/config'
import type { LineWidth, TextSize } from '@/types/textLayout'
import SettingChoice from './settings/SettingChoice.vue'

const { t } = useI18n()
const config = useConfigStore()

const fonts = [
  { id: 'serif', label: 'Classic' },
  { id: 'ibm-plex', label: 'Plex' },
  { id: 'sans', label: 'Modern' },
  { id: 'ibm-plex-mono', label: 'Mono' },
].map((font) => ({ ...font, style: { fontFamily: `var(--font-${font.id})` } }))
const font = computed({
  get: () => config.font,
  set: (value: string) => config.saveFont(value),
})

const textSizes = computed(() =>
  (['small', 'medium', 'large'] as const).map((id) => ({
    id,
    label: t(`settings.general.textSizes.${id}`),
  })),
)
const textSize = computed({
  get: () => config.textSize,
  set: (value: TextSize) => config.saveTextLayout({ textSize: value }),
})

const lineWidths: { id: LineWidth; label: string }[] = [
  { id: 'narrow', label: '65' },
  { id: 'medium', label: '80' },
  { id: 'wide', label: '100' },
]
const lineWidth = computed({
  get: () => config.lineWidth,
  set: (value: LineWidth) => config.saveTextLayout({ lineWidth: value }),
})
</script>
