<!--
  The end of every public page. SiteFooter.vue of the product page looks the
  same: change both.
-->
<template>
  <footer class="foot">
    <div class="inner">
      <p class="flex items-center gap-2">
        <AppLogo tight class="size-6" />
        Gedankenbuch. {{ $t('legal.tagline') }}
      </p>
      <LegalLinks all class="links" />
    </div>
  </footer>
</template>

<script setup lang="ts">
import AppLogo from './AppLogo.vue'
import LegalLinks from './LegalLinks.vue'
</script>

<style scoped>
.foot {
  background: #14233a;
  color: #c3cee0;
  font-size: 0.875rem;
}
.dark .foot {
  background: #0a111c;
}
.inner {
  display: grid;
  gap: 12px;
  max-width: 1200px;
  margin-inline: auto;
  padding: 28px 20px;
  border-top: 1px solid #3a4c69;
}
.links :deep(a:hover) {
  color: #ffffff;
}
/* Two columns on phones, one row on computers */
@media (max-width: 639px) {
  .links {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}
</style>
