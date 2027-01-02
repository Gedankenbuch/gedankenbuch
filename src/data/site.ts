/** Where the app is. Self-hosted copies have other addresses, but the same documentation. */
export const SITE = 'https://gedankenbuch.app'

/** The product page and the legal notice are a site of their own. */
const PRODUCT_SITE = 'https://www.gedankenbuch.app'

/**
 * Where the source code of the app is. If you publish a changed version, put
 * the address of yours here: the license asks you to offer the code.
 */
export const SOURCE_URL = 'https://github.com/Gedankenbuch/gedankenbuch'

export type SiteLanguage = 'en' | 'de'

export const productUrl = (language: string): string =>
  PRODUCT_SITE + (language === 'de' ? '/de' : '/')

export const imprintUrl = (language: string): string =>
  PRODUCT_SITE + (language === 'de' ? '/impressum' : '/imprint')

/** The policy of the official app, for self-hosted copies, which don't show it */
export const PRIVACY_URL = `${SITE}/privacy`

/** The pictures of link previews, which are files of the product page */
export const PREVIEW_IMAGES: Record<SiteLanguage, string> = {
  en: `${PRODUCT_SITE}/preview-en.jpg`,
  de: `${PRODUCT_SITE}/preview-de.jpg`,
}

/** What search engines and link previews show about the app */
export const DESCRIPTION: Record<SiteLanguage, string> = {
  en: 'A diary for your computer and your phone. It stays on your own devices and works offline, with photos, a calendar and search. No account, no ads, no AI.',
  de: 'Ein digitales Tagebuch für Computer und Handy. Es bleibt auf deinen eigenen Geräten und funktioniert offline, mit Fotos, Kalender und Suche. Ohne Konto, Werbung und KI.',
}
