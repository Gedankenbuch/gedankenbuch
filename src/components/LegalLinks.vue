<!--
  Links to the documentation, the privacy policy, the disclaimer and the imprint, and to the credits if wanted.
  Self-hosted copies leave out the privacy policy and the imprint: both name who runs gedankenbuch.app.
-->
<template>
  <nav class="flex flex-wrap gap-x-6" :aria-label="$t('legal.label')">
    <component
      :is="name === 'imprint' ? 'a' : RouterLink"
      v-for="name in pages"
      :key="name"
      v-bind="target(name)"
      class="inline-flex items-center min-h-11 underline underline-offset-4"
      :data-test="`link-${name}`"
      >{{ $t(`legal.${name}`) }}</component
    >
  </nav>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { docPath, type DocPage } from '@/data/docs'
import { imprintUrl } from '@/data/site'
import { selfHosted } from '@/selfHost'

const props = defineProps<{ credits?: boolean }>()

const { locale } = useI18n()
/** Those that lead to the documentation, which has an address per language */
const DOC_LINKS: Record<string, { page?: DocPage }> = { docs: {}, credits: { page: 'credits' } }
/** The legal notice is on the site of the product page */
function target(name: string) {
  if (name === 'imprint') return { href: imprintUrl(locale.value) }
  return { to: DOC_LINKS[name] ? docPath(locale.value, DOC_LINKS[name].page) : { name } }
}
const pages = [
  'docs',
  ...(selfHosted ? [] : ['privacy']),
  'disclaimer',
  ...(selfHosted ? [] : ['imprint']),
  ...(props.credits ? ['credits'] : []),
]
</script>
