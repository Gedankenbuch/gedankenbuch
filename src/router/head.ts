import { watch } from 'vue'
import type { RouteLocationNormalizedLoaded, Router } from 'vue-router'
import { DESCRIPTION, SITE } from '@/data/site'
import { docPath, type DocPage } from '@/data/docs'
import i18n from '@/i18n'
import { selfHosted } from '@/selfHost'

/** Pages that everyone may find by a search. All others show a diary. */
const PUBLIC = ['docs', 'privacy', 'disclaimer']

function setMeta(name: string, content: string | undefined): void {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (content === undefined) return meta?.remove()
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = name
    document.head.append(meta)
  }
  meta.content = content
}

function setLinks(links: { rel: string; hreflang?: string; path: string }[]): void {
  document.head
    .querySelectorAll('link[rel="canonical"], link[rel="alternate"]')
    .forEach((link) => link.remove())
  for (const { rel, hreflang, path } of links) {
    const link = document.createElement('link')
    link.rel = rel
    if (hreflang) link.hreflang = hreflang
    link.href = SITE + path
    document.head.append(link)
  }
}

export async function updateHead(route: RouteLocationNormalizedLoaded): Promise<void> {
  const name = String(route.name)
  const language = i18n.global.locale.value
  const { t } = i18n.global

  let title = 'Gedankenbuch'
  let description = DESCRIPTION[language]
  let translations: { en: string; de: string } | null = null
  if (name === 'docs') {
    const page = (route.params.page || undefined) as DocPage | undefined
    const locale = route.params.language === 'de' ? 'de' : 'en'
    const doc = page && (await import('@/data/docTexts')).docTexts[locale][page]
    title = `${doc ? doc.title : t('docs.title', {}, { locale })} · Gedankenbuch`
    description = doc ? doc.intro : t('docs.intro', {}, { locale })
    translations = { en: docPath('en', page), de: docPath('de', page) }
  } else if (PUBLIC.includes(name)) {
    title = `${t(`legal.${name}`)} · Gedankenbuch`
  }

  document.title = title
  setMeta('description', description)
  // The official address has the same public pages, so a copy that people host
  // themselves stays out of search engines altogether
  const findable = PUBLIC.includes(name) && !selfHosted
  setMeta('robots', findable ? undefined : 'noindex')
  if (!findable) return setLinks([])
  setLinks([
    { rel: 'canonical', path: route.path },
    ...(translations
      ? [
          { rel: 'alternate', hreflang: 'en', path: translations.en },
          { rel: 'alternate', hreflang: 'de', path: translations.de },
          { rel: 'alternate', hreflang: 'x-default', path: translations.en },
        ]
      : []),
  ])
}

/** Keeps title, description and language of the document in step with the page. */
export function trackHead(router: Router): void {
  router.afterEach((to, _from, failure) => {
    if (!failure) void updateHead(to)
  })
  watch(
    i18n.global.locale,
    (language) => {
      document.documentElement.lang = language
      void updateHead(router.currentRoute.value)
    },
    { immediate: true },
  )
}
