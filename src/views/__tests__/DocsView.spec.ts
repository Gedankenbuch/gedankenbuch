import { mount, RouterLinkStub } from '@vue/test-utils'
import { reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DOC_GROUPS, DOC_PAGES, DOC_SECTIONS, isDocPage } from '@/data/docs'
import LibraryList from '@/components/LibraryList.vue'
import { translatedDoc } from '@/data/docTexts'
import DocsView from '../DocsView.vue'

type Doc = (typeof import('*.md'))['default']
const files = import.meta.glob<Doc>('/docs/*/*.md', { eager: true, import: 'default' })

const route = reactive({ params: {} as { page?: string }, hash: '' })
const push = vi.hoisted(() => vi.fn())
const replace = vi.hoisted(() => vi.fn())
const configStore = reactive({ language: 'en', saveLanguage: vi.fn() })

vi.mock('vue-router', () => ({
  RouterLink: RouterLinkStub,
  useRoute: () => route,
  useRouter: () => ({ push, replace, hasRoute: () => true }),
}))
vi.mock('@/stores/config', () => ({ useConfigStore: () => configStore }))
vi.mock('@/stores/entries', () => ({
  useEntriesStore: () => ({ checkHasEntries: async () => false }),
}))

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')

describe('documentation', () => {
  beforeEach(() => {
    route.params = {}
    configStore.language = 'en'
    push.mockClear()
  })

  it('has every page in both languages, built the same way', () => {
    expect(Object.keys(files)).toHaveLength(DOC_PAGES.length * 2)
    for (const page of DOC_PAGES) {
      const shape = (language: string) =>
        [
          ...parse(files[`/docs/${language}/${page}.md`].html).querySelectorAll(
            'h2, h3, p, li, tr, pre, blockquote, img, a',
          ),
        ].map((el) => el.tagName)
      expect(shape('de'), page).toEqual(shape('en'))
    }
  })

  it('only links to pages and sections that exist', () => {
    for (const [file, { html }] of Object.entries(files)) {
      const language = file.split('/')[2]
      const own = file.split('/')[3].replace('.md', '')
      for (const link of parse(html).querySelectorAll('a')) {
        const href = link.getAttribute('href')!
        if (href.startsWith('https:') || href === '/privacy') continue
        const [, page = own, section] =
          /^(?:\/docs\/(?:de\/)?([\w-]+))?(?:#(.+))?$/.exec(href) ?? []
        if (href.startsWith('/docs')) expect(href.startsWith('/docs/de/')).toBe(language === 'de')
        expect(isDocPage(page), `${href} in ${file}`).toBe(true)
        if (!section) continue
        const ids = files[`/docs/${language}/${page}.md`].sections.map((s) => s.id)
        expect(ids, `${href} in ${file}`).toContain(decodeURIComponent(section))
      }
    }
  })

  it('has the sections that the app links to', () => {
    for (const section of Object.values(DOC_SECTIONS)) {
      for (const language of ['en', 'de'] as const) {
        const ids = files[`/docs/${language}/${section.page}.md`].sections.map((s) => s.id)
        expect(ids).toContain(section[language])
      }
    }
  })

  it('lists all pages, in the chosen language', async () => {
    const view = mount(DocsView)
    for (const page of DOC_PAGES) {
      expect(view.get(`[data-test="docs-${page}"]`).text()).toContain(
        files[`/docs/en/${page}.md`].title,
      )
    }
    configStore.language = 'de'
    await view.vm.$nextTick()
    expect(view.text()).toContain('Geräte synchronisieren')
    expect(replace).toHaveBeenCalledWith({ path: '/docs/de', hash: '' })
  })

  it('finds the same section in the other language', () => {
    const { page, en, de } = DOC_SECTIONS.passphrase
    const german = { path: `/docs/de/${page}`, hash: `#${de}` }
    expect(translatedDoc('de', page, `#${en}`)).toEqual(german)
    expect(translatedDoc('de', page, `#${encodeURIComponent(de)}`).hash).toBe(
      `#${encodeURIComponent(de)}`,
    )
    expect(translatedDoc('en', page, `#${de}`)).toEqual({ path: `/docs/${page}`, hash: `#${en}` })
    expect(translatedDoc('en', page, '#gone').hash).toBe('')
  })

  it('starts with where to begin and sorts the pages by purpose', () => {
    const view = mount(DocsView)
    expect(view.get('[data-test="docs-start-server"]').text()).toBe('Host it yourself')
    const groups = view
      .findAll('section')
      .map((group) => group.findAll('.entry').map((e) => e.attributes('data-test')))
    expect(groups).toEqual(
      Object.values(DOC_GROUPS).map((pages) => pages.map((page) => `docs-${page}`)),
    )
  })

  it('shows a page with its neighbours', () => {
    route.params = { page: 'getting-started' }
    const view = mount(DocsView)
    expect(view.get('h1').text()).toBe('Getting started')
    expect(view.find('[data-test="docs-previous"]').exists()).toBe(false)
    expect(view.get('[data-test="docs-next"]').text()).toContain('Writing entries')
  })

  it('lists the libraries below the credits, and only there', () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([])))
    route.params = { page: 'credits' }
    expect(mount(DocsView).findComponent(LibraryList).exists()).toBe(true)
    route.params = { page: 'roadmap' }
    expect(mount(DocsView).findComponent(LibraryList).exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('follows links in the text without a reload', async () => {
    route.params = { page: 'getting-started' }
    const view = mount(DocsView)
    await view.get('[data-test="docs-text"] a[href="/docs/security"]').trigger('click')
    expect(push).toHaveBeenCalledWith('/docs/security')
    await view
      .get('[data-test="docs-text"] a[href="/docs/security"]')
      .trigger('click', { ctrlKey: true })
    expect(push).toHaveBeenCalledTimes(1)
  })
})
