import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref, type Component } from 'vue'
import footer from '@/data/footer.json'
import { imprintUrl, SITE, SOURCE_URL } from '@/data/site'
import router from '@/router'
import DisclaimerView from '@/views/DisclaimerView.vue'
import DocsView from '@/views/DocsView.vue'
import PrivacyView from '@/views/PrivacyView.vue'
import LegalLinks from '../LegalLinks.vue'

const locale = ref('en')
vi.mock('vue-i18n', () => ({ useI18n: () => ({ locale, t: (key: string) => key }) }))

const global = { plugins: [router, createTestingPinia({ createSpy: vi.fn })] }
const show = (page: Component) => mount(page, { global })

describe('the links at the end of a page', () => {
  afterEach(() => {
    locale.value = 'en'
  })

  const pages = { DocsView, PrivacyView, DisclaimerView }
  const cases = Object.keys(pages).flatMap((name) => [
    [name, 'en'],
    [name, 'de'],
  ]) as [keyof typeof pages, 'en' | 'de'][]
  it.each(cases)('are those of footer.json in %s (%s)', (name, language) => {
    locale.value = language
    const links = show(pages[name]).findAll('footer nav a')
    expect(links.map((link) => new URL(link.attributes('href')!, SITE).href)).toEqual(
      // The app knows its language without the address
      Object.values(footer).map((link) => link[language].replace(/\?lang=..$/, '')),
    )
  })

  it('lead to the same legal notice and source code as the rest of the app', () => {
    expect(footer.source.en).toBe(SOURCE_URL)
    for (const language of ['en', 'de'] as const)
      expect(footer.imprint[language]).toBe(imprintUrl(language))
  })

  it('leave out the page about me and the credits in the settings', () => {
    const html = show(LegalLinks).html()
    expect(html).toContain('link-privacy')
    expect(html).not.toMatch(/link-(about|credits)/)
  })
})
