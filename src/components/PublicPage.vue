<!--
  The frame of the documentation, the privacy policy and the disclaimer. They are
  open to everyone, without a diary. Width, colors and footer are those of the
  product page, so nothing moves on the way from one to the other.
-->
<template>
  <div class="public min-h-screen flex flex-col font-sans">
    <header class="wrap flex items-center gap-x-4 pt-5">
      <a
        :href="productUrl(locale)"
        class="inline-flex items-center gap-2 min-h-11 mr-auto"
        data-test="public-home"
      >
        <AppLogo tight class="size-9" />
        <span class="brand-text brand-name text-2xl sm:text-3xl">Gedankenbuch</span>
      </a>
      <slot name="header" />
      <LanguageSwitch />
    </header>
    <div class="wrap grow pb-20"><slot /></div>
    <PublicFooter />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { productUrl } from '@/data/site'
import AppLogo from './AppLogo.vue'
import LanguageSwitch from './LanguageSwitch.vue'
import PublicFooter from './PublicFooter.vue'

const { locale } = useI18n()
</script>

<style scoped>
.public {
  --page: #ffffff;
  --tint: #e6ebf3;
  --ink: #14233a;
  --soft: #46546b;
  --line: #c3ccda;
  background: var(--page);
  color: var(--ink);
}
.dark .public {
  --page: #0f1826;
  --tint: #16233a;
  --ink: #eef2f8;
  --soft: #b3bfd1;
  --line: #34435c;
}
.wrap {
  width: 100%;
  max-width: 1200px;
  margin-inline: auto;
  padding-inline: 20px;
}
</style>
