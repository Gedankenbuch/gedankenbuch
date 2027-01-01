<!-- The privacy policy and the disclaimer -->
<template>
  <PublicPage>
    <main class="max-w-[46rem] leading-relaxed">
      <h1>{{ title }}</h1>
      <slot />
    </main>
  </PublicPage>
</template>

<script setup lang="ts">
import PublicPage from './PublicPage.vue'

defineProps<{ title: string }>()
</script>

<style scoped>
/* As in the documentation */
h1 {
  margin-block: 40px 32px;
  font-family: var(--font-ibm-plex);
  font-size: clamp(2rem, 4vw, 2.75rem);
  font-weight: 500;
  line-height: 1.12;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
main :deep(h2) {
  font-family: var(--font-ibm-plex);
  font-size: 1.5rem;
  font-weight: 500;
}
</style>
