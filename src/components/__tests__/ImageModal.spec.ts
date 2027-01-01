import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import { useEntriesStore } from '@/stores/entries'
import type { Entry } from '@/types'
import ImageModal from '../ImageModal.vue'

vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRouter: () => ({ push: vi.fn() }),
}))

function mountModal(props: { photoView?: Entry['photoView']; editable?: boolean; names?: string[] }) {
  const { names = ['a.jpg', 'b.jpg'], editable = true, photoView } = props
  const entry = { _id: 'entries/1', timestamp: 0, title: '', photoView } as Entry
  return shallowMount(ImageModal, {
    props: { images: names.map((filename) => ({ entry, filename })), startIndex: 0, editable },
    global: { plugins: [i18n, createTestingPinia({ createSpy: vi.fn })] },
  })
}

describe('ImageModal', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 50,
      width: 400,
      height: 200,
    } as DOMRect)
  })

  it('makes a picture the main one and takes that back', async () => {
    const wrapper = mountModal({})
    const store = useEntriesStore()
    await wrapper.get('[data-test=main-picture]').trigger('click')
    expect(store.setPhotoView).toHaveBeenCalledWith('entries/1', 'a.jpg', { main: true })

    const main = mountModal({ photoView: { main: 'a.jpg' } })
    expect(main.get('[data-test=main-picture]').attributes('aria-pressed')).toBe('true')
    await main.get('[data-test=main-picture]').trigger('click')
    expect(useEntriesStore().setPhotoView).toHaveBeenCalledWith('entries/1', 'a.jpg', {
      main: false,
    })
  })

  it('saves the tapped spot, only while choosing one', async () => {
    const wrapper = mountModal({})
    const store = useEntriesStore()
    const tap = () =>
      wrapper.get('[data-test=image-modal-picture]').trigger('click', { clientX: 200, clientY: 200 })
    await tap()
    expect(store.setPhotoView).not.toHaveBeenCalled()

    await wrapper.get('[data-test=choose-focus]').trigger('click')
    await tap()
    expect(store.setPhotoView).toHaveBeenCalledWith('entries/1', 'a.jpg', {
      focus: { x: 0.25, y: 0.75 },
    })
  })

  it('offers no main picture for a single one, and nothing in the gallery', () => {
    const single = mountModal({ names: ['a.jpg'] })
    expect(single.find('[data-test=main-picture]').exists()).toBe(false)
    expect(single.find('[data-test=choose-focus]').exists()).toBe(true)
    const gallery = mountModal({ editable: false })
    expect(gallery.find('[data-test=main-picture]').exists()).toBe(false)
    expect(gallery.find('[data-test=choose-focus]').exists()).toBe(false)
  })
})
