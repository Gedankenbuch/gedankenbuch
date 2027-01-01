import { mount, RouterLinkStub } from '@vue/test-utils'
import { reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { privacyPolicy } from '@/data/privacyPolicy'
import { disclaimer } from '@/data/disclaimer'
import DisclaimerView from '../DisclaimerView.vue'
import PrivacyView from '../PrivacyView.vue'

const configStore = reactive({ language: 'en', saveLanguage: vi.fn() })

vi.mock('vue-router', () => ({
  RouterLink: RouterLinkStub,
}))
vi.mock('@/stores/config', () => ({ useConfigStore: () => configStore }))

describe('legal pages', () => {
  beforeEach(() => {
    configStore.language = 'en'
  })

  it('has the same sections and links in both languages', () => {
    for (const texts of [privacyPolicy, disclaimer]) {
      const shape = (language: 'en' | 'de') =>
        texts[language].map((s) => [s.text.length, s.links?.map((l) => l.url)])
      expect(shape('de')).toEqual(shape('en'))
    }
  })

  it('shows the disclaimer in the chosen language, with links into the documentation', () => {
    configStore.language = 'de'
    const page = mount(DisclaimerView)
    for (const section of disclaimer.de) expect(page.text()).toContain(section.title)
    const targets = page.findAllComponents(RouterLinkStub).map((link) => link.props('to'))
    expect(targets).toContain('/docs/backup')
  })

  it('links to the disclaimer from the other legal pages', () => {
    expect(mount(PrivacyView).find('[data-test="link-disclaimer"]').exists()).toBe(true)
  })

  it('shows the privacy policy in the chosen language', () => {
    configStore.language = 'de'
    const page = mount(PrivacyView)
    for (const section of privacyPolicy.de) expect(page.text()).toContain(section.title)
  })

  it.each([
    ['en', '/imprint'],
    ['de', '/impressum'],
  ])('names who is responsible through the legal notice (%s)', (language, path) => {
    configStore.language = language
    const page = mount(PrivacyView)
    expect(page.find('[data-test="responsible"]').attributes('href')).toBe(
      `https://www.gedankenbuch.app${path}`,
    )
    expect(page.find('[data-test="link-imprint"]').exists()).toBe(true)
  })

  it('links to the credits in the documentation', () => {
    const link = mount(PrivacyView).findAllComponents(RouterLinkStub)
    expect(link.map((l) => l.props('to'))).toContain('/docs/credits')
  })
})
