import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import i18n from '@/i18n'
import CoverPickerModal from '../CoverPickerModal.vue'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))

describe('CoverPickerModal', () => {
  beforeEach(() => setActivePinia(createPinia()))

  const mountPicker = (lockedCount: number) =>
    mount(CoverPickerModal, {
      props: { photos: [], lockedCount },
      global: { plugins: [i18n], stubs: { teleport: true } },
    })

  it('explains why pictures of locked entries are missing', () => {
    expect(mountPicker(2).get('[data-test=cover-locked]').text()).toContain('locked')
    expect(mountPicker(0).find('[data-test=cover-locked]').exists()).toBe(false)
  })
})
