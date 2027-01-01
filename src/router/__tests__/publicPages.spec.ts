import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import router from '@/router'
import HelpLinks from '@/components/HelpLinks.vue'
import LegalLinks from '@/components/LegalLinks.vue'
import { disclaimer } from '@/data/disclaimer'
import { privacyPolicy } from '@/data/privacyPolicy'

setActivePinia(createPinia())

const linksOf = (page: ReturnType<typeof mount>) =>
  page.findAll('a').map((link) => link.attributes('href')!)

/** Those of the app itself. The product page and the legal notice are another site. */
const targets = new Set(
  [
    ...linksOf(mount(LegalLinks, { props: { credits: true }, global: { plugins: [router] } })),
    ...linksOf(mount(HelpLinks, { global: { plugins: [router] } })),
    ...[privacyPolicy, disclaimer]
      .flatMap((texts) => [...texts.en, ...texts.de])
      .flatMap((section) => section.links ?? [])
      .map((link) => link.url),
  ].filter((url) => url.startsWith('/')),
)

describe('the pages that public pages link to', () => {
  it('include the credits', () => {
    expect(targets).toContain('/docs/credits')
  })

  it('keeps the old address of the credits working', async () => {
    // The router has already started for the links above
    await router.isReady()
    await router.push('/credits')
    expect(router.currentRoute.value.path).toBe('/docs/credits')
  })

  it.each([...targets])('%s opens while the diary is locked, and before the first start', (url) => {
    expect(router.resolve(url).meta).toMatchObject({ standalone: true, showWhenLocked: true })
  })
})
