<template>
  <LegalPage :title="$t('legal.privacy')">
    <!-- Who runs a copy is responsible for it. The documentation leads here too. -->
    <div v-if="selfHosted" data-test="privacy-copy">
      <p class="mb-4">{{ $t('legal.copyText') }}</p>
      <p>{{ $t('legal.copyConnections') }}</p>
      <a
        :href="PRIVACY_URL"
        target="_blank"
        rel="noopener"
        class="inline-flex items-center min-h-11 underline underline-offset-4"
        >{{ $t('legal.copyLink') }}</a
      >
    </div>
    <template v-else>
      <LegalSections :sections="sections" />
      <section class="mb-10">
        <h2 class="mb-3 text-xl text-gray-900 dark:text-white">{{ $t('legal.responsible') }}</h2>
        <p>{{ $t('legal.responsibleText') }}</p>
        <a
          :href="imprintUrl(language)"
          class="inline-flex items-center min-h-11 underline underline-offset-4"
          data-test="responsible"
          >{{ $t('legal.imprint') }}</a
        >
      </section>
      <p class="text-sm text-gray-600 dark:text-gray-400">{{ $t('legal.updated', { date }) }}</p>
    </template>
  </LegalPage>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import LegalPage from '@/components/LegalPage.vue'
import LegalSections from '@/components/LegalSections.vue'
import { policyDate, privacyPolicy } from '@/data/privacyPolicy'
import { PRIVACY_URL, imprintUrl } from '@/data/site'
import { selfHosted } from '@/selfHost'
import { useConfigStore } from '@/stores/config'

const configStore = useConfigStore()
const language = computed(() => (configStore.language === 'de' ? 'de' : 'en'))
const sections = computed(() => privacyPolicy[language.value])
const date = computed(() =>
  new Date(`${policyDate}T12:00`).toLocaleDateString(language.value, { dateStyle: 'long' }),
)
</script>
