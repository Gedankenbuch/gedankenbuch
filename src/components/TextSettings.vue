<template>
  <div class="space-y-5 pt-2" data-test="text-settings">
    <div
      v-for="row in rows"
      :key="row.id"
      class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"
      :class="{ 'max-md:hidden': row.id === 'width' }"
      role="group"
      :aria-labelledby="`text-${row.id}-label`"
    >
      <div>
        <p
          :id="`text-${row.id}-label`"
          class="text-base font-medium text-gray-900 dark:text-gray-100"
        >
          {{ row.label }}
        </p>
        <p class="text-sm text-gray-500 dark:text-gray-400">{{ row.description }}</p>
      </div>
      <div class="flex gap-1 max-sm:w-full">
        <button
          v-for="choice in row.choices"
          :key="choice.id"
          type="button"
          class="max-sm:flex-1 px-3 py-2 min-h-11 text-sm rounded-lg border transition-colors"
          :class="
            row.chosen === choice.id
              ? 'bg-gray-900 text-white border-gray-900 dark:bg-gray-100 dark:text-gray-900 dark:border-gray-100'
              : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700 dark:hover:border-gray-600'
          "
          :style="row.id === 'font' ? { fontFamily: `var(--font-${choice.id})` } : undefined"
          :aria-pressed="row.chosen === choice.id"
          :data-test="`text-${row.id}-${choice.id}`"
          @click="row.choose(choice.id)"
        >
          {{ choice.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/config'
import type { LineWidth, TextSize } from '@/types/textLayout'

const { t } = useI18n()
const config = useConfigStore()

const fonts = [
  { id: 'serif', label: 'Classic' },
  { id: 'ibm-plex', label: 'Plex' },
  { id: 'sans', label: 'Modern' },
  { id: 'ibm-plex-mono', label: 'Mono' },
]

const rows = computed(() => [
  {
    id: 'font',
    label: t('settings.general.font'),
    description: t('settings.general.fontDescription'),
    choices: fonts,
    chosen: config.font,
    choose: (id: string) => config.saveFont(id),
  },
  {
    id: 'size',
    label: t('settings.general.textSize'),
    description: t('settings.general.textSizeDescription'),
    choices: ['small', 'medium', 'large'].map((id) => ({
      id,
      label: t(`settings.general.textSizes.${id}`),
    })),
    chosen: config.textSize,
    choose: (id: string) => config.saveTextLayout({ textSize: id as TextSize }),
  },
  // Hidden on phones, where the screen decides
  {
    id: 'width',
    label: t('settings.general.lineWidth'),
    description: t('settings.general.lineWidthDescription'),
    choices: [
      { id: 'narrow', label: '65' },
      { id: 'medium', label: '80' },
      { id: 'wide', label: '100' },
    ],
    chosen: config.lineWidth,
    choose: (id: string) => config.saveTextLayout({ lineWidth: id as LineWidth }),
  },
])
</script>
