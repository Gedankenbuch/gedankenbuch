import { describe, it, expect, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import i18n from '@/i18n'
import { useLockStore } from '@/stores/lock'
import type { Entry } from '@/types'
import EntryImage from '../EntryImage.vue'
import PageEntryViews from '../PageEntryViews.vue'
import PictureGallery from '../PictureGallery.vue'

const entry = (id: string, month: number, pictures: string[], more: Partial<Entry> = {}) =>
  ({
    _id: id,
    timestamp: new Date(2025, month, 1, 12).getTime(),
    _attachments: Object.fromEntries(pictures.map((p) => [p, { content_type: 'image/jpeg' }])),
    ...more,
  }) as unknown as Entry

const a = entry('a', 5, ['1.jpg', '2.jpg'], { title: 'Fjord' })
const locked = entry('locked', 5, ['3.jpg', '4.jpg'], { restricted: true, title: 'Secret' })
const b = entry('b', 6, ['5.jpg'])

const global = () => ({
  plugins: [i18n, createTestingPinia({ createSpy: vi.fn, stubActions: false })],
  stubs: { teleport: true },
})
const mountPictures = (entries = [a, locked, b], limit = 20) =>
  shallowMount(PictureGallery, { props: { entries, limit, months: true }, global: global() })

const names = (wrapper: ReturnType<typeof mountPictures>) =>
  wrapper.findAll('[data-test=gallery-picture]').map((p) => p.getComponent(EntryImage).props('image'))

describe('PictureGallery', () => {
  it('shows every picture, and one covered one for a locked entry until it is unlocked', async () => {
    const wrapper = mountPictures()
    expect(names(wrapper)).toEqual(['1.jpg', '2.jpg', '5.jpg'])
    expect(wrapper.findAll('[data-test=gallery-month]')).toHaveLength(2)
    expect(wrapper.html()).not.toContain('Secret')

    await wrapper.get('[data-test=gallery-locked]').trigger('click')
    expect(useLockStore().entriesUnlocked).toBe(true)
    expect(names(wrapper)).toEqual(['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'])
  })

  it('hands on all pictures for the large view, also those without a tile yet', () => {
    const wrapper = mountPictures(undefined, 1)
    expect(names(wrapper)).toEqual(['1.jpg', '2.jpg'])
    const all = wrapper.getComponent(EntryImage).props('allImages')!
    // The large view itself skips those of locked entries
    expect(all.map((i) => i.filename)).toEqual(['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'])
  })
})

describe('PageEntryViews as a gallery', () => {
  const mountViews = (entries: Entry[]) =>
    shallowMount(PageEntryViews, { props: { entries, tag: 'Norway', view: 'gallery' }, global: global() })

  it('leaves out entries without a picture, and those that cannot be decrypted', () => {
    const wrapper = mountViews([a, entry('text', 5, []), entry('sealed', 5, ['x.jpg'], { isEncrypted: true })])
    const pictures = wrapper.getComponent(PictureGallery)
    expect(pictures.props('entries').map((e) => e._id)).toEqual(['a'])
    expect(pictures.props('months')).toBe(false)
  })

  it('says so if there are no pictures', () => {
    const wrapper = mountViews([entry('text', 5, [])])
    expect(wrapper.findComponent(PictureGallery).exists()).toBe(false)
    expect(wrapper.find('[data-test=page-no-pictures]').exists()).toBe(true)
  })
})
