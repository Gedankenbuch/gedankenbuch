<script setup lang="ts">
import { useConfigStore } from '@/stores/config'
import { computed } from 'vue'
import { ArrowPathRoundedSquareIcon } from '@heroicons/vue/24/outline'
import {
  LOCK_SEASONS,
  LOCK_STYLES,
  type LockSeasonChoice,
  type LockStyleChoice,
} from '@/lockscreen/types'
import LockBackground from './LockBackground.vue'

const config = useConfigStore()
const styles: LockStyleChoice[] = [...LOCK_STYLES, 'random']
const seasons: LockSeasonChoice[] = ['auto', ...LOCK_SEASONS, 'random']
const previewSeason = computed(() => (config.lockSeason === 'random' ? 'auto' : config.lockSeason))
</script>

<template>
  <div class="space-y-2 pt-2" role="group" aria-labelledby="lock-screen-label">
    <p id="lock-screen-label" class="text-base font-medium text-gray-900 dark:text-gray-100">
      {{ $t('settings.general.lockScreen.title') }}
    </p>
    <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">
      {{ $t('settings.general.lockScreen.description') }}
    </p>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <button
        v-for="s in styles"
        :key="s"
        type="button"
        :data-test="`lock-style-${s}`"
        :aria-pressed="config.lockStyle === s"
        class="p-1.5 text-sm rounded-xl border-2 transition-colors text-gray-900 dark:text-gray-100"
        :class="
          config.lockStyle === s
            ? 'border-gray-900 dark:border-gray-100'
            : 'border-gray-200 hover:border-gray-400 dark:border-gray-700 dark:hover:border-gray-500'
        "
        @click="config.saveLockStyle(s)"
      >
        <span class="relative block h-32 rounded-lg overflow-hidden">
          <span
            v-if="s === 'random'"
            class="random-icon flex h-full items-center justify-center bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400"
          >
            <ArrowPathRoundedSquareIcon />
          </span>
          <LockBackground v-else :variant="s" :season="previewSeason" still />
        </span>
        <span class="block pt-2 pb-1">{{ $t(`settings.general.lockScreen.styles.${s}`) }}</span>
      </button>
    </div>
    <label class="flex items-center justify-between gap-4 pt-2">
      <span class="text-sm text-gray-900 dark:text-gray-100">{{
        $t('settings.general.lockScreen.season')
      }}</span>
      <select
        class="input-field w-auto!"
        data-test="lock-season"
        :value="config.lockSeason"
        @change="
          config.saveLockSeason(($event.target as HTMLSelectElement).value as LockSeasonChoice)
        "
      >
        <option v-for="s in seasons" :key="s" :value="s">
          {{ $t(`settings.general.lockScreen.seasons.${s}`) }}
        </option>
      </select>
    </label>
    <p
      v-if="['hills', 'random'].includes(config.lockStyle)"
      class="text-sm text-gray-500 dark:text-gray-400"
    >
      {{ $t('settings.general.lockScreen.sunHint') }}
    </p>
  </div>
</template>

<style>
/* unlayered, like the rule in main.css that sets the size of all icons */
.random-icon [data-slot='icon'] {
  width: 2rem;
  height: 2rem;
}
</style>
