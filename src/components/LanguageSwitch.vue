<!-- Switches between the languages, on pages that are read before there is a diary -->
<template>
  <div class="flex" role="group" :aria-label="$t('help.language')">
    <button
      v-for="(name, code) in LANGUAGES"
      :key="code"
      type="button"
      class="language"
      :lang="code"
      :aria-label="name"
      :aria-pressed="configStore.language === code"
      :data-test="`language-${code}`"
      @click="configStore.saveLanguage(code)"
    >
      {{ code.toUpperCase() }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useConfigStore } from '@/stores/config'

const LANGUAGES = { en: 'English', de: 'Deutsch' }
const configStore = useConfigStore()
</script>

<style scoped>
.language {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 40px;
  min-height: 44px;
  cursor: pointer;
}
.language[aria-pressed='true'] {
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 5px;
  text-decoration-thickness: 2px;
}
</style>
