import { describe, it, expect, vi } from 'vitest'
import { shallowMount, RouterLinkStub } from '@vue/test-utils'
import { ref } from 'vue'
import MobileMenu from '../MobileMenu.vue'
import { useLockStore } from '../../stores/lock'

const push = vi.fn()

const mockLockStore = {
  lock: vi.fn(),
  hasPin: true,
  locked: false,
  setShowOnThisDay: vi.fn(),
}

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push,
  }),
}))

vi.mock('@vueuse/core', () => ({
  useDark: () => ref(false),
  useToggle: () => vi.fn(),
  useEventListener: vi.fn(),
}))

vi.mock('../../stores/config', () => ({
  useConfigStore: () => ({
    remoteUrl: '',
    remoteUsername: '',
    remotePassword: '',
    syncStatus: 'disabled',
    syncEnabled: false,
    enableSync: vi.fn(),
    disableSync: vi.fn(),
  }),
}))

vi.mock('../../stores/lock', () => ({
  useLockStore: vi.fn(() => mockLockStore),
}))

vi.mock('../../stores/entries', () => ({
  useEntriesStore: () => ({
    toggleSearch: vi.fn(),
    isFiltered: false,
  }),
}))

describe('MobileMenu.vue', () => {
  it('covers the bottom navigation (z-100)', () => {
    const wrapper = shallowMount(MobileMenu, {
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
    expect(wrapper.classes()).toContain('z-[150]')
  })

  it('links header to product page', () => {
    const wrapper = shallowMount(MobileMenu, {
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
    const link = wrapper.find('[data-test="about"]')
    expect(link.attributes('href')).toBe('https://www.gedankenbuch.app/')
    // The diary behind it stays open, with what is being written
    expect(link.attributes('target')).toBe('_blank')
  })

  it('shows the logo dark on light and light on dark', () => {
    const wrapper = shallowMount(MobileMenu, {
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
    const logo = wrapper.find('[data-test="logo"]')
    expect(logo.classes()).toContain('text-black')
    expect(logo.classes()).toContain('dark:text-white')
  })

  it('triggers "On This Day" and closes menu', async () => {
    const wrapper = shallowMount(MobileMenu, {
      global: { stubs: { RouterLink: RouterLinkStub } },
    })
    const lockStore = useLockStore()
    const button = wrapper.find('button[aria-label="On This Day"]')
    expect(button.exists()).toBe(true)

    await button.trigger('click')
    expect(lockStore.setShowOnThisDay).toHaveBeenCalledWith(true)
    expect(wrapper.emitted('close')).toBeTruthy()
  })
})
