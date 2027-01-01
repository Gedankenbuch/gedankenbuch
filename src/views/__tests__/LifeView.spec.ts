import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import type { Page } from '@/types/page'
import LifeView from '../LifeView.vue'

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))
const pagesStore = reactive({
  me: undefined as Page | undefined,
  loaded: true,
  unreadableCount: 0,
})
vi.mock('@/stores/pages', () => ({ usePagesStore: () => pagesStore }))
vi.mock('@/stores/lock', () => ({
  useLockStore: () => ({ encryptionEnabled: false, keyring: null }),
}))
vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'life', query: { year: '2014' } }),
  useRouter: () => ({ replace }),
}))
vi.mock('@/components/LifeTimeline.vue', () => ({
  default: { template: '<div data-test="timeline" />' },
}))
vi.mock('@/components/MeSetupModal.vue', () => ({ default: { template: '<div />' } }))

const later = () => new Promise((resolve) => setTimeout(resolve, 10))

describe('LifeView.vue', () => {
  beforeEach(() => {
    replace.mockClear()
    pagesStore.me = undefined
  })

  it('shows the life view while there is no own page', async () => {
    const w = mount(LifeView)
    await later()
    expect(w.find('[data-test="timeline"]').exists()).toBe(true)
    expect(replace).not.toHaveBeenCalled()
  })

  it('goes on to the own page, at the same year, once there is one', async () => {
    mount(LifeView)
    pagesStore.me = { _id: 'pages/1', kind: 'person', title: 'Me', content: '', self: true }
    await flushPromises()
    await later()
    expect(replace).toHaveBeenCalledWith({
      name: 'page',
      params: { id: '1' },
      query: { year: '2014' },
    })
  })
})
