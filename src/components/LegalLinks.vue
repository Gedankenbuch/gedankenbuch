<!--
  Links to the documentation, the privacy policy, the disclaimer, the imprint and the source code, and to the credits if wanted.
  Self-hosted copies leave out the privacy policy and the imprint: both name who runs gedankenbuch.app.
-->
<template>
  <nav class="flex flex-wrap gap-x-6" :aria-label="$t('legal.label')">
    <component
      :is="ELSEWHERE[name] ? 'a' : RouterLink"
      v-for="name in pages"
      :key="name"
      v-bind="target(name)"
      class="inline-flex items-center min-h-11 underline underline-offset-4"
      :data-test="`link-${name}`"
      ><GitHubLogo v-if="name === 'source'" class="size-5 mr-2" />{{ $t(`legal.${name}`) }}</component
    >
  </nav>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { docPath, type DocPage } from '@/data/docs'
import { imprintUrl, SOURCE_URL } from '@/data/site'
import { selfHosted } from '@/selfHost'
import GitHubLogo from './GitHubLogo.vue'

const props = defineProps<{ credits?: boolean }>()

const { locale } = useI18n()
/** Those that lead to the documentation, which has an address per language */
const DOC_LINKS: Record<string, { page?: DocPage }> = { docs: {}, credits: { page: 'credits' } }
/** The legal notice is on the site of the product page, the source code on GitHub */
const ELSEWHERE: Record<string, (language: string) => string> = {
  imprint: imprintUrl,
  source: () => SOURCE_URL,
}
function target(name: string) {
  if (ELSEWHERE[name]) return { href: ELSEWHERE[name](locale.value) }
  return { to: DOC_LINKS[name] ? docPath(locale.value, DOC_LINKS[name].page) : { name } }
}
const pages = [
  'docs',
  ...(selfHosted ? [] : ['privacy']),
  'disclaimer',
  ...(selfHosted ? [] : ['imprint']),
  'source',
  ...(props.credits ? ['credits'] : []),
]
</script>
