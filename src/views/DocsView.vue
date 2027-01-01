<template>
  <div class="docs min-h-screen font-sans text-gray-800 dark:text-gray-200">
    <div class="max-w-6xl mx-auto px-5 pb-16">
      <header class="flex items-center gap-x-4 py-5">
        <a
          :href="productUrl(language)"
          class="inline-flex items-center gap-2 min-h-11 mr-auto brand-text text-2xl"
          data-test="docs-home"
        >
          <img src="/favicon.svg" alt="" class="size-9" />
          <span class="brand-name">Gedankenbuch</span>
        </a>
        <RouterLink
          v-if="hasEntries"
          to="/"
          class="max-sm:hidden inline-flex items-center min-h-11 underline underline-offset-4"
          data-test="docs-diary"
          >{{ $t('docs.openDiary') }}</RouterLink
        >
        <LanguageSwitch />
      </header>

      <div class="layout">
        <nav v-if="page" class="topics" :aria-label="$t('docs.title')">
          <RouterLink :to="docPath(language)" class="topic lg:mb-3" data-test="docs-overview">
            <span class="lg:hidden" aria-hidden="true">←&nbsp;</span>{{ $t('docs.all') }}
          </RouterLink>
          <div v-for="(pages, group) in DOC_GROUPS" :key="group" class="other">
            <p class="group">{{ $t(`docs.groups.${group}.title`) }}</p>
            <RouterLink
              v-for="name in pages"
              :key="name"
              :to="docPath(language, name)"
              class="topic"
              >{{ docs[name].title }}</RouterLink
            >
          </div>
        </nav>

        <article v-if="page" class="min-w-0">
          <h1>{{ docs[page].title }}</h1>
          <details v-if="docs[page].sections.length > 1" class="sections" open>
            <summary>{{ $t('docs.sections') }}</summary>
            <ul>
              <li v-for="section in docs[page].sections" :key="section.id">
                <RouterLink :to="{ hash: `#${section.id}` }">{{ section.title }}</RouterLink>
              </li>
            </ul>
          </details>
          <!-- Our own texts from /docs, turned into HTML by the build -->
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div
            class="text"
            data-test="docs-text"
            @click="followLink"
            v-html="docs[page].html"
          ></div>
          <LibraryList v-if="page === 'credits'" class="mt-6" />
          <nav class="around" :aria-label="$t('docs.all')">
            <RouterLink v-if="previous" :to="docPath(language, previous)" data-test="docs-previous">
              <span>{{ $t('docs.previous') }}</span>
              {{ docs[previous].title }}
            </RouterLink>
            <RouterLink
              v-if="next"
              :to="docPath(language, next)"
              class="next"
              data-test="docs-next"
            >
              <span>{{ $t('docs.next') }}</span>
              {{ docs[next].title }}
            </RouterLink>
          </nav>
        </article>

        <article v-else class="overview">
          <h1>{{ $t('docs.title') }}</h1>
          <p class="mt-4 text-lg text-gray-600 dark:text-gray-400">{{ $t('docs.intro') }}</p>
          <ul class="starts">
            <li v-for="(name, start) in DOC_STARTS" :key="start">
              {{ $t(`docs.starts.${start}`) }}
              <RouterLink :to="docPath(language, name)" :data-test="`docs-start-${start}`">{{
                docs[name].title
              }}</RouterLink>
            </li>
          </ul>
          <section v-for="(pages, group) in DOC_GROUPS" :key="group" class="mt-14">
            <h2 class="group-title">{{ $t(`docs.groups.${group}.title`) }}</h2>
            <p class="mt-1 text-gray-600 dark:text-gray-400">
              {{ $t(`docs.groups.${group}.intro`) }}
            </p>
            <ul class="mt-6 grid gap-x-12 md:grid-cols-2">
              <li v-for="name in pages" :key="name">
                <RouterLink :to="docPath(language, name)" class="entry" :data-test="`docs-${name}`">
                  <h3>{{ docs[name].title }}</h3>
                  <p class="mt-1 text-gray-600 dark:text-gray-400">{{ docs[name].intro }}</p>
                </RouterLink>
              </li>
            </ul>
          </section>
        </article>
      </div>

      <footer class="mt-14 pt-4 border-t border-gray-200 dark:border-gray-700 text-sm">
        <LegalLinks />
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import LanguageSwitch from '@/components/LanguageSwitch.vue'
import LegalLinks from '@/components/LegalLinks.vue'
import LibraryList from '@/components/LibraryList.vue'
import { DOC_GROUPS, DOC_PAGES, DOC_STARTS, docPath, isDocPage } from '@/data/docs'
import { docTexts, translatedDoc } from '@/data/docTexts'
import { productUrl } from '@/data/site'
import { useConfigStore } from '@/stores/config'
import { useEntriesStore } from '@/stores/entries'

const route = useRoute()
const router = useRouter()
const configStore = useConfigStore()
const entriesStore = useEntriesStore()

const language = computed(() => (configStore.language === 'de' ? 'de' : 'en'))
const docs = computed(() => docTexts[language.value])

const page = computed(() => (isDocPage(route.params.page) ? route.params.page : undefined))
const position = computed(() => (page.value ? DOC_PAGES.indexOf(page.value) : -1))
const previous = computed(() => DOC_PAGES[position.value - 1])
const next = computed(() => DOC_PAGES[position.value + 1])

// Each language has an address of its own, so that search engines find both
watch(language, (chosen) => void router.replace(translatedDoc(chosen, page.value, route.hash)))

const hasEntries = ref(false)
onMounted(async () => {
  // On a direct visit the router scrolled before the app was ready to show the page
  if (route.hash) {
    await nextTick()
    document.getElementById(decodeURIComponent(route.hash.slice(1)))?.scrollIntoView()
  }
  hasEntries.value = await entriesStore.checkHasEntries()
})

/** The links in the texts are plain ones: go there without loading the app anew. */
function followLink(e: MouseEvent): void {
  const link = (e.target as HTMLElement).closest('a')
  if (!link || link.target || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  void router.push(link.getAttribute('href')!)
}
</script>

<style scoped>
.docs {
  --line: #d5dae2;
  --tint: #eef1f6;
}
.dark .docs {
  --line: #374151;
  --tint: #1f2937;
}
@media (min-width: 1024px) {
  .layout:has(.topics) {
    display: grid;
    grid-template-columns: 220px minmax(0, 46rem);
    gap: 72px;
  }
  .topics {
    position: sticky;
    top: 24px;
    align-self: start;
    margin-top: 32px;
  }
}
.topics {
  display: flex;
  flex-direction: column;
}
.topic {
  display: flex;
  align-items: center;
  min-height: 40px;
}
@media (max-width: 1023px) {
  .other {
    display: none;
  }
}
.group {
  margin: 20px 0 2px;
  font-size: 0.875rem;
  color: #6b7280;
}
.dark .group {
  color: #9ca3af;
}
.topic:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.topic[aria-current='page'] {
  font-weight: 600;
}

h1,
h2,
h3,
.text :deep(h2) {
  font-family: var(--font-ibm-plex);
  font-weight: 500;
  letter-spacing: -0.015em;
  text-wrap: balance;
}
h1 {
  margin-top: 24px;
  font-size: clamp(2rem, 4vw, 2.75rem);
  line-height: 1.12;
}
.group-title {
  font-size: 1.75rem;
}
h3 {
  font-size: 1.25rem;
}
.starts {
  margin-top: 28px;
  padding: 12px 20px;
  border-radius: 8px;
  background: var(--tint);
}
.starts li {
  padding-block: 8px;
}
.starts a {
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.entry {
  display: block;
  height: 100%;
  padding-block: 20px;
  border-top: 1px solid var(--line);
}
.entry:hover h3 {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.sections {
  margin-top: 24px;
  padding: 12px 18px;
  border-radius: 8px;
  background: var(--tint);
}
.sections summary {
  padding-block: 4px;
  font-weight: 600;
  cursor: pointer;
}
@media (min-width: 640px) {
  .sections ul {
    columns: 2;
    column-gap: 32px;
  }
}
.sections a {
  display: block;
  padding-block: 5px;
  text-decoration: underline;
  text-decoration-color: var(--line);
  text-underline-offset: 4px;
}
@media (pointer: coarse) {
  .sections a {
    padding-block: 10px;
  }
}

.text {
  margin-top: 28px;
  font-size: 1.0625rem;
  line-height: 1.65;
}
.text :deep(p),
.text :deep(ul),
.text :deep(ol),
.text :deep(pre),
.text :deep(.table) {
  margin-block: 16px;
}
.text :deep(h2) {
  margin: 48px 0 12px;
  font-size: 1.625rem;
  line-height: 1.25;
  scroll-margin-top: 16px;
}
.text :deep(h3) {
  margin: 28px 0 -8px;
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.35;
  scroll-margin-top: 16px;
}
.text :deep(a) {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.text :deep(strong) {
  font-weight: 600;
}
.text :deep(ul) {
  padding-left: 22px;
  list-style: disc;
}
.text :deep(ol) {
  padding-left: 26px;
  list-style: decimal;
}
.text :deep(li) {
  margin-block: 7px;
}
.text :deep(blockquote) {
  margin-block: 24px;
  padding: 2px 18px;
  border-radius: 8px;
  background: #fdf1d8;
  color: #4a3410;
}
.dark .text :deep(blockquote) {
  background: #3a2c12;
  color: #f8e6c0;
}
.text :deep(code) {
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--tint);
  font-size: 0.9em;
  overflow-wrap: break-word;
}
.text :deep(pre) {
  padding: 16px 18px;
  overflow-x: auto;
  border-radius: 8px;
  background: var(--tint);
  font-size: 0.9375rem;
  line-height: 1.55;
}
.text :deep(pre code) {
  padding: 0;
  background: none;
}
.text :deep(.table) {
  display: block; /* the class is also one of Tailwind's */
  overflow-x: auto;
}
.text :deep(table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 1rem;
  line-height: 1.5;
}
.text :deep(th),
.text :deep(td) {
  padding: 10px 16px 10px 0;
  border-bottom: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
}
.text :deep(th) {
  font-weight: 600;
}
.text :deep(img) {
  max-width: 100%;
  max-height: 560px;
  width: auto;
  height: auto;
  margin-block: 28px;
  border-radius: 10px;
  box-shadow: 0 0 0 1px var(--line);
}

.around {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 56px;
}
.around a {
  flex: 1 1 220px;
  padding: 14px 18px;
  border: 1px solid var(--line);
  border-radius: 8px;
  font-weight: 600;
}
.around span {
  display: block;
  font-size: 0.875rem;
  font-weight: 400;
}
.around .next {
  text-align: right;
}
.docs :focus-visible {
  outline: 3px solid #e8730c;
  outline-offset: 3px;
}
</style>
