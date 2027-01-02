import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import LeftDrawer from '../LeftDrawer.vue'
import { useConfigStore } from '@/stores/config'

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  useRouter: () => ({ push: vi.fn(), currentRoute: { value: { name: 'gallery' } } }),
  useRoute: () => ({ name: 'gallery', params: {} }),
}))

const mountDrawer = (collapsed = false) =>
  shallowMount(LeftDrawer, {
    props: { collapsed },
    global: { stubs: { RouterLink: RouterLinkStub } },
  })

describe('LeftDrawer.vue', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('folds calendar and map away and keeps the pages', async () => {
    const wrapper = mountDrawer()
    expect(wrapper.find('[data-test="sidebar-panel"]').exists()).toBe(true)
    await wrapper.get('[data-test="toggle-panel"]').trigger('click')
    expect(wrapper.emitted('update:collapsed')).toEqual([[true]])

    const folded = mountDrawer(true)
    expect(folded.find('[data-test="sidebar-panel"]').exists()).toBe(false)
    expect(folded.find('[data-test="nav-timeline"]').exists()).toBe(true)
  })

  it('marks the page on show', () => {
    const marked = mountDrawer().findAllComponents('[aria-current="page"]')
    expect(marked.map((link) => link.attributes('data-test'))).toEqual(['nav-gallery'])
  })

  it('offers a new entry from Immich once Immich is connected', () => {
    const button = '[data-test="new-from-immich"]'
    expect(mountDrawer().find(button).exists()).toBe(false)
    useConfigStore().immichAuth = { url: 'https://photos.example', apiKey: 'k' }
    expect(mountDrawer().get(button).text()).toBe('Immich')
  })
})
