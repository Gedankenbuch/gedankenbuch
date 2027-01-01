<!-- The frame of the privacy policy and the disclaimer. They are open to everyone, without a diary. -->
<template>
  <div class="min-h-screen font-sans text-gray-800 dark:text-gray-200">
    <div class="max-w-2xl mx-auto px-5 pb-16">
      <header class="flex items-center justify-between py-5">
        <a
          :href="productUrl(locale)"
          class="inline-flex items-center gap-2 min-h-11 brand-text text-2xl"
          data-test="legal-home"
        >
          <AppLogo class="size-9 text-black dark:text-white" />
          <span class="brand-name">Gedankenbuch</span>
        </a>
        <LanguageSwitch />
      </header>
      <main class="leading-relaxed">
        <h1 class="mt-10 mb-8 text-4xl tracking-tight text-gray-900 dark:text-white">{{ title }}</h1>
        <slot />
      </main>
      <footer class="mt-14 pt-4 border-t border-gray-200 dark:border-gray-700 text-sm">
        <LegalLinks credits />
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { productUrl } from '@/data/site'
import AppLogo from './AppLogo.vue'
import LanguageSwitch from './LanguageSwitch.vue'
import LegalLinks from './LegalLinks.vue'

const { locale } = useI18n()

defineProps<{ title: string }>()
</script>
