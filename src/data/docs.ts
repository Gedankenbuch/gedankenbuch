/** The pages of the documentation by purpose, in reading order. Their texts are in /docs, one file per language. */
export const DOC_GROUPS = {
  usage: [
    'getting-started',
    'writing',
    'collections',
    'finding',
    'security',
    'backup',
    'shortcuts',
  ],
  setup: ['self-hosting', 'sync', 'turn-on-encryption', 'immich', 'couchdb'],
  concepts: ['terms', 'decisions', 'encryption', 'privacy', 'architecture', 'roadmap', 'credits'],
} as const
export type DocGroup = keyof typeof DOC_GROUPS
export type DocPage = (typeof DOC_GROUPS)[DocGroup][number]

export const DOC_PAGES: readonly DocPage[] = Object.values(DOC_GROUPS).flat()

/** Where to start on the overview, depending on what a reader wants. */
export const DOC_STARTS = {
  new: 'getting-started',
  look: 'writing',
  words: 'terms',
  devices: 'sync',
  server: 'self-hosting',
} as const satisfies Record<string, DocPage>

export function isDocPage(page: unknown): page is DocPage {
  return DOC_PAGES.includes(page as DocPage)
}

/** English pages have no language in their address, so links from before there were two still work. */
export const DOCS_ROUTE = '/docs/:language(de)?/:page?'

/** The address of a page or, without one, of the overview */
export function docPath(locale: string, page?: DocPage): string {
  return `/docs${locale === 'de' ? '/de' : ''}${page ? `/${page}` : ''}`
}

/** Sections that the app itself links to. Their ids come from the headings, so each language has its own. */
export const DOC_SECTIONS = {
  pin: {
    page: 'security',
    en: 'if-your-pin-doesnt-work',
    de: 'wenn-deine-pin-nicht-funktioniert',
  },
  passphrase: {
    page: 'turn-on-encryption',
    en: 'passphrase-recovery-key-and-pin',
    de: 'passphrase-wiederherstellungsschlüssel-und-pin',
  },
  import: {
    page: 'backup',
    en: 'import-notes',
    de: 'notizen-importieren',
  },
  sync: {
    page: 'sync',
    en: 'if-it-doesnt-work',
    de: 'wenn-es-nicht-funktioniert',
  },
} as const satisfies Record<string, { page: DocPage; en: string; de: string }>

export function docSection(name: keyof typeof DOC_SECTIONS, locale: string) {
  const section = DOC_SECTIONS[name]
  return { path: docPath(locale, section.page), hash: `#${section[locale === 'de' ? 'de' : 'en']}` }
}
