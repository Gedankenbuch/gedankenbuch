import { DOC_PAGES, docPath, type DocPage } from './docs'

type Doc = (typeof import('*.md'))['default']
const files = import.meta.glob<Doc>('/docs/*/*.md', { eager: true, import: 'default' })

const textsIn = (language: string) =>
  Object.fromEntries(
    DOC_PAGES.map((name) => [name, files[`/docs/${language}/${name}.md`]]),
  ) as Record<DocPage, Doc>

/** The pages of the documentation, turned into HTML by the build */
export const docTexts = { en: textsIn('en'), de: textsIn('de') }

/** A page and section in another language. The ids of sections come from their headings, so they differ. */
export function translatedDoc(locale: string, page?: DocPage, hash = '') {
  const path = docPath(locale, page)
  if (!page || !hash) return { path, hash: '' }
  const id = decodeURIComponent(hash.slice(1))
  const sections = docTexts[locale === 'de' ? 'de' : 'en'][page].sections
  if (sections.some((section) => section.id === id)) return { path, hash }
  // Both languages have the same sections in the same order
  const position = docTexts[locale === 'de' ? 'en' : 'de'][page].sections.findIndex(
    (section) => section.id === id,
  )
  return { path, hash: position < 0 ? '' : `#${sections[position].id}` }
}
