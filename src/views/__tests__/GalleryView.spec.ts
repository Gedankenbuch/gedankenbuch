import { describe, it, expect, vi, beforeEach } from 'vitest'
import { shallowMount, flushPromises } from '@vue/test-utils'
import GalleryView from '../GalleryView.vue'

const scanForImages = vi.fn()

vi.mock('../../stores/entries', () => ({
  useEntriesStore: () => ({ 
    entries: [],
    entryIndex: Array.from({ length: 100 }), // Mock a large index so we can test pagination
    scanForImages 
  }),
}))

vi.mock('../../stores/lock', () => ({
  useLockStore: () => ({ entriesUnlocked: false, setEntriesUnlocked: vi.fn() }),
}))

vi.mock('@vueuse/core', () => ({
  useIntersectionObserver: vi.fn(),
}))

describe('GalleryView.vue', () => {
  beforeEach(() => {
    scanForImages.mockReset()
    scanForImages.mockResolvedValue({ entries: [], nextIndex: 0 })
  })

  it('displays message when no images exist', async () => {
    // Return explicit empty and finished
    scanForImages.mockResolvedValue({ entries: [], nextIndex: 0 })
    
    const wrapper = shallowMount(GalleryView, {
      global: {
        stubs: { PictureGallery: false, EntryImage: true, LockOpenIcon: true },
      },
    })
    await flushPromises()
    expect(wrapper.text()).toContain(
      'No pictures yet. Add a photo to an entry, and it appears here.',
    )
  })

  it('renders year separators for images', async () => {
    scanForImages.mockResolvedValue({
      entries: [
        {
          _id: 'entries/2024-0001',
          date: new Date('2024-01-01T12:00').toISOString(),
          timestamp: new Date('2024-01-01T12:00').getTime(),
          _attachments: {
            a: { content_type: 'image/png' },
          },
        },
        {
          _id: 'entries/2023-0001',
          date: new Date('2023-01-01T12:00').toISOString(),
          timestamp: new Date('2023-01-01T12:00').getTime(),
          _attachments: {
            b: { content_type: 'image/png' },
          },
        },
      ],
      nextIndex: 10
    })

    const wrapper = shallowMount(GalleryView, {
      global: {
        stubs: { PictureGallery: false, EntryImage: true, LockOpenIcon: true },
      },
    })
    await flushPromises()
    const years = wrapper.findAll('[data-testid="year-separator"]')
    expect(years).toHaveLength(2)
    expect(years[0].text()).toBe('2024')
    expect(years[1].text()).toBe('2023')
  })

  it('renders month separators for images', async () => {
    scanForImages.mockResolvedValue({
      entries: [
        {
          _id: 'e1',
          timestamp: new Date('2024-01-01T12:00').getTime(),
          _attachments: { a: { content_type: 'image/png' } },
        },
        {
          _id: 'e2',
          timestamp: new Date('2024-02-01T12:00').getTime(),
          _attachments: { b: { content_type: 'image/png' } },
        },
      ],
      nextIndex: 2,
    })

    const wrapper = shallowMount(GalleryView, {
      global: {
        stubs: { PictureGallery: false, EntryImage: true, LockOpenIcon: true },
      },
    })
    await flushPromises()

    // Check for month names
    expect(wrapper.text()).toContain('Jan')
    expect(wrapper.text()).toContain('Feb')
  })

  it('loads more batches while load trigger is visible', async () => {
    // Mock sequential responses
    const batch1 = Array.from({ length: 20 }, (_, i) => ({
      _id: `e${i}`,
      timestamp: Date.now(),
      _attachments: { 'img.png': { content_type: 'image/png' } }
    }))
    
    // First call returns 20 images
    scanForImages.mockResolvedValueOnce({ entries: batch1, nextIndex: 50 })
    // Second call returns empty (end of db)
    scanForImages.mockResolvedValueOnce({ entries: [], nextIndex: 100 })

    const raf = window.requestAnimationFrame
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      // Execute immediately (mocking next frame)
      cb(0)
      return 0
    }

    const wrapper = shallowMount(GalleryView, {
      global: {
        stubs: { PictureGallery: false, EntryImage: true, LockOpenIcon: true },
      },
    })
    await flushPromises() // Initial load
    
    // Simulate recursive loading or infinite scroll manually calling loadMore if we could, 
    // but the component calls it if raf detects visibility.
    // However, our raf mock calls callback immediately.
    // The component logic: loadMore -> if visible -> loadMore.
    // So it should chain automatically if we mock visibility?
    
    // Actually the component calls loadMore recursively via requestAnimationFrame if trigger is visible.
    // We didn't mock loadTrigger visibility logic (getBoundingClientRect).
    // In jsdom getBoundingClientRect returns 0s. 
    // GalleryView checks: loadTrigger.value.getBoundingClientRect().top <= window.innerHeight
    // 0 <= 768 (default jsdom height). ALWAYS TRUE.
    // So it WILL recurse until finished.
    
    await flushPromises() // Allow recursions to settle

    expect(wrapper.findAll('[data-test=gallery-picture]')).toHaveLength(20)
    
    // Restore raf
    window.requestAnimationFrame = raf
  })

  it('shows blurred preview for restricted entries', async () => {
    scanForImages.mockResolvedValue({
      entries: [
        {
          _id: 'entries/2024-0002',
          date: new Date('2024-01-02T12:00').toISOString(),
          timestamp: new Date('2024-01-02T12:00').getTime(),
          restricted: true,
          _attachments: { img: { content_type: 'image/png' } },
        },
      ],
      nextIndex: 10
    })

    const wrapper = shallowMount(GalleryView, {
      global: {
        stubs: { PictureGallery: false, EntryImage: true, LockOpenIcon: true },
      },
    })
    await flushPromises()

    const img = wrapper.findComponent({ name: 'EntryImage' })
    expect(img.exists()).toBe(true)
    expect(img.classes()).toContain('blur-2xl')
  })

  it('renders data-date attributes on image items', async () => {
    const timestamp = new Date('2024-03-15T12:00').getTime()
    scanForImages.mockResolvedValue({
      entries: [
        {
          _id: 'entries/2024-03-15',
          date: new Date('2024-03-15T10:00:00Z').toISOString(),
          timestamp,
          _attachments: {
            img: { content_type: 'image/png' },
          },
        },
      ],
      nextIndex: 10
    })

    const wrapper = shallowMount(GalleryView, {
      global: {
        stubs: { PictureGallery: false, EntryImage: true, LockOpenIcon: true },
      },
    })
    await flushPromises()

    const item = wrapper.find('[data-date="2024-03-15"]')
    expect(item.exists()).toBe(true)
  })
})
