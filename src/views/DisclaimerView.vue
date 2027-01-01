<template>
  <LegalPage :title="$t('legal.disclaimer')">
    <LegalSections :sections="disclaimer[language]" />
    <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('legal.updated', { date }) }}</p>
  </LegalPage>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import LegalPage from '@/components/LegalPage.vue'
import LegalSections from '@/components/LegalSections.vue'
import { disclaimer, disclaimerDate } from '@/data/disclaimer'
import { useConfigStore } from '@/stores/config'

const configStore = useConfigStore()
const language = computed(() => (configStore.language === 'de' ? 'de' : 'en'))
const date = computed(() =>
  new Date(`${disclaimerDate}T12:00`).toLocaleDateString(language.value, { dateStyle: 'long' }),
)
</script>
