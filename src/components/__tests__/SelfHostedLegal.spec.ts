import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import router from '@/router'
import PrivacyView from '@/views/PrivacyView.vue'
import HelpLinks from '../HelpLinks.vue'
import LegalLinks from '../LegalLinks.vue'

vi.mock('@/selfHost', async (original) => ({
  ...(await original<typeof import('@/selfHost')>()),
  selfHosted: true,
}))

describe('a self-hosted copy', () => {
  const global = { plugins: [router, createTestingPinia({ createSpy: vi.fn })] }

  it('links to none of the pages about who runs gedankenbuch.app', () => {
    const html =
      mount(LegalLinks, { props: { all: true }, global }).html() +
      mount(HelpLinks, { global }).html()
    expect(html).toContain('link-disclaimer')
    expect(html).toContain('help-docs')
    expect(html).not.toMatch(/privacy|imprint|impressum|about/)
  })

  it('leads from its privacy page to the policy of the official app', () => {
    const page = mount(PrivacyView, { global })
    expect(page.find('[data-test=privacy-copy] a').attributes('href')).toBe(
      'https://gedankenbuch.app/privacy',
    )
    expect(page.find('[data-test=responsible]').exists()).toBe(false)
    expect(page.text()).not.toContain('Cloudflare')
  })
})
