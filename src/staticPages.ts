/**
 * The pages that the build writes as HTML, see scripts/static-pages.ts. Not part
 * of the app.
 */
import { createSSRApp, h, type Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { renderToString } from 'vue/server-renderer'
import { DOC_PAGES, DOCS_ROUTE, docPath } from '@/data/docs'
import { docTexts } from '@/data/docTexts'
import { DESCRIPTION, PREVIEW_IMAGES, SITE } from '@/data/site'
import i18n from '@/i18n'
import { useConfigStore } from '@/stores/config'
import DocsView from '@/views/DocsView.vue'

export { SITE }

type Language = 'en' | 'de'
const LANGUAGES: Language[] = ['en', 'de']

/** What the pages without HTML of their own show in link previews */
export const APP_HEAD = {
  path: '/',
  title: 'Gedankenbuch',
  description: DESCRIPTION.en,
  image: PREVIEW_IMAGES.en,
}

async function render(view: Component, route: string, path: string, language: Language) {
  i18n.global.locale.value = language
  useConfigStore().language = language
  const page = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: page },
      { path: route, component: view },
      ...['privacy', 'disclaimer'].map((name) => ({
        path: `/${name}`,
        name,
        component: page,
      })),
    ],
  })
  await router.push(path)
  return renderToString(
    createSSRApp({ render: () => h(view) })
      .use(router)
      .use(i18n),
  )
}

export const pages = LANGUAGES.flatMap((language) =>
  [undefined, ...DOC_PAGES].map((name) => {
    const path = docPath(language, name)
    const { t } = i18n.global
    const { title, intro } = name
      ? docTexts[language][name]
      : {
          title: t('docs.title', {}, { locale: language }),
          intro: t('docs.intro', {}, { locale: language }),
        }
    return {
      view: 'DocsView',
      language,
      path,
      alternates: { en: docPath('en', name), de: docPath('de', name) },
      title: `${title} · Gedankenbuch`,
      description: intro,
      image: PREVIEW_IMAGES[language],
      render: () => render(DocsView, DOCS_ROUTE, path, language),
    }
  }),
)
