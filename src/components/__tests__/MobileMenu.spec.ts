import { beforeEach, describe, it, expect, vi } from 'vitest'
import { shallowMount, RouterLinkStub } from '@vue/test-utils'
import { ref } from 'vue'
import MobileMenu from '../MobileMenu.vue'

const push = vi.fn()
const openNewFromImmich = vi.hoisted(() => vi.fn())
const config = vi.hoisted(() => ({
  immichAuth: null as null | { url: string; apiKey: string },
  timelineViewMode: 'list',
  toggleTimelineViewMode: vi.fn(),
}))

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ push }),
}))
vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useDark: () => ref(false),
  useToggle: () => vi.fn(),
}))
vi.mock('../../stores/config', () => ({ useConfigStore: () => config }))
vi.mock('@/composables/useNewFromImmich', () => ({
  useNewFromImmich: () => ({ open: openNewFromImmich }),
}))

const mountMenu = () =>
  shallowMount(MobileMenu, { global: { stubs: { RouterLink: RouterLinkStub } } })

describe('MobileMenu.vue', () => {
  beforeEach(() => {
    config.immichAuth = null
  })

  it('leaves the bar at the bottom in reach', () => {
    expect(mountMenu().classes()).toContain('above-bottom-bar')
  })

  it('links header to product page', () => {
    const link = mountMenu().find('[data-test="about"]')
    expect(link.attributes('href')).toBe('https://www.gedankenbuch.app/')
    // The diary behind it stays open, with what is being written
    expect(link.attributes('target')).toBe('_blank')
  })

  it('shows the logo dark on light and light on dark', () => {
    const logo = mountMenu().find('[data-test="logo"]')
    expect(logo.classes()).toContain('text-black')
    expect(logo.classes()).toContain('dark:text-white')
  })

  it('holds the pages the bar has no room for', () => {
    const wrapper = mountMenu()
    for (const id of ['life', 'gallery', 'map']) {
      expect(wrapper.find(`[data-test="menu-${id}"]`).exists()).toBe(true)
    }
    expect(wrapper.find('[data-test="menu-collections"]').exists()).toBe(false)
  })

  it('offers a new entry from Immich once Immich is connected', async () => {
    const button = '[data-test="menu-new-from-immich"]'
    expect(mountMenu().find(button).exists()).toBe(false)
    config.immichAuth = { url: 'https://photos.example', apiKey: 'k' }
    const wrapper = mountMenu()
    await wrapper.get(button).trigger('click')
    expect(openNewFromImmich).toHaveBeenCalledOnce()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('switches the view and shows the timeline', async () => {
    const wrapper = mountMenu()
    await wrapper.get('[data-test="menu-view"]').trigger('click')
    expect(config.toggleTimelineViewMode).toHaveBeenCalledOnce()
    expect(push).toHaveBeenCalledWith({ name: 'timeline' })
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
