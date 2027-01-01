<!--
  The links of footer.json, which the product page has too. `all` is for the
  footer. The settings leave out the page about me, which could seem to mean the
  reader, and the credits, which have a button there. Self-hosted copies leave
  out the pages about who runs gedankenbuch.app.
-->
<template>
  <nav class="flex flex-wrap gap-x-6" :aria-label="$t('legal.label')">
    <component
      :is="link.to ? RouterLink : 'a'"
      v-for="link in links"
      :key="link.name"
      v-bind="link.to ? { to: link.to } : { href: link.href }"
      class="inline-flex items-center min-h-11 underline underline-offset-4"
      :data-test="`link-${link.name}`"
      ><GitHubLogo v-if="link.name === 'source'" class="size-5 mr-2" />{{
        $t(`legal.${link.name}`)
      }}</component
    >
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import footer from '@/data/footer.json'
import { SITE, SOURCE_URL } from '@/data/site'
import { selfHosted } from '@/selfHost'
import GitHubLogo from './GitHubLogo.vue'

const props = defineProps<{ all?: boolean }>()

const { locale } = useI18n()
const hidden = [
  ...(props.all ? [] : ['about', 'credits']),
  ...(selfHosted ? ['privacy', 'about', 'imprint'] : []),
]
const links = computed(() =>
  Object.entries(footer)
    .filter(([name]) => !hidden.includes(name))
    .map(([name, link]) => {
      const url = link[locale.value === 'de' ? 'de' : 'en']
      const { origin, pathname } = new URL(url)
      // Pages of the app open here, in the language chosen in it
      if (origin === SITE) return { name, to: pathname }
      return { name, href: name === 'source' ? SOURCE_URL : url }
    }),
)
</script>
