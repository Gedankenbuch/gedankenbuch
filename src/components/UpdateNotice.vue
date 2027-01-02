<!-- There is a newer version: its number, which opens what is new in it, and the update itself -->
<template>
  <button
    v-if="newVersion && look === 'icon'"
    type="button"
    class="flex flex-col items-center justify-center gap-0.5 w-full rounded-lg px-0.5 py-1 text-center text-[11px] leading-tight bg-green-100/70 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30 text-green-700 dark:text-green-400"
    :aria-label="label"
    :title="label"
    data-test="update-notice"
    @click="openReleaseNotes('new')"
  >
    <ArrowDownTrayIcon class="w-6 h-6 flex-shrink-0" />
    {{ $t('version.new') }}
  </button>
  <div
    v-else-if="newVersion"
    class="flex items-stretch w-full overflow-hidden rounded-lg bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
    data-test="update-notice"
  >
    <button
      v-if="newVersion.ready"
      type="button"
      class="flex flex-1 items-center gap-2 min-h-11 p-2 font-medium whitespace-nowrap hover:bg-green-200 dark:hover:bg-green-900/50"
      data-test="update-now"
      @click="applyUpdate"
    >
      <ArrowDownTrayIcon class="w-6 h-6 flex-shrink-0" />
      {{ $t('version.updateNow') }}
    </button>
    <button
      type="button"
      class="flex items-center gap-2 min-h-11 p-2 whitespace-nowrap hover:bg-green-200 dark:hover:bg-green-900/50"
      :class="!newVersion.ready && 'flex-1 justify-between'"
      :aria-label="label"
      :title="$t('settings.system.whatsNew')"
      data-test="new-version"
      @click="openReleaseNotes('new')"
    >
      <span v-if="!newVersion.ready" class="flex items-center gap-2 font-medium">
        <ArrowDownTrayIcon class="w-6 h-6 flex-shrink-0" />
        {{ $t('version.new') }}
      </span>
      <span class="text-xs tabular-nums underline underline-offset-2">{{
        newVersion.number ?? $t('settings.system.whatsNew')
      }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDownTrayIcon } from '@heroicons/vue/24/outline'
import { applyUpdate } from '@/pwa'
import { newVersion, openReleaseNotes } from '@/release'

withDefaults(defineProps<{ look?: 'row' | 'icon' }>(), { look: 'row' })

const { t } = useI18n()
const label = computed(() =>
  newVersion.value?.number
    ? t('version.newNumber', { version: newVersion.value.number })
    : t('settings.system.newerRelease'),
)
</script>
