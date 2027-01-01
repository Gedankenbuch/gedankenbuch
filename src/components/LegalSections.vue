<!-- The sections of a legal text. Links to a path of the app open here, others in a new tab. -->
<template>
  <section v-for="section in sections" :key="section.title" class="mb-10">
    <h2 class="mb-3 text-xl text-gray-900 dark:text-white">{{ section.title }}</h2>
    <p v-for="text in section.text" :key="text" class="mb-3">{{ text }}</p>
    <div v-if="section.links" class="flex flex-wrap gap-x-6">
      <template v-for="link in section.links" :key="link.url">
        <RouterLink v-if="link.url.startsWith('/')" :to="link.url" :class="LINK">{{
          link.text
        }}</RouterLink>
        <a v-else :href="link.url" target="_blank" rel="noopener noreferrer" :class="LINK">{{
          link.text
        }}</a>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { LegalSection } from '@/data/privacyPolicy'

defineProps<{ sections: LegalSection[] }>()

const LINK = 'inline-flex items-center min-h-11 underline underline-offset-4'
</script>
