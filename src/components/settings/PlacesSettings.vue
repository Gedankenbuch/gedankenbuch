<template>
  <div class="space-y-6">
    <SavedPlacesSettings />
    <section class="space-y-6 pt-6 border-t border-gray-200 dark:border-gray-800">
      <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">
        {{ $t('settings.places.maps') }}
      </h3>
      <MapSettings />
    </section>
  </div>
</template>

<script setup lang="ts">
import MapSettings from '../MapSettings.vue'
import SavedPlacesSettings from '../SavedPlacesSettings.vue'
</script>
