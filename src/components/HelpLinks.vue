<!-- Quiet links to the public pages, on screens where the diary isn't open yet -->
<template>
  <nav class="flex flex-wrap gap-x-4 text-xs" :aria-label="$t('help.label')">
    <!-- In a tab of its own, so that the diary stays as it is -->
    <a
      :href="productUrl(locale)"
      target="_blank"
      rel="noopener"
      class="inline-flex items-center min-h-11 underline-offset-4 hover:underline"
      data-test="help-product"
      >{{ $t('help.about') }}</a
    >
    <RouterLink
      v-for="(label, name) in LINKS"
      :key="name"
      :to="{ name }"
      class="inline-flex items-center min-h-11 underline-offset-4 hover:underline"
      :data-test="`help-${name}`"
      >{{ $t(label) }}</RouterLink
    >
  </nav>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { productUrl } from '@/data/site'
import { selfHosted } from '@/selfHost'

const { locale } = useI18n()

// The privacy policy is the one of gedankenbuch.app, not of a copy
const LINKS: Record<string, string> = {
  docs: 'legal.docs',
  ...(selfHosted ? {} : { privacy: 'legal.privacy' }),
}
</script>
