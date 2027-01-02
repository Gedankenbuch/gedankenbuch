<template>
  <div class="space-y-6">
    <SettingChoice
      id="theme"
      v-model="theme"
      :title="$t('settings.look.theme')"
      :options="themes"
    />
    <SettingChoice id="timeline-view" v-model="view" :title="$t('nav.timeline')" :options="views" />
    <LockScreenSettings class="pt-6 border-t border-gray-200 dark:border-gray-800" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useDark } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/config'
import LockScreenSettings from '../LockScreenSettings.vue'
import SettingChoice from './SettingChoice.vue'

const { t } = useI18n()
const config = useConfigStore()
const isDark = useDark()

const themes = computed(() => [
  { id: 'light' as const, label: t('common.light') },
  { id: 'dark' as const, label: t('common.dark') },
])
const theme = computed({
  get: () => (isDark.value ? 'dark' : 'light'),
  set: (value: 'light' | 'dark') => (isDark.value = value === 'dark'),
})

const views = computed(() => [
  { id: 'list' as const, label: t('settings.look.list') },
  { id: 'cards' as const, label: t('settings.look.grid') },
])
const view = computed({
  get: () => config.timelineViewMode,
  set: (value: 'list' | 'cards') => config.saveTimelineViewMode(value),
})
</script>
