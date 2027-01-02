/**
 * The pages that the build writes as HTML, see scripts/static-pages.ts. Not part
 * of the app.
 */
import { createSSRApp, h, type Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { renderToString } from 'vue/server-renderer'
import { DOC_PAGES, DOCS_ROUTE, docPath } from '@/data/docs'
import { docTexts } from '@/data/docTexts'
import { DESCRIPTION, imprintUrl, PREVIEW_IMAGES, productUrl, SITE, SOURCE_URL } from '@/data/site'
import i18n from '@/i18n'
import { useConfigStore } from '@/stores/config'
import DocsView from '@/views/DocsView.vue'

export { SITE }

type Language = 'en' | 'de'
const LANGUAGES: Language[] = ['en', 'de']

/** What the pages without HTML of their own show in link previews */
export const APP_HEAD = {
  path: '/',
  title: 'Gedankenbuch: a private diary in your browser',
  description: DESCRIPTION.en,
  image: PREVIEW_IMAGES.en,
}

/**
 * What the start page says without JavaScript. Many crawlers and AI assistants
 * read only this, so it answers what people ask about the app.
 */
export const APP_NOSCRIPT = `
    <h1>Gedankenbuch</h1>
    <p>${DESCRIPTION.en} The diary needs JavaScript, because it runs entirely in your browser.</p>
    <ul>
      <li>It is free and open source under the AGPL: <a href="${SOURCE_URL}">source code on GitHub</a></li>
      <li>Your browser stores your entries on your device. Sync is optional, through your own server and end-to-end encrypted: <a href="${docPath('en', 'encryption')}">what encryption protects</a></li>
      <li>You can export everything as Markdown files or as an e-book: <a href="${docPath('en', 'backup')}">backup and export</a></li>
      <li><a href="${productUrl('en')}">About the app</a>, <a href="${docPath('en')}">documentation</a>, <a href="/privacy">privacy policy</a>, <a href="${imprintUrl('en')}">legal notice</a></li>
    </ul>
    <div lang="de">
      <p>${DESCRIPTION.de} Das Tagebuch braucht JavaScript, denn es läuft vollständig in deinem Browser.</p>
      <ul>
        <li>Es ist kostenlos und Open Source unter der AGPL: <a href="${SOURCE_URL}">Quellcode auf GitHub</a></li>
        <li>Dein Browser speichert deine Einträge auf deinem Gerät. Der Sync ist freiwillig, läuft über deinen eigenen Server und ist Ende-zu-Ende-verschlüsselt: <a href="${docPath('de', 'encryption')}">was die Verschlüsselung schützt</a></li>
        <li>Du kannst alles als Markdown-Dateien oder als E-Book exportieren: <a href="${docPath('de', 'backup')}">Backup und Export</a></li>
        <li><a href="${productUrl('de')}">Über die App</a>, <a href="${docPath('de')}">Dokumentation</a>, <a href="/privacy?lang=de">Datenschutz</a>, <a href="${imprintUrl('de')}">Impressum</a></li>
      </ul>
    </div>
  `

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
