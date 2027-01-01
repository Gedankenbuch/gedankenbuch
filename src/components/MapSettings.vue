<!-- Whether the app loads maps and looks up place names at OpenStreetMap. In the settings and the setup. -->
<template>
  <div v-for="option in options" :key="option.id" class="flex items-center justify-between gap-4">
    <div>
      <label
        :for="option.id"
        class="text-base font-medium text-gray-900 dark:text-gray-100 cursor-pointer"
        >{{ option.title }}</label
      >
      <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{{ option.hint }}</p>
    </div>
    <input
      :id="option.id"
      :checked="option.on"
      type="checkbox"
      class="toggle-checkbox shrink-0"
      :data-test="option.id"
      @change="option.save(($event.target as HTMLInputElement).checked)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfigStore } from '@/stores/config'

const { t } = useI18n()
const config = useConfigStore()

const options = computed(() => [
  {
    id: 'maps-allowed',
    title: t('location.maps'),
    hint: t('location.mapsHint'),
    on: config.maps,
    save: config.saveMaps,
  },
  {
    id: 'place-names-allowed',
    title: t('location.placeNames'),
    hint: t('location.placeNamesHint'),
    on: config.placeNames,
    save: config.savePlaceNames,
  },
])
</script>
