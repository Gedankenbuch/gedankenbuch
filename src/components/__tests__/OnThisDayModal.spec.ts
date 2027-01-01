import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

// Variables prefixed with 'mock' are accessible in vi.mock
const mockGetOnThisDayEntries = vi.fn().mockResolvedValue([])

vi.mock('@/stores/entries', () => ({
  useEntriesStore: vi.fn(() => ({
    getOnThisDayEntries: mockGetOnThisDayEntries,
    entries: [],
    filterTags: [],
    loading: false,
  })),
}))

vi.mock('@/router', () => ({
  default: {
    push: vi.fn(),
    beforeEach: vi.fn(),
  },
}))

vi.mock('vue-router', () => ({
  useRouter: vi.fn(() => ({
    push: vi.fn(),
  })),
  useRoute: vi.fn(() => ({
    hash: '',
  })),
}))

vi.mock('@/utils/entryDomId', () => ({
  entryDomId: vi.fn((id) => `entry-${id}`),
}))

vi.mock('@vueuse/core', () => ({
  useEventListener: vi.fn(),
}))

vi.mock('@heroicons/vue/24/outline', () => ({
  XMarkIcon: { render: () => {} },
}))

// Import component AFTER mocks
import OnThisDayModal from '../OnThisDayModal.vue'

describe('OnThisDayModal.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('loads entries immediately when mounted with modelValue true', async () => {
    mount(OnThisDayModal, {
      props: {
        modelValue: true,
      },
      global: {
        stubs: {
          Teleport: true,
          Transition: true,
        },
      },
    })

    expect(mockGetOnThisDayEntries).toHaveBeenCalled()
  })

  it('loads entries when modelValue changes to true', async () => {
    const wrapper = mount(OnThisDayModal, {
      props: {
        modelValue: false,
      },
      global: {
        stubs: {
          Teleport: true,
          Transition: true,
        },
      },
    })

    expect(mockGetOnThisDayEntries).not.toHaveBeenCalled()

    await wrapper.setProps({ modelValue: true })
    
    expect(mockGetOnThisDayEntries).toHaveBeenCalled()
  })
})
